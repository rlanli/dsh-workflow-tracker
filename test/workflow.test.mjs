import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  advanceWorkflowText,
  generateStagePrompt,
  inspectWorkflowSource,
  parseBodyMarkerFallback,
  parseWorkflow,
  revisionOf,
  splitFrontmatter,
  WorkflowError,
} from '../lib/workflow.js'

const SOURCE = `---
# 人类可读的注释也属于需要保留的原文
workflow: software-dev
version: 1
project: 示例项目
notes:
  - "所有设计文档放在 docs/ 下"
  - 实测通过前不登记版本
stages:
  - id: arch
    title: 整体方案
    status: active   # 当前阶段
  - id: skeleton
    title: 架构骨架
    status: pending
  - id: verify
    title: 实测验收
    status: pending
---

# 示例项目工作流

这里是人类可读的说明，不应被写入器改动。

## arch — 整体方案

### 目标
输出系统总体架构与分层边界。

### 边界
只到模块与接口职责，不写实现代码。

### 必须产出
- \`docs/architecture.md\`
- 一份接口清单

### 验收标准
- 架构图、边界与依赖方向清楚。

## skeleton

### 目标
建立可以编译或导入的代码骨架。

### 边界
不填入业务细节。

### 产出
目录、接口、空实现。

### 验收标准
构建命令通过。

## verify

### 目标
由用户完成真实场景验收。

### 边界
不代替用户伪造实测结论。

### 产出
实测记录和问题清单。

### 验收标准
用户明确确认通过或给出可复现的问题。
`

test('parses frontmatter and body details without hard-coding a stage list', () => {
  const state = parseWorkflow(SOURCE)
  assert.equal(state.project, '示例项目')
  assert.equal(state.version, 1)
  assert.deepEqual(state.notes, ['所有设计文档放在 docs/ 下', '实测通过前不登记版本'])
  assert.deepEqual(state.stages.map(stage => stage.id), ['arch', 'skeleton', 'verify'])
  assert.equal(state.activeStageId, 'arch')
  assert.equal(state.stages[0].goal, '输出系统总体架构与分层边界。')
  assert.match(state.stages[0].boundary, /不写实现代码/)
  assert.match(state.stages[0].outputs, /docs\/architecture\.md/)
  assert.match(state.stages[1].goal, /可以编译或导入/)
  assert.equal(state.stages[1].title, '架构骨架')
  assert.equal(state.counts.done, 0)
  assert.equal(state.counts.active, 1)
})

test('generates a self-contained Chinese prompt with notes, goal, outputs, acceptance and previous state', () => {
  const state = parseWorkflow(SOURCE)
  const prompt = generateStagePrompt(state, { workflowFile: 'WORKFLOW.md' })
  assert.match(prompt, /^# 软件开发任务：示例项目 — 整体方案/)
  assert.match(prompt, /所有设计文档放在 docs\/ 下/)
  assert.match(prompt, /实测通过前不登记版本/)
  assert.match(prompt, /输出系统总体架构与分层边界。/)
  assert.match(prompt, /只到模块与接口职责，不写实现代码。/)
  assert.match(prompt, /docs\/architecture\.md/)
  assert.match(prompt, /架构图、边界与依赖方向清楚。/)
  assert.match(prompt, /这是工作流的首个阶段，没有前置阶段/)
  assert.match(prompt, /独立任务说明/)
  assert.match(prompt, /不依赖任何特定对话历史、插件、会话记忆或专用工具/)
  assert.match(prompt, /不要修改 WORKFLOW\.md 的阶段状态/)
  assert.doesNotMatch(prompt, /dsh|DeepSeek Harness/i)
})

test('previous stage done is declared complete; incomplete predecessor produces a warning', () => {
  const firstAdvance = advanceWorkflowText(SOURCE, { expectedStageId: 'arch' })
  const prompt = generateStagePrompt(firstAdvance.state, { workflowFile: 'docs/WORKFLOW.md' })
  assert.match(prompt, /前置阶段「整体方案」（arch）已完成（status: done）。前置阶段已完成，可以开始本阶段。/)
  assert.match(prompt, /当前阶段：第 2\/3 阶段，架构骨架（skeleton）/)
  assert.match(prompt, /工作流文件：docs\/WORKFLOW\.md/)
  assert.match(prompt, /建立可以编译或导入的代码骨架。/)

  const skippedAhead = parseWorkflow(SOURCE.replace('status: active   # 当前阶段', 'status: pending').replace('title: 实测验收\n    status: pending', 'title: 实测验收\n    status: active'))
  const blockedPrompt = generateStagePrompt(skippedAhead)
  assert.match(blockedPrompt, /前置阶段「架构骨架」（skeleton）尚未完成，当前状态为 pending。请先完成前置阶段/)
  assert.match(blockedPrompt, /不要开始本阶段/)
})

test('advance changes exactly two status spans and leaves every other byte intact (LF)', () => {
  const result = advanceWorkflowText(SOURCE, {
    expectedStageId: 'arch',
    expectedRevision: revisionOf(SOURCE),
    fileLabel: 'WORKFLOW.md',
  })
  assert.deepEqual(result.transition, {
    completed: { id: 'arch', title: '整体方案' },
    current: { id: 'skeleton', title: '架构骨架' },
  })
  assert.equal(result.state.stages[0].status, 'done')
  assert.equal(result.state.stages[1].status, 'active')
  assert.equal(result.state.stages[2].status, 'pending')
  assert.equal(result.edits.length, 2)
  const expected = SOURCE.replace('status: active   # 当前阶段', 'status: done   # 当前阶段')
    .replace('title: 架构骨架\n    status: pending', 'title: 架构骨架\n    status: active')
  assert.equal(result.source, expected)
  assert.equal(result.edits.find(edit => edit.from === 'active').start, SOURCE.indexOf('status: active') + 'status: '.length)
  assert.equal(result.edits.find(edit => edit.from === 'pending').start, SOURCE.indexOf('status: pending') + 'status: '.length)
  assert.equal(splitFrontmatter(result.source).body, splitFrontmatter(SOURCE).body)
  assert.match(result.source, /# 人类可读的注释也属于需要保留的原文/)
  assert.match(result.source, /status: done   # 当前阶段/)
})

test('advance preserves CRLF, UTF-8 BOM, trailing newlines and quoted notes', () => {
  const crlf = '\uFEFF' + SOURCE.replace(/\n/g, '\r\n') + '\r\n\r\n'
  const result = advanceWorkflowText(crlf, { expectedStageId: 'arch' })
  assert.ok(result.source.startsWith('\uFEFF---\r\n'))
  assert.equal(result.state.stages[0].status, 'done')
  assert.equal(result.state.stages[1].status, 'active')
  assert.equal(result.source.endsWith('\r\n\r\n'), true)
  assert.equal(result.source, crlf.replace('status: active   # 当前阶段', 'status: done   # 当前阶段').replace('title: 架构骨架\r\n    status: pending', 'title: 架构骨架\r\n    status: active'))
  assert.match(result.source, /"所有设计文档放在 docs\/ 下"/)
})

test('last stage completes to a null current stage and no further advance is allowed', () => {
  const after1 = advanceWorkflowText(SOURCE, { expectedStageId: 'arch' })
  const after2 = advanceWorkflowText(after1.source, { expectedStageId: 'skeleton' })
  const after3 = advanceWorkflowText(after2.source, { expectedStageId: 'verify' })
  assert.equal(after3.transition.current, null)
  assert.deepEqual(after3.state.stages.map(stage => stage.status), ['done', 'done', 'done'])
  assert.equal(generateStagePrompt(after3.state), null)
  assert.throws(() => advanceWorkflowText(after3.source, {}), error => error instanceof WorkflowError && error.code === 'NO_ACTIVE_STAGE')
})

test('next pending skips intervening done entries and stale writes are rejected', () => {
  const custom = SOURCE.replace('title: 架构骨架\n    status: pending', 'title: 架构骨架\n    status: done')
  const result = advanceWorkflowText(custom, { expectedStageId: 'arch' })
  assert.equal(result.transition.current.id, 'verify')
  assert.deepEqual(result.state.stages.map(stage => stage.status), ['done', 'done', 'active'])
  assert.throws(
    () => advanceWorkflowText(SOURCE, { expectedStageId: 'arch', expectedRevision: 'outdated' }),
    error => error instanceof WorkflowError && error.code === 'STALE_REVISION',
  )
  assert.throws(
    () => advanceWorkflowText(result.source, { expectedStageId: 'arch' }),
    error => error instanceof WorkflowError && error.code === 'STALE_STAGE',
  )
})

test('advancing a later active stage with only earlier pending stages does not claim completion', () => {
  const unusual = SOURCE
    .replace('status: active   # 当前阶段', 'status: pending   # 当前阶段')
    .replace('title: 架构骨架\n    status: pending', 'title: 架构骨架\n    status: active')
    .replace('title: 实测验收\n    status: pending', 'title: 实测验收\n    status: done')
  const before = parseWorkflow(unusual)
  assert.deepEqual(before.stages.map(stage => stage.status), ['pending', 'active', 'done'])
  const result = advanceWorkflowText(unusual, { expectedStageId: 'skeleton' })
  assert.equal(result.transition.completed.id, 'skeleton')
  assert.equal(result.transition.current, null)
  assert.deepEqual(result.state.stages.map(stage => stage.status), ['pending', 'done', 'done'])
  assert.deepEqual(result.state.counts, { total: 3, done: 2, active: 0, pending: 1 })
  assert.equal(result.state.activeIndex, -1)
  assert.equal(result.state.activeStageId, null)
  assert.equal(generateStagePrompt(result.state), null)
  assert.equal(inspectWorkflowSource(result.source).prompt, null)
  assert.throws(() => advanceWorkflowText(result.source, {}), error => error.code === 'NO_ACTIVE_STAGE')
})

test('schema failures are explicit and never partially parse statuses', () => {
  const badStatus = SOURCE.replace('status: active   # 当前阶段', 'status: blocked')
  assert.throws(() => parseWorkflow(badStatus), error => error.code === 'INVALID_STAGE_STATUS')
  const duplicate = SOURCE.replace('id: skeleton', 'id: arch')
  assert.throws(() => parseWorkflow(duplicate), error => error.code === 'DUPLICATE_STAGE_ID')
  const multipleActive = SOURCE.replace('title: 架构骨架\n    status: pending', 'title: 架构骨架\n    status: active')
  assert.throws(() => parseWorkflow(multipleActive), error => error.code === 'MULTIPLE_ACTIVE_STAGES')
  assert.throws(() => parseWorkflow('# no frontmatter'), error => error.code === 'MISSING_FRONTMATTER')
  assert.throws(() => parseWorkflow('---\nworkflow: x'), error => error.code === 'UNCLOSED_FRONTMATTER')
  assert.throws(() => parseWorkflow(SOURCE.replace('version: 1', 'version: 2')), error => error.code === 'UNSUPPORTED_VERSION')
  assert.throws(() => parseWorkflow(SOURCE.replace('workflow: software-dev', 'workflow: [broken')), error => error.code === 'YAML_PARSE_ERROR')
  const quoted = SOURCE.replace('    status: active   # 当前阶段', '    status: "active"')
  // Quoted values still parse as state, but the surgical writer deliberately requires plain scalars.
  assert.equal(parseWorkflow(quoted).activeStageId, 'arch')
  assert.throws(() => advanceWorkflowText(quoted, { expectedStageId: 'arch' }), error => error.code === 'UNSUPPORTED_STATUS_STYLE')
})

test('missing details produce fallbacks and warnings instead of crashing', () => {
  const minimal = `---\nworkflow: tiny\nversion: 1\nproject: 迷你项目\nnotes: []\nstages:\n  - id: a\n    title: 准备\n    status: active\n  - id: b\n    title: 交付\n    status: pending\n---\n\n只有说明。\n`
  const snapshot = inspectWorkflowSource(minimal)
  assert.equal(snapshot.status, 'ready')
  assert.equal(snapshot.state.warnings.length, 2)
  assert.deepEqual(snapshot.state.warnings[0].fields, ['goal', 'boundary', 'outputs', 'acceptance'])
  assert.match(snapshot.prompt, /完成「准备」阶段的目标/)
  assert.match(snapshot.prompt, /只做本阶段职责范围内的工作/)
  assert.match(snapshot.prompt, /项目未声明额外注意事项/)
})

test('body headings accept bilingual aliases, title fallback, and ignore fenced pseudo-headings', () => {
  const source = `---\nworkflow: aliases\nversion: 1\nproject: Aliases\nnotes: []\nstages:\n  - id: a\n    title: 准备阶段\n    status: active\n---\n\n## 准备阶段\n\nIntro is the goal.\n\n### Objective\nGoal text.\n\n### Scope\nBoundary text.\n\n### Deliverables\n- one\n\n### Acceptance Criteria\n- okay\n\n\`\`\`md\n## a\n### Goal\nThis pseudo heading is inside a fence.\n\`\`\`\n`
  const state = parseWorkflow(source)
  assert.equal(state.stages[0].goal, 'Goal text.')
  assert.equal(state.stages[0].boundary, 'Boundary text.')
  assert.equal(state.stages[0].outputs, '- one')
  assert.match(state.stages[0].acceptance, /^- okay/)
  assert.match(state.stages[0].acceptance, /This pseudo heading is inside a fence/)
})

test('frontmatter failure falls back read-only to valid HTML comment markers', () => {
  const broken = `---
workflow: recovered
version: [broken
---

<!-- workflow-stage {"id":"arch","title":"恢复阶段一","status":"active","project":"恢复项目","notes":["保持只读"]} -->
<!-- workflow-stage {"id":"next","title":"恢复阶段二","status":"pending"} -->

## arch
### 目标
恢复后的目标。
### 边界
恢复后的边界。
### 产出
恢复产出。
### 验收标准
恢复验收。
`
  const snapshot = inspectWorkflowSource(broken)
  assert.equal(snapshot.status, 'fallback')
  assert.equal(snapshot.error.code, 'YAML_PARSE_ERROR')
  assert.equal(snapshot.state.project, '恢复项目')
  assert.deepEqual(snapshot.state.stages.map(stage => stage.id), ['arch', 'next'])
  assert.equal(snapshot.warnings[0].code, 'BODY_MARKER_FALLBACK')
  assert.match(snapshot.prompt, /恢复后的目标。/)
  assert.match(snapshot.prompt, /保持只读/)
  assert.throws(() => advanceWorkflowText(broken, {}), error => error.code === 'YAML_PARSE_ERROR')
  const withMarkers = parseBodyMarkerFallback('<p>x</p><!-- workflow-stage {"id":"a","title":"A","status":"pending"} -->')
  assert.equal(withMarkers.stages.length, 1)
})

test('frontmatter failure without usable markers returns a prompt-friendly error', () => {
  const broken = SOURCE.replace('version: 1', 'version: [broken')
  const snapshot = inspectWorkflowSource(broken)
  assert.equal(snapshot.status, 'error')
  assert.equal(snapshot.state, null)
  assert.equal(snapshot.error.code, 'YAML_PARSE_ERROR')
  const invalidMarker = broken + '\n<!-- workflow-stage {"id":"a","title":"A","status":"nope"} -->\n'
  const invalid = inspectWorkflowSource(invalidMarker)
  assert.equal(invalid.status, 'error')
  assert.equal(invalid.error.code, 'BODY_MARKER_ERROR')
})
