import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import {
  advanceWorkflowText,
  extractPromptTemplateFields,
  generateShortStagePrompt,
  generateStagePrompt,
  inspectWorkflowSource,
  parseBodyMarkerFallback,
  parseWorkflow,
  renderPromptTemplate,
  revisionOf,
  rollbackWorkflowText,
  setStageChecklist,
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
  assert.throws(() => parseWorkflow(SOURCE.replace('version: 1', 'version: 3')), error => error.code === 'UNSUPPORTED_VERSION')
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

const V2_TITLES = {
  A: '共用基础',
  B1: '烧录方案',
  C1: '烧录实现',
  D1: '烧录实测',
  B2: '测试方案',
  C2: '测试实测',
  B3: '通讯方案',
  C3: '通讯实现',
  D3: '通讯示例',
  E3: '通讯实测',
  F: '管理调用层',
}

const V2_BODY = `${Object.entries(V2_TITLES).map(([id, title]) => [
  `## ${id} — ${title}`,
  '',
  '### 目标',
  `${title}的目标。`,
  '',
  '### 边界',
  `只做${title}范围。`,
  '',
  '### 必须产出',
  `${title}的产出。`,
  '',
  '### 验收标准',
  `${title}通过验收。`,
].join('\n')).join('\n\n')}\n`

function v2Source(statuses = {}) {
  const status = id => statuses[id] ?? 'pending'
  return `---
# 并行示例注释需要保留
workflow: software-dev
version: 2
project: 并行示例
notes:
  - 分支互不依赖
stages:
  - id: A
    title: 共用基础
    status: ${status('A')}   # 首阶段
  - type: parallel
    id: implementation
    title: 并行业务
    branches:
      - id: burning
        title: 烧录分支
        stages:
          - id: B1
            title: 烧录方案
            status: ${status('B1')}
          - id: C1
            title: 烧录实现
            status: ${status('C1')}
          - id: D1
            title: 烧录实测
            status: ${status('D1')}
      - id: testing
        title: 测试分支
        stages:
          - id: B2
            title: 测试方案
            status: ${status('B2')}
          - id: C2
            title: 测试实测
            status: ${status('C2')}
      - id: comm
        title: 机台通讯分支
        stages:
          - id: B3
            title: 通讯方案
            status: ${status('B3')}
          - id: C3
            title: 通讯实现
            status: ${status('C3')}
          - id: D3
            title: 通讯示例
            status: ${status('D3')}
          - id: E3
            title: 通讯实测
            status: ${status('E3')}
  - id: F
    title: 管理调用层
    status: ${status('F')}
---

${V2_BODY}`
}

const V2_SOURCE = v2Source({ A: 'active' })

function advanceSequence(source, ids) {
  let current = source
  let state
  const transitions = []
  for (const id of ids) {
    const result = advanceWorkflowText(current, { expectedStageId: id })
    current = result.source
    state = result.state
    transitions.push(result.transition)
  }
  return { source: current, state, transitions }
}

function v2AtF() {
  return advanceSequence(V2_SOURCE, ['A', 'B1', 'C1', 'B2', 'C2', 'B3', 'C3', 'D3', 'D1', 'E3']).source
}

test('version 2 parses parallel branch groups with per-stage metadata', () => {
  const state = parseWorkflow(V2_SOURCE)
  assert.equal(state.version, 2)
  assert.deepEqual(state.activeStageIds, ['A'])
  assert.equal(state.activeStageId, 'A')
  assert.deepEqual(state.counts, { total: 11, done: 0, active: 1, pending: 10 })
  assert.equal(state.warnings.length, 0)
  assert.deepEqual(state.blocks.map(block => [block.id, block.type, block.status]), [
    ['A', 'stage', 'active'],
    ['implementation', 'parallel', 'pending'],
    ['F', 'stage', 'pending'],
  ])
  const group = state.blocks[1]
  assert.deepEqual(group.branches.map(branch => [branch.id, branch.title, branch.status]), [
    ['burning', '烧录分支', 'pending'],
    ['testing', '测试分支', 'pending'],
    ['comm', '机台通讯分支', 'pending'],
  ])
  assert.deepEqual(group.branches.map(branch => branch.stageIds), [
    ['B1', 'C1', 'D1'],
    ['B2', 'C2'],
    ['B3', 'C3', 'D3', 'E3'],
  ])
  const c1 = state.stages.find(stage => stage.id === 'C1')
  assert.equal(c1.blockId, 'implementation')
  assert.equal(c1.blockType, 'parallel')
  assert.equal(c1.branchId, 'burning')
  assert.equal(c1.branchTitle, '烧录分支')
  assert.equal(c1.branchIndex, 0)
  assert.equal(c1.branchStageIndex, 1)
  assert.equal(c1.branchStageCount, 3)
  assert.equal(c1.goal, '烧录实现的目标。')
  const f = state.stages.find(stage => stage.id === 'F')
  assert.equal(f.blockType, 'stage')
  assert.equal(f.branchId, null)
})

test('parallel branches advance independently and only join before the next block', () => {
  const afterA = advanceWorkflowText(V2_SOURCE, { expectedStageId: 'A' })
  assert.deepEqual(afterA.state.activeStageIds, ['B1', 'B2', 'B3'])
  assert.deepEqual(afterA.transition.activated.map(stage => stage.id), ['B1', 'B2', 'B3'])
  assert.equal(afterA.transition.current.id, 'B1')
  assert.equal(afterA.transition.branch, null)
  assert.equal(afterA.transition.branchCompleted, false)
  assert.equal(afterA.transition.groupCompleted, false)
  assert.equal(afterA.state.counts.active, 3)
  assert.equal(afterA.state.blocks[1].status, 'active')
  assert.equal(afterA.state.blocks[2].status, 'pending')
  assert.equal(afterA.state.stages.find(stage => stage.id === 'F').status, 'pending')
  assert.equal(afterA.edits.length, 4)
  assert.equal(splitFrontmatter(afterA.source).body, splitFrontmatter(V2_SOURCE).body)
  assert.match(afterA.source, /# 并行示例注释需要保留/)

  const b1 = advanceWorkflowText(afterA.source, { expectedStageId: 'B1' })
  assert.deepEqual(b1.state.activeStageIds, ['C1', 'B2', 'B3'])
  assert.equal(b1.transition.branch.id, 'burning')
  assert.equal(b1.transition.branchCompleted, false)
  assert.equal(b1.transition.current.id, 'C1')
  const b2 = advanceWorkflowText(afterA.source, { expectedStageId: 'B2' })
  assert.deepEqual(b2.state.activeStageIds, ['B1', 'C2', 'B3'])
  assert.deepEqual(b2.transition.activated.map(stage => stage.id), ['C2'])
  const b3 = advanceWorkflowText(afterA.source, { expectedStageId: 'B3' })
  assert.deepEqual(b3.state.activeStageIds, ['B1', 'B2', 'C3'])

  const inspected = inspectWorkflowSource(b1.source)
  assert.deepEqual(Object.keys(inspected.prompts).sort(), ['B2', 'B3', 'C1'])
  assert.match(inspected.prompts.C1, /同一并行分支「烧录分支」的前置阶段「烧录方案」（B1）已完成/)
  assert.match(inspected.prompts.C1, /## 并行组协作边界/)
  assert.match(inspected.prompts.C1, /本分支第 2\/3 个阶段/)
  assert.doesNotMatch(inspected.prompts.C1, /（B2）|（B3）/)
  assert.equal(inspected.prompt, inspected.prompts.C1)

  const progress = advanceSequence(afterA.source, ['B1', 'C1', 'B2', 'C2', 'B3', 'C3', 'D3', 'D1'])
  const c2Transition = progress.transitions[3]
  assert.equal(c2Transition.completed.id, 'C2')
  assert.equal(c2Transition.current, null)
  assert.deepEqual(c2Transition.activated, [])
  assert.equal(c2Transition.branchCompleted, true)
  assert.equal(c2Transition.groupCompleted, false)
  const d1Transition = progress.transitions[7]
  assert.equal(d1Transition.completed.id, 'D1')
  assert.equal(d1Transition.current, null)
  assert.deepEqual(d1Transition.activated, [])
  assert.equal(d1Transition.branchCompleted, true)
  assert.equal(d1Transition.groupCompleted, false)
  assert.deepEqual(progress.state.activeStageIds, ['E3'])
  assert.equal(progress.state.stages.find(stage => stage.id === 'F').status, 'pending')

  const finish = advanceWorkflowText(progress.source, { expectedStageId: 'E3' })
  assert.deepEqual(finish.state.activeStageIds, ['F'])
  assert.deepEqual(finish.transition.activated.map(stage => stage.id), ['F'])
  assert.equal(finish.transition.branchCompleted, true)
  assert.equal(finish.transition.branch.id, 'comm')
  assert.equal(finish.transition.groupCompleted, true)
  assert.equal(finish.state.blocks[1].status, 'done')
  assert.equal(finish.state.blocks[2].status, 'active')
  const final = advanceWorkflowText(finish.source, { expectedStageId: 'F' })
  assert.equal(final.transition.current, null)
  assert.deepEqual(final.state.counts, { total: 11, done: 11, active: 0, pending: 0 })
  assert.equal(final.state.activeIndex, -1)
  assert.equal(final.state.activeStageId, null)
  assert.deepEqual(final.state.activeStageIds, [])
  const noPrompt = inspectWorkflowSource(final.source)
  assert.equal(noPrompt.prompt, null)
  assert.deepEqual(noPrompt.prompts, {})
  assert.throws(() => advanceWorkflowText(final.source, {}), error => error.code === 'NO_ACTIVE_STAGE')
})

test('version 2 requires an explicit active branch when several stages are active', () => {
  const afterA = advanceWorkflowText(V2_SOURCE, { expectedStageId: 'A' })
  assert.throws(() => advanceWorkflowText(afterA.source, {}), error => error.code === 'AMBIGUOUS_ACTIVE_STAGE')
  assert.throws(() => advanceWorkflowText(afterA.source, { expectedStageId: 'A' }), error => error.code === 'STALE_STAGE')
  const result = advanceWorkflowText(afterA.source, { expectedStageId: 'B2' })
  assert.equal(result.transition.completed.id, 'B2')
  assert.equal(result.state.activeStageIds.includes('B2'), false)
  assert.equal(result.state.activeStageIds.includes('C2'), true)
  assert.equal(result.state.activeStageIds.includes('B1'), true)
})

test('version 2 advances preserve CRLF, BOM, comments and every other byte', () => {
  const crlf = `\uFEFF${V2_SOURCE.replace(/\n/g, '\r\n')}\r\n\r\n`
  const result = advanceWorkflowText(crlf, { expectedStageId: 'A' })
  assert.ok(result.source.startsWith('\uFEFF---\r\n'))
  const expected = crlf
    .replace('status: active   # 首阶段', 'status: done   # 首阶段')
    .replace('title: 烧录方案\r\n            status: pending', 'title: 烧录方案\r\n            status: active')
    .replace('title: 测试方案\r\n            status: pending', 'title: 测试方案\r\n            status: active')
    .replace('title: 通讯方案\r\n            status: pending', 'title: 通讯方案\r\n            status: active')
  assert.equal(result.source, expected)
  assert.equal(result.source.endsWith('\r\n\r\n'), true)
  assert.match(result.source, /# 并行示例注释需要保留/)
})

test('version 2 rejects impossible branch, order and block states', () => {
  const cases = [
    ['no active anywhere', {}, 'INVALID_BLOCK_SEQUENCE'],
    ['two active in one branch', { A: 'done', B1: 'active', C1: 'active', B2: 'active', B3: 'active' }, 'INVALID_BRANCH_STATE'],
    ['done after pending in a branch', { A: 'done', B1: 'done', C1: 'pending', D1: 'done', B2: 'active', B3: 'active' }, 'INVALID_BRANCH_STATE'],
    ['unfinished branch without active', { A: 'done', B1: 'done', C1: 'pending', D1: 'pending', B2: 'active', B3: 'active' }, 'INVALID_BRANCH_STATE'],
    ['later block already done', { A: 'active', F: 'done' }, 'INVALID_BLOCK_SEQUENCE'],
    ['later branch group already active', { A: 'active', B1: 'active' }, 'INVALID_BLOCK_SEQUENCE'],
    ['later normal stage active after group', { A: 'done', B1: 'active', B2: 'active', B3: 'active', F: 'active' }, 'INVALID_BLOCK_SEQUENCE'],
  ]
  for (const [label, statuses, code] of cases) {
    assert.throws(() => parseWorkflow(v2Source(statuses)), error => error instanceof WorkflowError && error.code === code, `${label}: expected ${code}`)
  }
})

test('version 2 rejects duplicate ids, colliding group ids and nested parallel groups', () => {
  const valid = V2_SOURCE
  assert.throws(
    () => parseWorkflow(valid.replace('          - id: B2', '          - id: B1')),
    error => error.code === 'DUPLICATE_STAGE_ID',
  )
  assert.throws(
    () => parseWorkflow(valid.replace('      - id: testing', '      - id: burning')),
    error => error.code === 'DUPLICATE_BRANCH_ID',
  )
  assert.throws(
    () => parseWorkflow(valid.replace('    id: implementation', '    id: B1')),
    error => error.code === 'DUPLICATE_BLOCK_ID',
  )
  assert.throws(
    () => parseWorkflow(valid.replace('  - id: F', '  - id: implementation')),
    error => error.code === 'DUPLICATE_BLOCK_ID',
  )
  const nested = valid.replace(
    '          - id: B1\n            title: 烧录方案\n            status: pending',
    '          - type: parallel\n            id: nested\n            title: 嵌套并行组\n            branches: []',
  )
  assert.throws(() => parseWorkflow(nested), error => error.code === 'UNSUPPORTED_NESTED_PARALLEL')
})

test('version 2 quoted status remains readable but advancing refuses to rewrite it', () => {
  const quoted = V2_SOURCE.replace('status: active   # 首阶段', 'status: "active"   # 首阶段')
  assert.equal(parseWorkflow(quoted).activeStageId, 'A')
  assert.throws(
    () => advanceWorkflowText(quoted, { expectedStageId: 'A' }),
    error => error.code === 'UNSUPPORTED_STATUS_STYLE',
  )
})

test('shipped parallel-branches example is valid and joins before the management block', () => {
  const example = readFileSync(new URL('../examples/parallel-branches/WORKFLOW.md', import.meta.url), 'utf8')
  const state = parseWorkflow(example)
  assert.equal(state.version, 2)
  assert.deepEqual(state.activeStageIds, ['A'])
  assert.equal(state.warnings.length, 0)
  assert.equal(state.blocks[1].branches.length, 3)
  const progress = advanceSequence(example, ['A', 'B1', 'C1', 'D1', 'B2', 'C2', 'B3', 'C3', 'D3'])
  assert.deepEqual(progress.state.activeStageIds, ['E3'])
  assert.equal(progress.state.stages.find(stage => stage.id === 'F').status, 'pending')
  const finish = advanceWorkflowText(progress.source, { expectedStageId: 'E3' })
  assert.deepEqual(finish.state.activeStageIds, ['F'])
  const final = advanceWorkflowText(finish.source, { expectedStageId: 'F' })
  assert.equal(final.state.stages.find(stage => stage.id === 'F').status, 'done')
})

test('version 1 rollback reopens a completed stage and resets its dependent stages', () => {
  const progressed = advanceSequence(SOURCE, ['arch', 'skeleton'])
  assert.deepEqual(progressed.state.stages.map(stage => stage.status), ['done', 'done', 'active'])
  const result = rollbackWorkflowText(progressed.source, { stageId: 'skeleton' })
  assert.deepEqual(result.state.stages.map(stage => stage.status), ['done', 'active', 'pending'])
  assert.deepEqual(result.rollback.stage, { id: 'skeleton', title: '架构骨架' })
  assert.equal(result.rollback.status, 'active')
  assert.deepEqual(result.rollback.dependents, [{ id: 'verify', title: '实测验收' }])
  assert.deepEqual(result.rollback.current, { id: 'skeleton', title: '架构骨架' })
  assert.equal(result.rollback.branch, null)
  assert.equal(result.revision, revisionOf(result.source))
  assert.equal(result.edits.length, 2)
  assert.equal(splitFrontmatter(result.source).body, splitFrontmatter(progressed.source).body)

  const first = rollbackWorkflowText(progressed.source, { stageId: 'arch' })
  assert.deepEqual(first.state.stages.map(stage => stage.status), ['active', 'pending', 'pending'])
  assert.deepEqual(first.rollback.dependents.map(stage => stage.id), ['skeleton', 'verify'])
  assert.deepEqual(first.rollback.current, { id: 'arch', title: '整体方案' })

  const allDone = advanceSequence(SOURCE, ['arch', 'skeleton', 'verify']).source
  const last = rollbackWorkflowText(allDone, { stageId: 'verify' })
  assert.deepEqual(last.state.stages.map(stage => stage.status), ['done', 'done', 'active'])
  assert.deepEqual(last.rollback.dependents, [])
  assert.deepEqual(last.rollback.current, { id: 'verify', title: '实测验收' })
})

test('version 1 rollback of a jumped-ahead stage also resets later done stages', () => {
  const jumped = SOURCE
    .replace('title: 架构骨架\n    status: pending', 'title: 架构骨架\n    status: done')
    .replace('title: 实测验收\n    status: pending', 'title: 实测验收\n    status: done')
  assert.deepEqual(parseWorkflow(jumped).stages.map(stage => stage.status), ['active', 'done', 'done'])
  const result = rollbackWorkflowText(jumped, { stageId: 'skeleton' })
  assert.deepEqual(result.state.stages.map(stage => stage.status), ['active', 'pending', 'pending'])
  assert.equal(result.rollback.status, 'pending')
  assert.deepEqual(result.rollback.dependents, [{ id: 'verify', title: '实测验收' }])
  assert.deepEqual(result.rollback.current, { id: 'arch', title: '整体方案' })
})

test('rollback rejects pending, missing, unknown and stale targets', () => {
  assert.throws(() => rollbackWorkflowText(SOURCE, { stageId: 'arch' }), error => error.code === 'STAGE_NOT_DONE')
  assert.throws(() => rollbackWorkflowText(SOURCE, { stageId: 'missing' }), error => error.code === 'STAGE_NOT_FOUND')
  assert.throws(() => rollbackWorkflowText(SOURCE, {}), error => error.code === 'INVALID_ROLLBACK_TARGET')
  assert.throws(
    () => rollbackWorkflowText(SOURCE, { stageId: 'arch', expectedRevision: 'outdated' }),
    error => error.code === 'STALE_REVISION',
  )
})

test('version 2 rollback reopens a branch stage without disturbing sibling branches', () => {
  const afterA = advanceWorkflowText(V2_SOURCE, { expectedStageId: 'A' })
  const b1Active = advanceWorkflowText(afterA.source, { expectedStageId: 'B1' })
  const result = rollbackWorkflowText(b1Active.source, { stageId: 'B1' })
  assert.equal(result.rollback.status, 'active')
  assert.deepEqual(result.rollback.dependents, [{ id: 'C1', title: '烧录实现' }])
  assert.deepEqual(result.rollback.current, { id: 'B1', title: '烧录方案' })
  assert.equal(result.rollback.branch.id, 'burning')
  assert.equal(result.rollback.branch.groupId, 'implementation')
  assert.deepEqual(result.state.activeStageIds, ['B1', 'B2', 'B3'])
  assert.equal(result.state.stages.find(stage => stage.id === 'C1').status, 'pending')
  assert.equal(result.state.stages.find(stage => stage.id === 'B2').status, 'active')

  const branchDone = advanceSequence(afterA.source, ['B1', 'C1', 'D1']).source
  assert.equal(parseWorkflow(branchDone).stages.find(stage => stage.id === 'D1').status, 'done')
  const reopened = rollbackWorkflowText(branchDone, { stageId: 'D1' })
  assert.deepEqual(reopened.rollback.dependents, [])
  assert.deepEqual(reopened.state.activeStageIds, ['D1', 'B2', 'B3'])
  assert.equal(reopened.state.stages.find(stage => stage.id === 'D1').status, 'active')
  assert.equal(reopened.state.stages.find(stage => stage.id === 'B2').status, 'active')
})

test('version 2 rollback after the join reverts the join and later blocks but not sibling branches', () => {
  const atF = v2AtF()
  assert.deepEqual(parseWorkflow(atF).activeStageIds, ['F'])
  const b1 = rollbackWorkflowText(atF, { stageId: 'B1' })
  assert.equal(b1.rollback.status, 'active')
  assert.deepEqual(b1.rollback.dependents.map(stage => stage.id), ['C1', 'D1', 'F'])
  assert.deepEqual(b1.state.activeStageIds, ['B1'])
  assert.deepEqual(b1.state.blocks.map(block => [block.id, block.status]), [
    ['A', 'done'],
    ['implementation', 'active'],
    ['F', 'pending'],
  ])
  for (const id of ['B2', 'C2', 'B3', 'C3', 'D3', 'E3']) {
    assert.equal(b1.state.stages.find(stage => stage.id === id).status, 'done')
  }

  const d1 = rollbackWorkflowText(atF, { stageId: 'D1' })
  assert.deepEqual(d1.rollback.dependents.map(stage => stage.id), ['F'])
  assert.deepEqual(d1.state.activeStageIds, ['D1'])
  const b2 = rollbackWorkflowText(atF, { stageId: 'B2' })
  assert.deepEqual(b2.rollback.dependents.map(stage => stage.id), ['C2', 'F'])
  assert.deepEqual(b2.state.activeStageIds, ['B2'])
})

test('version 2 rollback of a pre-group stage reopens the whole group and resets later blocks', () => {
  const atF = v2AtF()
  const result = rollbackWorkflowText(atF, { stageId: 'A' })
  assert.equal(result.rollback.status, 'active')
  assert.deepEqual(result.rollback.dependents.map(stage => stage.id), [
    'B1', 'C1', 'D1', 'B2', 'C2', 'B3', 'C3', 'D3', 'E3', 'F',
  ])
  assert.deepEqual(result.state.activeStageIds, ['A'])
  assert.deepEqual(result.state.stages.slice(1).map(stage => stage.status), Array(10).fill('pending'))
  assert.equal(result.state.blocks[1].status, 'pending')
  assert.equal(result.state.blocks[2].status, 'pending')

  const allDone = advanceWorkflowText(atF, { expectedStageId: 'F' }).source
  const final = rollbackWorkflowText(allDone, { stageId: 'F' })
  assert.equal(final.rollback.status, 'active')
  assert.deepEqual(final.rollback.dependents, [])
  assert.deepEqual(final.state.activeStageIds, ['F'])
  assert.equal(final.state.blocks[1].status, 'done')
})

test('version 2 rollback refuses active, missing, unknown and stale targets', () => {
  const atF = v2AtF()
  assert.throws(() => rollbackWorkflowText(atF, { stageId: 'F' }), error => error.code === 'STAGE_NOT_DONE')
  assert.throws(() => rollbackWorkflowText(atF, { stageId: 'missing' }), error => error.code === 'STAGE_NOT_FOUND')
  assert.throws(() => rollbackWorkflowText(atF, {}), error => error.code === 'INVALID_ROLLBACK_TARGET')
  assert.throws(
    () => rollbackWorkflowText(atF, { stageId: 'B1', expectedRevision: 'outdated' }),
    error => error.code === 'STALE_REVISION',
  )
})

test('version 2 rollback preserves CRLF, BOM, comments and every other byte', () => {
  const atF = v2AtF()
  const crlf = `\uFEFF${atF.replace(/\n/g, '\r\n')}\r\n\r\n`
  const result = rollbackWorkflowText(crlf, { stageId: 'B1' })
  assert.ok(result.source.startsWith('\uFEFF---\r\n'))
  assert.equal(result.source.endsWith('\r\n\r\n'), true)
  assert.match(result.source, /# 并行示例注释需要保留/)
  assert.equal(splitFrontmatter(result.source).body, splitFrontmatter(crlf).body)
  assert.equal(result.edits.length, 4)
  const statuses = new Map(result.state.stages.map(stage => [stage.id, stage.status]))
  assert.equal(statuses.get('B1'), 'active')
  assert.equal(statuses.get('C1'), 'pending')
  assert.equal(statuses.get('D1'), 'pending')
  assert.equal(statuses.get('F'), 'pending')
})

const CHECKLIST_SOURCE = SOURCE.replace(
  '### 验收标准\n- 架构图、边界与依赖方向清楚。\n',
  '### 验收标准\n- 架构图、边界与依赖方向清楚。\n\n### 执行清单\n- [ ] 编写架构方案\n- [x] 用户审核架构方案\n- [ ] 落实代码骨架\n',
)

test('parses stage-local checklist sections, ignores fenced examples, and includes them in prompts', () => {
  const source = CHECKLIST_SOURCE.replace(
    '- [ ] 落实代码骨架\n',
    '- [ ] 落实代码骨架\n\n```md\n- [ ] 代码围栏里的示例不是小步骤\n```\n\n说明文字保留。\n',
  )
  const state = parseWorkflow(source)
  assert.deepEqual(state.stages[0].checklist, [
    { text: '编写架构方案', checked: false },
    { text: '用户审核架构方案', checked: true },
    { text: '落实代码骨架', checked: false },
  ])
  assert.deepEqual(state.stages[1].checklist, [])
  assert.deepEqual(state.counts, { total: 3, done: 0, active: 1, pending: 2 })
  const full = generateStagePrompt(state)
  assert.match(full, /## 当前阶段执行清单/)
  assert.match(full, /- \[x\] 用户审核架构方案/)
  assert.equal((full.match(/不要修改 WORKFLOW\.md 的阶段状态/g) ?? []).length, 1)
  assert.equal((full.match(/小步骤全部勾选也不会完成大阶段/g) ?? []).length, 1)
  const short = generateShortStagePrompt(state)
  assert.match(short, /^# 示例项目 · 整体方案/)
  assert.match(short, /当前阶段：第 1\/3 阶段，整体方案（arch）/)
  assert.match(short, /小步骤进度：1 \/ 3/)
  assert.match(short, /下一步：编写架构方案/)
  assert.match(short, /## 必要规则/)
  assert.match(short, /不修改任何阶段 `status`/)
  assert.match(short, /读取 `WORKFLOW\.md` 中当前阶段对应小节/)
  assert.doesNotMatch(short, /输出系统总体架构与分层边界。|只到模块与接口职责，不写实现代码。|docs\/architecture\.md|架构图、边界与依赖方向清楚。/)
  assert.doesNotMatch(short, /^## (?:目标|边界|执行清单|产出与验收)$/m)
  assert.doesNotMatch(short, /- \[[ x]\]/)
  assert.doesNotMatch(short, /所有设计文档放在 docs\/ 下|前置条件检查/)
  assert.doesNotMatch(short, /dsh|DeepSeek Harness/i)
})

test('short prompt is next-step focused, reflects checklist state and keeps the nextStep placeholder available', () => {
  const state = parseWorkflow(CHECKLIST_SOURCE)
  const short = generateShortStagePrompt(state)
  assert.match(short, /小步骤进度：1 \/ 3/)
  assert.match(short, /下一步：编写架构方案/)
  assert.doesNotMatch(short, /- \[[ x]\]|落实代码骨架/)
  assert.doesNotMatch(short, /输出系统总体架构与分层边界。|架构图、边界与依赖方向清楚。/)
  assert.equal(generateShortStagePrompt(state, { template: '下一步：{{nextStep}}' }), '下一步：编写架构方案')

  const firstDone = setStageChecklist(CHECKLIST_SOURCE, {
    stageId: 'arch',
    items: [{ text: '编写架构方案', checked: true }, { text: '用户审核架构方案', checked: true }, { text: '落实代码骨架', checked: false }],
  })
  const shortAfter = generateShortStagePrompt(firstDone.state)
  assert.match(shortAfter, /小步骤进度：2 \/ 3/)
  assert.match(shortAfter, /下一步：落实代码骨架/)
  assert.doesNotMatch(shortAfter, /编写架构方案|- \[[ x]\]/)
  assert.equal(generateShortStagePrompt(firstDone.state, { template: '{{nextStep}}' }), '落实代码骨架')
  assert.equal(firstDone.state.stages[0].status, 'active')

  const allDone = setStageChecklist(firstDone.source, {
    stageId: 'arch',
    items: [{ text: '编写架构方案', checked: true }, { text: '用户审核架构方案', checked: true }, { text: '落实代码骨架', checked: true }],
  })
  const allDoneShort = generateShortStagePrompt(allDone.state)
  assert.match(allDoneShort, /小步骤进度：3 \/ 3/)
  assert.match(allDoneShort, /下一步：当前执行清单已全部勾选，等待用户/)
  assert.doesNotMatch(allDoneShort, /编写架构方案|落实代码骨架|- \[[ x]\]/)
  assert.match(generateShortStagePrompt(allDone.state, { template: '{{nextStep}}' }), /已全部勾选，等待用户/)
  assert.equal(allDone.state.stages[0].status, 'active')
  assert.doesNotThrow(() => advanceWorkflowText(allDone.source, { expectedStageId: 'arch' }))
  const emptyShort = generateShortStagePrompt(parseWorkflow(SOURCE))
  assert.match(emptyShort, /小步骤进度：0 \/ 0/)
  assert.match(emptyShort, /下一步：当前阶段尚未列出小步骤/)
  assert.match(generateShortStagePrompt(parseWorkflow(SOURCE), { template: '{{nextStep}}' }), /尚未列出小步骤/)
})

test('renderPromptTemplate replaces simple placeholders without escaping or recursion', () => {
  const values = {
    project: '示例<&>', stageTitle: '阶段一', nested: '{{project}}', empty: null,
  }
  assert.equal(
    renderPromptTemplate('{{ project }} / {{unknown}} / {{project}}', values),
    '示例<&> / {{unknown}} / 示例<&>',
  )
  assert.equal(renderPromptTemplate('{{nested}}', values), '{{project}}')
  assert.equal(renderPromptTemplate('{{empty}}', values), '')
  assert.equal(
    renderPromptTemplate('`{{project}}`\n\n```md\n{{stageTitle}}\n```', values),
    '`示例<&>`\n\n```md\n阶段一\n```',
  )
  assert.equal(renderPromptTemplate(null, values), '')
})

test('extractPromptTemplateFields distinguishes omitted, empty and invalid frontmatter fields', () => {
  const omitted = extractPromptTemplateFields(SOURCE)
  assert.deepEqual(omitted.full, { present: false, value: undefined })
  assert.deepEqual(omitted.short, { present: false, value: undefined })

  const withFields = SOURCE.replace(
    'project: 示例项目\n',
    'project: 示例项目\npromptTemplateFile: docs/full.md\nshortPromptTemplateFile: ""\n',
  )
  const fields = extractPromptTemplateFields(withFields)
  assert.deepEqual(fields.full, { present: true, value: 'docs/full.md' })
  assert.deepEqual(fields.short, { present: true, value: '' })

  const invalidType = extractPromptTemplateFields(SOURCE.replace(
    'project: 示例项目\n',
    'project: 示例项目\npromptTemplateFile: 42\n',
  ))
  assert.deepEqual(invalidType.full, { present: true, value: 42 })

  const broken = extractPromptTemplateFields('---\nstages: [\n---\n')
  assert.deepEqual(broken.full, { present: false, value: undefined })
  assert.deepEqual(broken.short, { present: false, value: undefined })
})

test('custom full and short templates use all documented placeholders including parallel fields', () => {
  const afterA = advanceWorkflowText(V2_SOURCE, { expectedStageId: 'A' })
  const template = [
    '{{project}}|{{workflow}}|{{version}}|{{workflowFile}}|{{stageTitle}}|{{stageId}}',
    '{{stageLocation}}',
    '{{goal}}',
    '{{boundary}}',
    '{{outputs}}',
    '{{acceptance}}',
    '{{notes}}',
    '{{checklist}}',
    '{{checklistProgress}}',
    '{{nextStep}}',
    '{{precondition}}',
    '{{statusLine}}',
    '{{parallelBoundary}}',
    '{{branchTitle}}',
    '{{parallelGroup}}',
  ].join('\n')
  for (const generate of [generateStagePrompt, generateShortStagePrompt]) {
    const result = generate(afterA.state, { stageId: 'B1', workflowFile: 'docs/WORKFLOW.md', template })
    assert.equal(result.includes('{{'), false)
    assert.match(result, /^并行示例\|software-dev\|2\|docs\/WORKFLOW\.md\|烧录方案\|B1/)
    assert.match(result, /并行组「并行业务」的分支「烧录分支」，本分支第 1\/3 个阶段，烧录方案（B1）/)
    assert.match(result, /1\. 分支互不依赖/)
    assert.match(result, /- 当前阶段尚未列出小步骤/)
    assert.match(result, /0 \/ 0/)
    assert.match(result, /前置阶段「共用基础」（A）已完成（status: done），并行组「并行业务」已开启/)
    assert.match(result, /当前分支阶段在 WORKFLOW\.md 中的状态为 active/)
    assert.ok(result.includes('不要修改 WORKFLOW.md 中任何阶段的 `status`'))
    assert.match(result, /## 并行组协作边界/)
    assert.match(result, /烧录分支/)
    assert.match(result, /并行业务/)
  }
})

test('inspectWorkflowSource applies full and short templates per active stage', () => {
  const afterA = advanceWorkflowText(V2_SOURCE, { expectedStageId: 'A' })
  const inspected = inspectWorkflowSource(afterA.source, {
    fileLabel: 'docs/WORKFLOW.md',
    fullTemplate: 'FULL {{stageId}} {{stageTitle}} {{unknown}}',
    shortTemplate: 'SHORT {{stageId}} {{nextStep}} {{unknown}}',
  })
  assert.equal(inspected.status, 'ready')
  assert.deepEqual(Object.keys(inspected.prompts).sort(), ['B1', 'B2', 'B3'])
  assert.equal(inspected.prompts.B1, 'FULL B1 烧录方案 {{unknown}}')
  assert.equal(inspected.prompt, inspected.prompts.B1)
  assert.match(inspected.shortPrompts.B2, /^SHORT B2 /)
  assert.match(inspected.shortPrompts.B2, /\{\{unknown\}\}$/)
  assert.equal(inspected.shortPrompt, inspected.shortPrompts.B1)
})

test('built-in full prompt removes repeated rules and short prompt stays stage-focused', () => {
  const state = parseWorkflow(CHECKLIST_SOURCE)
  const prompt = generateStagePrompt(state)
  assert.equal((prompt.match(/不要修改 WORKFLOW\.md 的阶段状态/g) ?? []).length, 1)
  assert.doesNotMatch(prompt, /不要修改 WORKFLOW\.md 中任何阶段的 `status`/)
  assert.equal((prompt.match(/小步骤全部勾选也不会完成大阶段/g) ?? []).length, 1)
  assert.equal((prompt.match(/只推进当前阶段/g) ?? []).length, 1)
  assert.equal((prompt.match(/不依赖任何特定对话历史/g) ?? []).length, 1)
  for (const expected of [
    '输出系统总体架构与分层边界。',
    '只到模块与接口职责，不写实现代码。',
    'docs/architecture.md',
    '架构图、边界与依赖方向清楚。',
    '所有设计文档放在 docs/ 下',
    '## 当前阶段执行清单',
    '## 前置条件检查',
    '## 执行约定',
  ]) {
    assert.ok(prompt.includes(expected), `missing prompt content: ${expected}`)
  }

  const afterA = advanceWorkflowText(V2_SOURCE, { expectedStageId: 'A' })
  const parallelPrompt = generateStagePrompt(afterA.state, { stageId: 'B1' })
  assert.equal((parallelPrompt.match(/## 并行组协作边界/g) ?? []).length, 1)
  assert.equal((parallelPrompt.match(/不要修改 WORKFLOW\.md 的阶段状态/g) ?? []).length, 1)
  assert.doesNotMatch(parallelPrompt, /当前阶段属于并行组「并行业务」的分支「烧录分支」。并行组共有/)
  assert.doesNotMatch(parallelPrompt, /不要提前执行同一分支的后续阶段/)

  const short = generateShortStagePrompt(afterA.state, { stageId: 'B1' })
  assert.match(short, /^# 并行示例 · 烧录方案/)
  assert.match(short, /并行组「并行业务」的分支「烧录分支」/)
  assert.match(short, /小步骤进度：0 \/ 0/)
  assert.match(short, /下一步：当前阶段尚未列出小步骤/)
  assert.match(short, /只处理上面的下一步或等待事项/)
  assert.match(short, /不修改任何阶段 `status`/)
  assert.doesNotMatch(short, /分支互不依赖/)
  assert.doesNotMatch(short, /^## (?:目标|边界|执行清单|产出与验收)$/m)
  assert.doesNotMatch(short, /## 并行组协作边界/)
  assert.doesNotMatch(short, /## 前置条件检查/)
  assert.doesNotMatch(short, /先阅读与当前阶段相关的现有代码/)
})

test('setStageChecklist toggles only the checkbox marker and leaves status and other bytes untouched', () => {
  const before = CHECKLIST_SOURCE
  const state = parseWorkflow(before)
  const items = state.stages[0].checklist.map((item, index) => index === 0 ? { ...item, checked: true } : item)
  const result = setStageChecklist(before, {
    stageId: 'arch',
    items,
    expectedRevision: revisionOf(before),
  })
  assert.equal(result.source, before.replace('- [ ] 编写架构方案', '- [x] 编写架构方案'))
  assert.deepEqual(result.state.stages.map(stage => stage.status), ['active', 'pending', 'pending'])
  assert.equal(splitFrontmatter(result.source).frontmatter, splitFrontmatter(before).frontmatter)
  assert.equal(
    splitFrontmatter(result.source).body,
    splitFrontmatter(before).body.replace('- [ ] 编写架构方案', '- [x] 编写架构方案'),
  )
  assert.equal(result.edits.length, 1)
  assert.equal(result.checklist[0].checked, true)
  assert.match(result.source, /status: active   # 当前阶段/)
})

test('setStageChecklist edits, reorders, adds and removes items while preserving unrelated prose', () => {
  const before = CHECKLIST_SOURCE.replace(
    '### 执行清单\n- [ ] 编写架构方案\n- [x] 用户审核架构方案\n- [ ] 落实代码骨架\n',
    '### 执行清单\n说明文字必须保留。\n- [ ] 编写架构方案\n\n- [x] 用户审核架构方案\n- [ ] 落实代码骨架\n尾注也必须保留。\n',
  )
  const items = [
    { text: '独立实现', checked: false },
    { text: '编写架构方案', checked: true },
    { text: '登记版本变动', checked: false },
    { text: '用户终验', checked: true },
  ]
  const edited = setStageChecklist(before, { stageId: 'arch', items })
  assert.deepEqual(parseWorkflow(edited.source).stages[0].checklist, items)
  assert.match(edited.source, /说明文字必须保留。/)
  assert.match(edited.source, /尾注也必须保留。/)
  assert.equal(splitFrontmatter(edited.source).frontmatter, splitFrontmatter(before).frontmatter)
  assert.equal(edited.state.stages[0].status, 'active')

  const shrunk = setStageChecklist(edited.source, {
    stageId: 'arch',
    items: [{ text: '登记版本变动', checked: false }],
  })
  assert.deepEqual(parseWorkflow(shrunk.source).stages[0].checklist, [{ text: '登记版本变动', checked: false }])
  assert.match(shrunk.source, /说明文字必须保留。/)
  assert.match(shrunk.source, /尾注也必须保留。/)
  assert.equal(shrunk.state.stages[0].status, 'active')
})

test('setStageChecklist creates an execution section on a stage that has none, with CRLF and BOM preserved', () => {
  const expected = SOURCE.replace(
    '构建命令通过。\n',
    '构建命令通过。\n\n### 执行清单\n- [ ] 实现接口\n- [x] 审核\n',
  )
  const items = [{ text: '实现接口', checked: false }, { text: '审核', checked: true }]
  const result = setStageChecklist(SOURCE, { stageId: 'skeleton', items })
  assert.equal(result.source, expected)
  assert.deepEqual(parseWorkflow(result.source).stages.find(stage => stage.id === 'skeleton').checklist, items)
  assert.deepEqual(parseWorkflow(result.source).stages.map(stage => stage.status), ['active', 'pending', 'pending'])

  const crlf = `\uFEFF${SOURCE.replace(/\n/g, '\r\n')}`
  const crlfResult = setStageChecklist(crlf, { stageId: 'arch', items: [{ text: '新步骤', checked: false }] })
  assert.ok(crlfResult.source.startsWith('\uFEFF---\r\n'))
  assert.equal(/(?<!\r)\n/.test(crlfResult.source), false)
  assert.match(crlfResult.source, /### 执行清单\r\n- \[ \] 新步骤\r\n/)
  assert.match(crlfResult.source, /status: active   # 当前阶段/)
})

test('checklist writes validate revision, target stage, item shape and missing stage sections', () => {
  const state = parseWorkflow(CHECKLIST_SOURCE)
  const items = state.stages[0].checklist
  assert.throws(
    () => setStageChecklist(CHECKLIST_SOURCE, { stageId: 'arch', items, expectedRevision: 'outdated' }),
    error => error.code === 'STALE_REVISION',
  )
  assert.throws(
    () => setStageChecklist(CHECKLIST_SOURCE, { stageId: 'missing', items }),
    error => error.code === 'STAGE_NOT_FOUND',
  )
  assert.throws(
    () => setStageChecklist(CHECKLIST_SOURCE, { stageId: 'arch', items: [{ text: '', checked: false }] }),
    error => error.code === 'INVALID_CHECKLIST',
  )
  assert.throws(
    () => setStageChecklist(CHECKLIST_SOURCE, { stageId: 'arch', items: [{ text: 'x', checked: 'yes' }] }),
    error => error.code === 'INVALID_CHECKLIST',
  )
  assert.throws(
    () => setStageChecklist(CHECKLIST_SOURCE, { stageId: 'arch', items: [{ text: 'a\nb', checked: false }] }),
    error => error.code === 'INVALID_CHECKLIST',
  )
  assert.throws(
    () => setStageChecklist(CHECKLIST_SOURCE, { stageId: 'arch' }),
    error => error.code === 'INVALID_CHECKLIST',
  )
  const noSection = '---\nworkflow: x\nversion: 1\nproject: X\nnotes: []\nstages:\n  - id: a\n    title: A\n    status: active\n---\n\n# 没有阶段小节\n'
  assert.throws(
    () => setStageChecklist(noSection, { stageId: 'a', items: [{ text: 'x', checked: false }] }),
    error => error.code === 'STAGE_SECTION_NOT_FOUND',
  )
  const noop = setStageChecklist(CHECKLIST_SOURCE, { stageId: 'arch', items: publicItems(items) })
  assert.equal(noop.source, CHECKLIST_SOURCE)
  assert.equal(noop.edits.length, 0)
})

test('version 2 checklists stay stage-local and short prompts identify the parallel branch', () => {
  const source = v2Source({ A: 'done', B1: 'active', B2: 'active', B3: 'active' }).replace(
    '## B1 — 烧录方案\n',
    '## B1 — 烧录方案\n\n### 执行清单\n- [ ] 写烧录方案\n- [ ] 用户审核\n',
  )
  const state = parseWorkflow(source)
  const b1 = state.stages.find(stage => stage.id === 'B1')
  assert.deepEqual(b1.checklist, [
    { text: '写烧录方案', checked: false },
    { text: '用户审核', checked: false },
  ])
  const short = generateShortStagePrompt(state, { stageId: 'B1', workflowFile: 'docs/WORKFLOW.md' })
  assert.match(short, /并行组「并行业务」的分支「烧录分支」/)
  assert.match(short, /本分支第 1\/3 个阶段/)
  assert.match(short, /小步骤进度：0 \/ 2/)
  assert.match(short, /下一步：写烧录方案/)
  assert.match(short, /读取 `docs\/WORKFLOW\.md` 中当前阶段对应小节/)
  assert.doesNotMatch(short, /- \[[ x]\]|用户审核/)
  assert.doesNotMatch(short, /^## (?:目标|边界|执行清单|产出与验收)$/m)
  assert.doesNotMatch(short, /## 并行组协作边界/)
  assert.doesNotMatch(short, /## 前置条件检查/)
  const changed = setStageChecklist(source, {
    stageId: 'B1',
    items: [{ text: '写烧录方案', checked: true }, { text: '用户审核', checked: false }],
  })
  assert.deepEqual(changed.state.stages.map(stage => stage.status), state.stages.map(stage => stage.status))
  const changedShort = generateShortStagePrompt(changed.state, { stageId: 'B1' })
  assert.match(changedShort, /小步骤进度：1 \/ 2/)
  assert.match(changedShort, /下一步：用户审核/)
  assert.doesNotMatch(changedShort, /写烧录方案|- \[[ x]\]/)
  assert.equal(generateShortStagePrompt(changed.state, { stageId: 'B1', template: '{{nextStep}}' }), '用户审核')
  assert.equal(changed.state.stages.find(stage => stage.id === 'B2').checklist.length, 0)
})

test('body-marker fallback still exposes checklists read-only and refreshes short prompts', () => {
  const broken = `---
workflow: recovered
version: [broken
---

<!-- workflow-stage {"id":"arch","title":"恢复阶段","status":"active","project":"恢复项目","notes":[]} -->

## arch

### 目标
恢复目标。

### 边界
恢复边界。

### 必须产出
恢复产出。

### 验收标准
恢复验收。

### 执行清单
- [x] 已完成子步骤
- [ ] 下一条子步骤
`
  const snapshot = inspectWorkflowSource(broken)
  assert.equal(snapshot.status, 'fallback')
  assert.deepEqual(snapshot.state.stages[0].checklist, [
    { text: '已完成子步骤', checked: true },
    { text: '下一条子步骤', checked: false },
  ])
  assert.match(snapshot.prompt, /- \[x\] 已完成子步骤/)
  assert.match(snapshot.shortPrompt, /^# 恢复项目 · 恢复阶段/)
  assert.match(snapshot.shortPrompt, /小步骤进度：1 \/ 2/)
  assert.match(snapshot.shortPrompt, /下一步：下一条子步骤/)
  assert.doesNotMatch(snapshot.shortPrompt, /已完成子步骤|- \[[ x]\]/)
  assert.doesNotMatch(snapshot.shortPrompt, /恢复目标。|恢复边界。|恢复产出。|恢复验收。/)
  assert.doesNotMatch(snapshot.shortPrompt, /下一步小步骤/)
  assert.throws(
    () => setStageChecklist(broken, { stageId: 'arch', items: [{ text: '不能写入', checked: false }] }),
    error => error.code === 'YAML_PARSE_ERROR',
  )
})

test('setStageChecklist inserts items into an existing empty section, preserves its prose, and can clear them again', () => {
  const before = SOURCE.replace(
    '### 验收标准\n- 架构图、边界与依赖方向清楚。\n',
    '### 验收标准\n- 架构图、边界与依赖方向清楚。\n\n### 执行清单\n说明文字保留。\n',
  )
  const items = [{ text: '新建项', checked: false }, { text: '已完成项', checked: true }]
  const added = setStageChecklist(before, { stageId: 'arch', items })
  assert.match(added.source, /### 执行清单\n- \[ \] 新建项\n- \[x\] 已完成项\n\n说明文字保留。/)
  assert.deepEqual(parseWorkflow(added.source).stages[0].checklist, items)
  assert.match(added.source, /说明文字保留。/)
  const cleared = setStageChecklist(added.source, { stageId: 'arch', items: [] })
  assert.deepEqual(parseWorkflow(cleared.source).stages[0].checklist, [])
  assert.match(cleared.source, /### 执行清单\n\n说明文字保留。/)
  assert.match(cleared.source, /status: active   # 当前阶段/)
})

test('setStageChecklist handles an empty stage H2 immediately followed by the next H2', () => {
  const compact = `---
workflow: compact
version: 1
project: Compact
notes: []
stages:
  - id: a
    title: A
    status: active
  - id: b
    title: B
    status: pending
---

## a
## b
`
  const result = setStageChecklist(compact, { stageId: 'a', items: [{ text: '新建项', checked: false }] })
  assert.equal(
    result.source,
    compact.replace('## a\n## b\n', '## a\n### 执行清单\n- [ ] 新建项\n## b\n'),
  )
  assert.deepEqual(parseWorkflow(result.source).stages.find(stage => stage.id === 'a').checklist, [
    { text: '新建项', checked: false },
  ])
})

test('setStageChecklist refuses an update whose generated file would exceed the 1 MiB limit', () => {
  const oversized = Array.from({ length: 300 }, (_, index) => ({
    text: `${index}-`.padEnd(3900, 'x'),
    checked: false,
  }))
  assert.throws(
    () => setStageChecklist(SOURCE, { stageId: 'arch', items: oversized }),
    error => error.code === 'WORKFLOW_TOO_LARGE',
  )
})

function publicItems(items) {
  return items.map(item => ({ text: item.text, checked: item.checked }))
}
