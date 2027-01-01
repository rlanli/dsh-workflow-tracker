import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, test } from 'node:test'
import { normalizePromptTemplateFile, normalizeWorkflowFile, WorkflowTrackerService } from '../lib/service.js'
import { MAX_WORKFLOW_BYTES, revisionOf } from '../lib/workflow.js'

const cleanup = []
afterEach(async () => {
  await Promise.all(cleanup.splice(0).map(dir => rm(dir, { recursive: true, force: true })))
})

const SOURCE = `---
workflow: service-test
version: 1
project: 服务测试
notes:
  - 注意保留正文
stages:
  - id: one
    title: 第一阶段
    status: active
  - id: two
    title: 第二阶段
    status: pending
  - id: three
    title: 第三阶段
    status: pending
---

# 正文

## one
### 目标
目标一
### 边界
边界一
### 产出
产出一
### 验收标准
验收一
`

async function fixture(source = SOURCE, file = 'WORKFLOW.md') {
  const root = await mkdtemp(path.join(tmpdir(), 'dsh-workflow-test-'))
  cleanup.push(root)
  const target = path.join(root, ...file.split('/'))
  await mkdir(path.dirname(target), { recursive: true })
  if (source !== null) await writeFile(target, source, 'utf8')
  const session = { id: 'session/test', header: { cwd: root } }
  const ctx = {
    sessions: { get: id => id === session.id ? session : undefined },
    get: name => name === 'workingDirectory' ? { get: value => value === session ? root : undefined } : undefined,
  }
  return { root, target, session, ctx }
}

test('normalizeWorkflowFile accepts project-relative Markdown paths only', () => {
  assert.equal(normalizeWorkflowFile(undefined), 'WORKFLOW.md')
  assert.equal(normalizeWorkflowFile(' docs\\WORKFLOW.md '), 'docs/WORKFLOW.md')
  assert.equal(normalizeWorkflowFile('./a/b.markdown'), 'a/b.markdown')
  for (const bad of ['', '   ', null, 42, '/abs/WORKFLOW.md', 'C:\\x\\WORKFLOW.md', 'C:/x/WORKFLOW.md', '../WORKFLOW.md', 'docs/../../x.md', '.', 'WORKFLOW.txt']) {
    assert.throws(() => normalizeWorkflowFile(bad), error => error.code === 'INVALID_CONFIG_PATH', `expected rejection for ${JSON.stringify(bad)}`)
  }
})

test('getState reads the session cwd and reports missing file without throwing', async () => {
  const { ctx, session, target } = await fixture(null)
  const service = new WorkflowTrackerService(ctx, { workflowFile: 'WORKFLOW.md' })
  const missing = await service.getState(session.id)
  assert.equal(missing.status, 'missing')
  assert.equal(missing.workflowFile, 'WORKFLOW.md')
  assert.equal(missing.projectDirectoryName, path.basename(path.dirname(target)))
  assert.equal(missing.state, null)
  assert.equal((await service.getState('session/missing')).error.code, 'SESSION_NOT_FOUND')
})

test('normalizePromptTemplateFile accepts project-relative Markdown paths only', () => {
  assert.equal(normalizePromptTemplateFile(' docs\\prompt.md '), 'docs/prompt.md')
  assert.equal(normalizePromptTemplateFile('./.dsh/workflow-prompt.markdown'), '.dsh/workflow-prompt.markdown')
  for (const bad of ['', '   ', null, 42, '/abs/prompt.md', 'C:\\x\\prompt.md', 'C:prompt.md', '../prompt.md', 'docs/../../x.md', '.', 'prompt.txt']) {
    assert.throws(() => normalizePromptTemplateFile(bad), error => error.code === 'INVALID_CONFIG_PATH', `expected rejection for ${JSON.stringify(bad)}`)
  }
})

test('configured nested Markdown path is read from the project root', async () => {
  const { ctx, session, target } = await fixture(SOURCE, 'docs/WORKFLOW.md')
  const service = new WorkflowTrackerService(ctx, { workflowFile: 'docs\\WORKFLOW.md' })
  const snapshot = await service.getState(session.id)
  assert.equal(snapshot.status, 'ready')
  assert.equal(snapshot.workflowFile, 'docs/WORKFLOW.md')
  assert.equal(snapshot.projectRoot, path.dirname(path.dirname(target)))
  assert.equal(snapshot.state.activeStageId, 'one')
  assert.match(snapshot.prompt, /工作流文件：docs\/WORKFLOW\.md/)
})

test('invalid config is reported as a snapshot error and never writes outside the project', async () => {
  const { ctx, session, target } = await fixture()
  for (const value of ['../escape.md', 'C:/absolute.md', 'foo.txt']) {
    const service = new WorkflowTrackerService(ctx, { workflowFile: value })
    const snapshot = await service.getState(session.id)
    assert.equal(snapshot.status, 'error')
    assert.equal(snapshot.error.code, 'INVALID_CONFIG_PATH')
    assert.equal(await readFile(target, 'utf8'), SOURCE)
  }
})

test('getSource returns exact raw text for a read-only error snapshot without putting source in getState', async () => {
  const broken = SOURCE.replace('stages:', 'stages: [')
  const { ctx, session, target } = await fixture(broken)
  const service = new WorkflowTrackerService(ctx)
  const snapshot = await service.getState(session.id)
  assert.equal(snapshot.status, 'error')
  assert.equal(Object.hasOwn(snapshot, 'source'), false)

  const raw = await service.getSource(session.id)
  assert.equal(raw.ok, true)
  assert.equal(raw.exists, true)
  assert.equal(raw.workflowFile, 'WORKFLOW.md')
  assert.equal(raw.source, broken)
  assert.equal(raw.revision, revisionOf(broken))
  assert.equal(raw.snapshot.status, 'error')
  assert.equal(raw.snapshot.revision, revisionOf(broken))

  const repaired = await service.saveSource(session.id, SOURCE, raw.revision)
  assert.equal(repaired.ok, true)
  assert.equal(repaired.snapshot.status, 'ready')
  assert.equal(await readFile(target, 'utf8'), SOURCE)
})

test('saveSource writes the complete edited source verbatim, preserving BOM and CRLF', async () => {
  const crlf = `\uFEFF${SOURCE.replace(/\n/g, '\r\n')}`
  const { ctx, session, target } = await fixture(crlf)
  const service = new WorkflowTrackerService(ctx)
  const raw = await service.getSource(session.id)
  assert.equal(raw.source, crlf)
  const edited = crlf.replace('目标一', '目标一（已编辑）')
  const saved = await service.saveSource(session.id, edited, raw.revision)
  assert.equal(saved.ok, true)
  assert.equal(saved.snapshot.status, 'ready')
  assert.equal(saved.source, edited)
  assert.equal(saved.revision, revisionOf(edited))
  assert.equal(await readFile(target, 'utf8'), edited)
})

test('saveSource creates a missing file only with a null revision and rejects stale saves', async () => {
  const missingFixture = await fixture(null)
  const createService = new WorkflowTrackerService(missingFixture.ctx)
  const missing = await createService.getSource(missingFixture.session.id)
  assert.equal(missing.ok, true)
  assert.equal(missing.exists, false)
  assert.equal(missing.source, '')
  assert.equal(missing.revision, null)

  const created = await createService.saveSource(missingFixture.session.id, SOURCE, null)
  assert.equal(created.ok, true)
  assert.equal(created.snapshot.status, 'ready')
  assert.equal(await readFile(missingFixture.target, 'utf8'), SOURCE)
  const secondCreate = await createService.saveSource(
    missingFixture.session.id,
    SOURCE.replace('服务测试', '不应覆盖'),
    null,
  )
  assert.equal(secondCreate.ok, false)
  assert.equal(secondCreate.code, 'STALE_REVISION')
  assert.equal(await readFile(missingFixture.target, 'utf8'), SOURCE)

  const { ctx, session, target } = await fixture()
  const service = new WorkflowTrackerService(ctx)
  const before = await service.getSource(session.id)
  const external = SOURCE.replace('服务测试', '外部修改')
  await writeFile(target, external, 'utf8')
  const stale = await service.saveSource(session.id, SOURCE, before.revision)
  assert.equal(stale.ok, false)
  assert.equal(stale.code, 'STALE_REVISION')
  assert.equal(stale.snapshot.status, 'ready')
  assert.equal(await readFile(target, 'utf8'), external)
})

test('saveSource rejects invalid input and oversized content before touching the file', async () => {
  const { ctx, session, target } = await fixture()
  const service = new WorkflowTrackerService(ctx)
  for (const source of [null, 42, undefined]) {
    const result = await service.saveSource(session.id, source, revisionOf(SOURCE))
    assert.equal(result.ok, false)
    assert.equal(result.code, 'INVALID_REQUEST')
  }
  for (const revision of [undefined, '']) {
    const result = await service.saveSource(session.id, SOURCE, revision)
    assert.equal(result.ok, false)
    assert.equal(result.code, 'INVALID_REQUEST')
  }
  const oversized = await service.saveSource(
    session.id, 'x'.repeat(MAX_WORKFLOW_BYTES + 1), revisionOf(SOURCE),
  )
  assert.equal(oversized.ok, false)
  assert.equal(oversized.code, 'WORKFLOW_TOO_LARGE')
  assert.equal(await readFile(target, 'utf8'), SOURCE)
})

test('advanceStage persists exactly one transition and returns the new prompt', async () => {
  const { ctx, session, target } = await fixture()
  const service = new WorkflowTrackerService(ctx)
  const before = await service.getState(session.id)
  const result = await service.advanceStage(session.id, 'one', before.revision)
  assert.equal(result.ok, true)
  assert.equal(result.transition.completed.id, 'one')
  assert.equal(result.transition.current.id, 'two')
  assert.equal(result.snapshot.status, 'ready')
  assert.equal(result.snapshot.revision, revisionOf(await readFile(target, 'utf8')))
  assert.equal(result.snapshot.revision, revisionOf(SOURCE.replace('status: active', 'status: done').replace('title: 第二阶段\n    status: pending', 'title: 第二阶段\n    status: active')))
  assert.match(result.snapshot.prompt, /当前阶段：第 2\/3 阶段，第二阶段（two）/)
  assert.match(result.snapshot.prompt, /前置阶段「第一阶段」（one）已完成（status: done）。前置阶段已完成，可以开始本阶段。/)
  const after = await readFile(target, 'utf8')
  assert.equal(after, SOURCE.replace('status: active', 'status: done').replace('title: 第二阶段\n    status: pending', 'title: 第二阶段\n    status: active'))
  assert.equal(after.slice(after.indexOf('---', 3)), SOURCE.slice(SOURCE.indexOf('---', 3)))
})

test('stale stage and stale revision are rejected without touching the file', async () => {
  const { ctx, session, target } = await fixture()
  const service = new WorkflowTrackerService(ctx)
  const before = await service.getState(session.id)
  const staleRevision = await service.advanceStage(session.id, 'one', 'not-the-revision')
  assert.equal(staleRevision.ok, false)
  assert.equal(staleRevision.code, 'STALE_REVISION')
  assert.equal(staleRevision.snapshot.revision, before.revision)
  assert.equal(await readFile(target, 'utf8'), SOURCE)
  const staleStage = await service.advanceStage(session.id, 'two', before.revision)
  assert.equal(staleStage.ok, false)
  assert.equal(staleStage.code, 'STALE_STAGE')
  assert.equal(staleStage.snapshot.state.activeStageId, 'one')
  assert.equal(await readFile(target, 'utf8'), SOURCE)
})

test('concurrent advances serialize and a duplicate stale click cannot skip a stage', async () => {
  const { ctx, session, target } = await fixture()
  const service = new WorkflowTrackerService(ctx)
  const before = await service.getState(session.id)
  const [first, second, third] = await Promise.all([
    service.advanceStage(session.id, 'one', before.revision),
    service.advanceStage(session.id, 'one', before.revision),
    service.advanceStage(session.id, 'one', before.revision),
  ])
  assert.deepEqual([first.ok, second.ok, third.ok].sort(), [false, false, true])
  const rejected = [first, second, third].filter(result => !result.ok)
  assert.ok(rejected.every(result => result.code === 'STALE_REVISION'))
  const final = await service.getState(session.id)
  assert.deepEqual(final.state.stages.map(stage => stage.status), ['done', 'active', 'pending'])
  assert.equal(final.state.activeStageId, 'two')
  assert.match(await readFile(target, 'utf8'), /status: active/)
})

test('last stage advances to all done and later advance reports NO_ACTIVE_STAGE', async () => {
  const { ctx, session } = await fixture()
  const service = new WorkflowTrackerService(ctx)
  let snapshot = await service.getState(session.id)
  for (const id of ['one', 'two', 'three']) {
    const result = await service.advanceStage(session.id, id, snapshot.revision)
    assert.equal(result.ok, true)
    snapshot = result.snapshot
  }
  assert.equal(snapshot.state.counts.done, 3)
  assert.equal(snapshot.prompt, null)
  const again = await service.advanceStage(session.id, 'three', snapshot.revision)
  assert.equal(again.ok, false)
  assert.equal(again.code, 'NO_ACTIVE_STAGE')
})

test('invalid YAML falls back read-only and advance refuses while preserving the source', async () => {
  const broken = `---
workflow: broken
version: [oops
---

<!-- workflow-stage {"id":"a","title":"恢复阶段","status":"active","project":"恢复项目","notes":["只读"]} -->
<!-- workflow-stage {"id":"b","title":"下一阶段","status":"pending"} -->

## a
### 目标
恢复目标
### 边界
恢复边界
### 产出
恢复产出
### 验收标准
恢复验收
`
  const { ctx, session, target } = await fixture(broken)
  const service = new WorkflowTrackerService(ctx)
  const snapshot = await service.getState(session.id)
  assert.equal(snapshot.status, 'fallback')
  assert.equal(snapshot.error.code, 'YAML_PARSE_ERROR')
  assert.equal(snapshot.state.activeStageId, 'a')
  assert.match(snapshot.prompt, /恢复目标/)
  const result = await service.advanceStage(session.id, 'a', snapshot.revision)
  assert.equal(result.ok, false)
  assert.equal(result.code, 'YAML_PARSE_ERROR')
  assert.equal(await readFile(target, 'utf8'), broken)
})

test('oversized and non-file workflows are rejected before read or write', async () => {
  const huge = SOURCE + 'x'.repeat(1024 * 1024)
  const { ctx, session, target } = await fixture(huge)
  const service = new WorkflowTrackerService(ctx)
  const snapshot = await service.getState(session.id)
  assert.equal(snapshot.status, 'error')
  assert.equal(snapshot.error.code, 'WORKFLOW_TOO_LARGE')
  const result = await service.advanceStage(session.id, 'one', 'any')
  assert.equal(result.ok, false)
  assert.equal(result.code, 'WORKFLOW_TOO_LARGE')
  assert.equal(await readFile(target, 'utf8'), huge)

  const directoryFixture = await fixture(null, 'WORKFLOW.md')
  await mkdir(directoryFixture.target)
  const directoryService = new WorkflowTrackerService(directoryFixture.ctx)
  const directorySnapshot = await directoryService.getState(directoryFixture.session.id)
  assert.equal(directorySnapshot.status, 'error')
  assert.equal(directorySnapshot.error.code, 'WORKFLOW_NOT_FILE')
})

test('version 2 snapshots expose per-branch prompts and advance or roll back only the chosen stage', async () => {
  const source = `---
workflow: parallel-service
version: 2
project: 并行服务
notes: []
stages:
  - id: A
    title: 准备
    status: active
  - type: parallel
    id: g
    title: 并行组
    branches:
      - id: b1
        title: 分支一
        stages:
          - id: B1
            title: B1
            status: pending
          - id: C1
            title: C1
            status: pending
      - id: b2
        title: 分支二
        stages:
          - id: B2
            title: B2
            status: pending
          - id: C2
            title: C2
            status: pending
  - id: F
    title: 收尾
    status: pending
---
`
  const { ctx, session, target } = await fixture(source)
  const service = new WorkflowTrackerService(ctx)
  const before = await service.getState(session.id)
  assert.equal(before.status, 'ready')
  assert.deepEqual(Object.keys(before.prompts), ['A'])
  assert.equal(before.prompt, before.prompts.A)
  const afterA = await service.advanceStage(session.id, 'A', before.revision)
  assert.equal(afterA.ok, true)
  assert.deepEqual(afterA.snapshot.state.activeStageIds, ['B1', 'B2'])
  assert.deepEqual(Object.keys(afterA.snapshot.prompts).sort(), ['B1', 'B2'])
  assert.equal(afterA.snapshot.prompt, afterA.snapshot.prompts.B1)
  assert.match(afterA.snapshot.prompts.B2, /## 并行组协作边界/)
  const afterB2 = await service.advanceStage(session.id, 'B2', afterA.snapshot.revision)
  assert.equal(afterB2.ok, true)
  assert.deepEqual(afterB2.snapshot.state.activeStageIds, ['B1', 'C2'])
  assert.deepEqual(Object.keys(afterB2.snapshot.prompts).sort(), ['B1', 'C2'])
  assert.match(afterB2.snapshot.prompts.C2, /同一并行分支「分支二」的前置阶段「B2」/)
  assert.equal(afterB2.snapshot.state.stages.find(stage => stage.id === 'F').status, 'pending')
  const persisted = await readFile(target, 'utf8')
  assert.match(persisted, /id: C2\n            title: C2\n            status: active/)
  assert.match(persisted, /id: A\n    title: 准备\n    status: done/)
  const rolledBack = await service.rollbackStage(session.id, 'B2', afterB2.snapshot.revision)
  assert.equal(rolledBack.ok, true)
  assert.deepEqual(rolledBack.snapshot.state.activeStageIds, ['B1', 'B2'])
  assert.deepEqual(rolledBack.rollback.dependents, [{ id: 'C2', title: 'C2' }])
  assert.deepEqual(rolledBack.rollback.current, { id: 'B2', title: 'B2' })
  assert.deepEqual(Object.keys(rolledBack.snapshot.prompts).sort(), ['B1', 'B2'])
  assert.equal(rolledBack.snapshot.prompt, rolledBack.snapshot.prompts.B1)
  const afterRollback = await readFile(target, 'utf8')
  assert.match(afterRollback, /id: C2\n            title: C2\n            status: pending/)
  assert.match(afterRollback, /id: B2\n            title: B2\n            status: active/)
})

test('rollbackStage persists a completed stage and its dependent stages and returns a fresh snapshot', async () => {
  const { ctx, session, target } = await fixture()
  const service = new WorkflowTrackerService(ctx)
  const before = await service.getState(session.id)
  const advanced = await service.advanceStage(session.id, 'one', before.revision)
  const rolledBack = await service.rollbackStage(session.id, 'one', advanced.snapshot.revision)
  assert.equal(rolledBack.ok, true)
  assert.deepEqual(rolledBack.snapshot.state.stages.map(stage => stage.status), ['active', 'pending', 'pending'])
  assert.deepEqual(rolledBack.rollback, {
    stage: { id: 'one', title: '第一阶段' },
    status: 'active',
    dependents: [{ id: 'two', title: '第二阶段' }],
    current: { id: 'one', title: '第一阶段' },
    branch: null,
  })
  assert.equal(await readFile(target, 'utf8'), SOURCE)
  assert.match(rolledBack.snapshot.prompt, /当前阶段：第 1\/3 阶段，第一阶段（one）/)

  const notDone = await service.rollbackStage(session.id, 'two', rolledBack.snapshot.revision)
  assert.equal(notDone.ok, false)
  assert.equal(notDone.code, 'STAGE_NOT_DONE')
  assert.equal(await readFile(target, 'utf8'), SOURCE)
  const missing = await service.rollbackStage(session.id, 'missing', rolledBack.snapshot.revision)
  assert.equal(missing.code, 'STAGE_NOT_FOUND')
  const stale = await service.rollbackStage(session.id, 'one', 'not-the-revision')
  assert.equal(stale.code, 'STALE_REVISION')
  const invalid = await service.rollbackStage(session.id, '', rolledBack.snapshot.revision)
  assert.equal(invalid.code, 'INVALID_REQUEST')
})

test('setStageChecklist persists the checklist, refreshes both prompts, and leaves the stage status unchanged', async () => {
  const source = SOURCE.replace(
    '### 验收标准\n验收一\n',
    '### 验收标准\n验收一\n\n### 执行清单\n- [ ] 第一项\n- [x] 第二项\n',
  )
  const { ctx, session, target } = await fixture(source)
  const service = new WorkflowTrackerService(ctx)
  const before = await service.getState(session.id)
  assert.deepEqual(before.state.stages[0].checklist, [
    { text: '第一项', checked: false },
    { text: '第二项', checked: true },
  ])
  assert.match(before.prompt, /- \[x\] 第二项/)
  assert.match(before.shortPrompt, /小步骤进度：1 \/ 2/)
  assert.match(before.shortPrompt, /下一步：第一项/)
  assert.doesNotMatch(before.shortPrompt, /- \[[ x]\]|第二项/)
  assert.deepEqual(before.shortPrompts, { one: before.shortPrompt })

  const items = [
    { text: '第一项', checked: false },
    { text: '第二项', checked: false },
    { text: '第三项', checked: true },
  ]
  const result = await service.setStageChecklist(session.id, 'one', items, before.revision)
  assert.equal(result.ok, true)
  assert.deepEqual(result.checklist, items)
  assert.deepEqual(result.snapshot.state.stages[0].checklist, items)
  assert.equal(result.snapshot.state.stages[0].status, 'active')
  assert.equal(result.snapshot.state.activeStageId, 'one')
  assert.match(result.snapshot.prompt, /- \[x\] 第三项/)
  assert.match(result.snapshot.shortPrompt, /小步骤进度：1 \/ 3/)
  assert.match(result.snapshot.shortPrompt, /下一步：第一项/)
  assert.doesNotMatch(result.snapshot.shortPrompt, /第二项|第三项|- \[[ x]\]/)
  assert.equal(result.snapshot.revision, revisionOf(await readFile(target, 'utf8')))
  assert.equal(
    await readFile(target, 'utf8'),
    source.replace('- [x] 第二项\n', '- [ ] 第二项\n- [x] 第三项\n'),
  )

  const allDone = await service.setStageChecklist(
    session.id,
    'one',
    items.map(item => ({ ...item, checked: true })),
    result.snapshot.revision,
  )
  assert.equal(allDone.ok, true)
  assert.equal(allDone.snapshot.state.stages[0].status, 'active')
  assert.match(allDone.snapshot.shortPrompt, /小步骤进度：3 \/ 3/)
  assert.match(allDone.snapshot.shortPrompt, /下一步：当前执行清单已全部勾选，等待用户/)
  assert.doesNotMatch(allDone.snapshot.shortPrompt, /第一项|第二项|第三项|- \[[ x]\]/)
  assert.doesNotMatch(allDone.snapshot.shortPrompt, /下一步小步骤/)

  const persisted = await readFile(target, 'utf8')
  const stale = await service.setStageChecklist(session.id, 'one', items, before.revision)
  assert.equal(stale.ok, false)
  assert.equal(stale.code, 'STALE_REVISION')
  assert.equal(await readFile(target, 'utf8'), persisted)

  const invalid = await service.setStageChecklist(session.id, 'one', null, allDone.snapshot.revision)
  assert.equal(invalid.ok, false)
  assert.equal(invalid.code, 'INVALID_REQUEST')
  const unknown = await service.setStageChecklist(session.id, 'missing', items, allDone.snapshot.revision)
  assert.equal(unknown.ok, false)
  assert.equal(unknown.code, 'STAGE_NOT_FOUND')
  assert.equal(await readFile(target, 'utf8'), persisted)
})

test('setStageChecklist refuses generated content over 1 MiB and leaves the file untouched', async () => {
  const { ctx, session, target } = await fixture()
  const service = new WorkflowTrackerService(ctx)
  const before = await service.getState(session.id)
  const items = Array.from({ length: 300 }, (_, index) => ({
    text: `${index}-`.padEnd(3900, 'x'),
    checked: false,
  }))
  const result = await service.setStageChecklist(session.id, 'one', items, before.revision)
  assert.equal(result.ok, false)
  assert.equal(result.code, 'WORKFLOW_TOO_LARGE')
  assert.equal(await readFile(target, 'utf8'), SOURCE)
  assert.equal(result.snapshot.status, 'ready')
})

test('Flow loads archive changed source while panel mutations only sync the baseline', async () => {
  const { ctx, session, target } = await fixture()
  const service = new WorkflowTrackerService(ctx)
  const initial = await service.getFlowState(session.id)
  assert.equal(initial.snapshot.status, 'ready')
  assert.deepEqual(initial.history, [])
  assert.equal(initial.historyLimit, 10)

  const advanced = await service.advanceStage(session.id, 'one', initial.snapshot.revision)
  assert.equal(advanced.ok, true)
  const afterPanel = await service.getFlowState(session.id)
  assert.deepEqual(afterPanel.history, [])
  const afterPanelSource = await readFile(target, 'utf8')

  const external = afterPanelSource.replace('边界一', '边界一（外部更新）')
  await writeFile(target, external, 'utf8')
  const loaded = await service.getFlowState(session.id)
  assert.equal(loaded.snapshot.status, 'ready')
  assert.equal(loaded.snapshot.revision, revisionOf(external))
  assert.equal(loaded.history.length, 1)
  assert.equal(loaded.history[0].revision, revisionOf(afterPanelSource))
  assert.equal(loaded.history[0].status, 'ready')
  assert.equal(Object.hasOwn(loaded.history[0], 'source'), false)
  const unchanged = await service.getFlowState(session.id)
  assert.deepEqual(unchanged.history, loaded.history)
})

test('source saves do not create history until Flow loads the new source', async () => {
  const { ctx, session, target } = await fixture()
  const service = new WorkflowTrackerService(ctx)
  const initial = await service.getFlowState(session.id)
  const edited = SOURCE.replace('边界一', '边界一（源码编辑）')
  const saved = await service.saveSource(session.id, edited, initial.snapshot.revision)
  assert.equal(saved.ok, true)
  const loaded = await service.getFlowState(session.id)
  assert.equal(loaded.snapshot.revision, saved.snapshot.revision)
  assert.equal(await readFile(target, 'utf8'), edited)
  assert.equal(loaded.history.length, 1)
  assert.equal(loaded.history[0].revision, initial.snapshot.revision)
})

test('history keeps only the configured newest Flow versions', async () => {
  const { ctx, session, target } = await fixture()
  const service = new WorkflowTrackerService(ctx, { historyLimit: 2 })
  const initial = await service.getFlowState(session.id)
  assert.equal(initial.snapshot.status, 'ready')
  const revisions = [initial.snapshot.revision]
  let loaded = initial
  for (let index = 1; index <= 3; index += 1) {
    const source = SOURCE.replace('边界一', `边界一（第 ${index} 版）`)
    await writeFile(target, source, 'utf8')
    loaded = await service.getFlowState(session.id)
    revisions.push(loaded.snapshot.revision)
  }
  assert.equal(loaded.history.length, 2)
  assert.deepEqual(loaded.history.map(entry => entry.revision), [revisions[2], revisions[1]])
})

test('Flow history keeps the last valid version before a malformed load and restores it', async () => {
  const { ctx, session, target } = await fixture()
  const service = new WorkflowTrackerService(ctx)
  const initial = await service.getFlowState(session.id)
  const broken = SOURCE.replace('stages:', 'stages: [')
  await writeFile(target, broken, 'utf8')
  const failed = await service.getFlowState(session.id)
  assert.equal(failed.snapshot.status, 'error')
  assert.equal(failed.snapshot.revision, revisionOf(broken))
  assert.equal(failed.history.length, 1)
  assert.equal(failed.history[0].revision, initial.snapshot.revision)

  const restored = await service.rollbackHistory(session.id, failed.history[0].id, failed.snapshot.revision)
  assert.equal(restored.ok, true)
  assert.equal(restored.snapshot.status, 'ready')
  assert.equal(await readFile(target, 'utf8'), SOURCE)
  assert.equal(restored.history.length, 1)
  assert.equal(restored.history[0].revision, revisionOf(broken))
})

test('rollbackHistory restores a stored version, archives the replaced version and rejects stale state', async () => {
  const { ctx, session, target } = await fixture()
  const service = new WorkflowTrackerService(ctx)
  const initial = await service.getFlowState(session.id)
  const firstSource = SOURCE.replace('边界一', '边界一（第一版）')
  await writeFile(target, firstSource, 'utf8')
  const first = await service.getFlowState(session.id)
  const originalId = first.history[0].id
  assert.equal(first.history[0].revision, initial.snapshot.revision)

  const restored = await service.rollbackHistory(session.id, originalId, first.snapshot.revision)
  assert.equal(restored.ok, true)
  assert.equal(await readFile(target, 'utf8'), SOURCE)
  assert.equal(restored.snapshot.revision, initial.snapshot.revision)
  assert.equal(restored.history.length, 1)
  assert.equal(restored.history[0].revision, revisionOf(firstSource))

  const undone = await service.rollbackHistory(session.id, restored.history[0].id, restored.snapshot.revision)
  assert.equal(undone.ok, true)
  assert.equal(await readFile(target, 'utf8'), firstSource)
  assert.equal(undone.snapshot.revision, revisionOf(firstSource))
  assert.equal(undone.history[0].revision, revisionOf(SOURCE))

  const missing = await service.rollbackHistory(session.id, 'history-missing', undone.snapshot.revision)
  assert.equal(missing.ok, false)
  assert.equal(missing.code, 'HISTORY_NOT_FOUND')
  assert.equal(await readFile(target, 'utf8'), firstSource)

  const secondSource = SOURCE.replace('边界一', '边界一（第二版）')
  await writeFile(target, secondSource, 'utf8')
  const stale = await service.rollbackHistory(session.id, undone.history[0].id, undone.snapshot.revision)
  assert.equal(stale.ok, false)
  assert.equal(stale.code, 'STALE_REVISION')
  assert.equal(await readFile(target, 'utf8'), secondSource)
})

test('project templates from .dsh override built-in prompts and refresh on next read without changing revision', async () => {
  const { ctx, session, root } = await fixture()
  const service = new WorkflowTrackerService(ctx)
  const before = await service.getState(session.id)
  assert.equal(before.status, 'ready')
  assert.deepEqual(before.promptTemplates, {
    full: { kind: 'builtin', path: null, attemptedPath: '.dsh/workflow-prompt.md', fallbackReason: null },
    short: { kind: 'builtin', path: null, attemptedPath: '.dsh/workflow-short-prompt.md', fallbackReason: null },
  })
  assert.match(before.prompt, /^# 软件开发任务：服务测试 — 第一阶段/)
  assert.match(before.shortPrompt, /^# 服务测试 · 第一阶段/)
  assert.doesNotMatch(before.shortPrompt, /下一步小步骤/)

  await mkdir(path.join(root, '.dsh'), { recursive: true })
  await writeFile(path.join(root, '.dsh', 'workflow-prompt.md'), 'FULL {{project}} / {{stageTitle}} / {{unknown}}', 'utf8')
  await writeFile(path.join(root, '.dsh', 'workflow-short-prompt.md'), 'SHORT {{stageId}} {{nextStep}}', 'utf8')
  const loaded = await service.getState(session.id)
  assert.equal(loaded.status, 'ready')
  assert.equal(loaded.revision, before.revision)
  assert.deepEqual(loaded.promptTemplates, {
    full: { kind: 'project', path: '.dsh/workflow-prompt.md', attemptedPath: '.dsh/workflow-prompt.md', fallbackReason: null },
    short: { kind: 'project', path: '.dsh/workflow-short-prompt.md', attemptedPath: '.dsh/workflow-short-prompt.md', fallbackReason: null },
  })
  assert.equal(loaded.prompt, 'FULL 服务测试 / 第一阶段 / {{unknown}}')
  assert.match(loaded.shortPrompt, /^SHORT one /)
  assert.equal(loaded.revision, revisionOf(SOURCE))

  await writeFile(path.join(root, '.dsh', 'workflow-prompt.md'), 'UPDATED {{stageTitle}}', 'utf8')
  const refreshed = await service.getState(session.id)
  assert.equal(refreshed.prompt, 'UPDATED 第一阶段')
  assert.equal(refreshed.revision, before.revision)
})

test('configured template paths take priority, support empty-string disable and fall back without using project templates', async () => {
  const { ctx, session, root } = await fixture()
  await mkdir(path.join(root, '.dsh'), { recursive: true })
  await writeFile(path.join(root, '.dsh', 'workflow-prompt.md'), 'PROJECT {{stageTitle}}', 'utf8')
  await writeFile(path.join(root, '.dsh', 'workflow-short-prompt.md'), 'PROJECT SHORT', 'utf8')
  await mkdir(path.join(root, 'docs'), { recursive: true })
  await writeFile(path.join(root, 'docs', 'custom-prompt.md'), 'CONFIG {{project}}', 'utf8')

  const configured = new WorkflowTrackerService(ctx, {
    promptTemplateFile: 'docs\\custom-prompt.md',
    shortPromptTemplateFile: 'docs/missing-short.md',
  })
  const snapshot = await configured.getState(session.id)
  assert.equal(snapshot.prompt, 'CONFIG 服务测试')
  assert.deepEqual(snapshot.promptTemplates.full, {
    kind: 'config', path: 'docs/custom-prompt.md', attemptedPath: 'docs/custom-prompt.md', fallbackReason: null,
  })
  assert.deepEqual(snapshot.promptTemplates.short, {
    kind: 'builtin', path: null, attemptedPath: 'docs/missing-short.md', fallbackReason: 'missing',
  })
  assert.match(snapshot.shortPrompt, /^# 服务测试 · 第一阶段/)

  const disabled = new WorkflowTrackerService(ctx, { promptTemplateFile: '', shortPromptTemplateFile: '' })
  const builtin = await disabled.getState(session.id)
  assert.deepEqual(builtin.promptTemplates, {
    full: { kind: 'builtin', path: null, attemptedPath: null, fallbackReason: null },
    short: { kind: 'builtin', path: null, attemptedPath: null, fallbackReason: null },
  })
  assert.match(builtin.prompt, /^# 软件开发任务：服务测试 — 第一阶段/)
  assert.match(builtin.shortPrompt, /^# 服务测试 · 第一阶段/)

  const invalid = new WorkflowTrackerService(ctx, { promptTemplateFile: '../escape.md' })
  const invalidSnapshot = await invalid.getState(session.id)
  assert.equal(invalidSnapshot.status, 'ready')
  assert.deepEqual(invalidSnapshot.promptTemplates.full, {
    kind: 'builtin', path: null, attemptedPath: '../escape.md', fallbackReason: 'invalid_path',
  })
  assert.match(invalidSnapshot.prompt, /^# 软件开发任务：服务测试 — 第一阶段/)
  const advanced = await invalid.advanceStage(session.id, 'one', invalidSnapshot.revision)
  assert.equal(advanced.ok, true)
  assert.equal(advanced.snapshot.state.activeStageId, 'two')
  assert.equal(advanced.snapshot.promptTemplates.full.fallbackReason, 'invalid_path')
})

test('WORKFLOW.md frontmatter template paths override profile config and project convention', async () => {
  const source = SOURCE.replace(
    'project: 服务测试\n',
    'project: 服务测试\npromptTemplateFile: docs/front-full.md\nshortPromptTemplateFile: docs/front-short.md\n',
  )
  const { ctx, session, root } = await fixture(source)
  await mkdir(path.join(root, 'docs'), { recursive: true })
  await mkdir(path.join(root, '.dsh'), { recursive: true })
  await writeFile(path.join(root, 'docs', 'front-full.md'), 'FRONT FULL {{project}}', 'utf8')
  await writeFile(path.join(root, 'docs', 'front-short.md'), 'FRONT SHORT {{stageId}} {{stageTitle}}', 'utf8')
  await writeFile(path.join(root, 'docs', 'config-full.md'), 'CONFIG FULL', 'utf8')
  await writeFile(path.join(root, 'docs', 'config-short.md'), 'CONFIG SHORT', 'utf8')
  await writeFile(path.join(root, '.dsh', 'workflow-prompt.md'), 'PROJECT FULL', 'utf8')
  await writeFile(path.join(root, '.dsh', 'workflow-short-prompt.md'), 'PROJECT SHORT', 'utf8')

  const service = new WorkflowTrackerService(ctx, {
    promptTemplateFile: 'docs/config-full.md',
    shortPromptTemplateFile: 'docs/config-short.md',
  })
  const snapshot = await service.getState(session.id)
  assert.equal(snapshot.status, 'ready')
  assert.equal(snapshot.prompt, 'FRONT FULL 服务测试')
  assert.equal(snapshot.shortPrompt, 'FRONT SHORT one 第一阶段')
  assert.deepEqual(snapshot.promptTemplates.full, {
    kind: 'workflow', path: 'docs/front-full.md', attemptedPath: 'docs/front-full.md', fallbackReason: null,
  })
  assert.deepEqual(snapshot.promptTemplates.short, {
    kind: 'workflow', path: 'docs/front-short.md', attemptedPath: 'docs/front-short.md', fallbackReason: null,
  })
})

test('WORKFLOW.md template path failures and empty strings stop lower-priority fallbacks', async () => {
  const build = async (line) => {
    const source = SOURCE.replace('project: 服务测试\n', `project: 服务测试\n${line}\n`)
    const fx = await fixture(source)
    await mkdir(path.join(fx.root, 'docs'), { recursive: true })
    await mkdir(path.join(fx.root, '.dsh'), { recursive: true })
    await writeFile(path.join(fx.root, 'docs', 'config.md'), 'CONFIG SHOULD NOT WIN', 'utf8')
    await writeFile(path.join(fx.root, '.dsh', 'workflow-prompt.md'), 'PROJECT SHOULD NOT WIN', 'utf8')
    const service = new WorkflowTrackerService(fx.ctx, { promptTemplateFile: 'docs/config.md' })
    return { ...fx, service, snapshot: await service.getState(fx.session.id) }
  }

  const missing = await build('promptTemplateFile: docs/missing.md')
  assert.equal(missing.snapshot.status, 'ready')
  assert.deepEqual(missing.snapshot.promptTemplates.full, {
    kind: 'builtin', path: null, attemptedPath: 'docs/missing.md', fallbackReason: 'missing',
  })
  assert.match(missing.snapshot.prompt, /^# 软件开发任务：服务测试/)
  assert.doesNotMatch(missing.snapshot.prompt, /CONFIG SHOULD NOT WIN|PROJECT SHOULD NOT WIN/)

  const disabled = await build('promptTemplateFile: ""')
  assert.deepEqual(disabled.snapshot.promptTemplates.full, {
    kind: 'builtin', path: null, attemptedPath: null, fallbackReason: null,
  })
  assert.match(disabled.snapshot.prompt, /^# 软件开发任务：服务测试/)
  assert.doesNotMatch(disabled.snapshot.prompt, /CONFIG SHOULD NOT WIN|PROJECT SHOULD NOT WIN/)

  const invalid = await build('promptTemplateFile: "../escape.md"')
  assert.deepEqual(invalid.snapshot.promptTemplates.full, {
    kind: 'builtin', path: null, attemptedPath: '../escape.md', fallbackReason: 'invalid_path',
  })
  assert.match(invalid.snapshot.prompt, /^# 软件开发任务：服务测试/)

  const wrongType = await build('promptTemplateFile: 42')
  assert.deepEqual(wrongType.snapshot.promptTemplates.full, {
    kind: 'builtin', path: null, attemptedPath: null, fallbackReason: 'invalid_path',
  })
  assert.match(wrongType.snapshot.prompt, /^# 软件开发任务：服务测试/)

  const advanced = await missing.service.advanceStage(missing.session.id, 'one', missing.snapshot.revision)
  assert.equal(advanced.ok, true)
  assert.equal(advanced.snapshot.state.activeStageId, 'two')
  assert.equal(advanced.snapshot.promptTemplates.full.fallbackReason, 'missing')
})

test('invalid project templates fall back to built-ins with readable diagnostics without blocking workflow operations', async () => {
  const oversized = await fixture()
  await mkdir(path.join(oversized.root, '.dsh'), { recursive: true })
  await writeFile(path.join(oversized.root, '.dsh', 'workflow-prompt.md'), 'x'.repeat(64 * 1024 + 1), 'utf8')
  const oversizedSnapshot = await new WorkflowTrackerService(oversized.ctx).getState(oversized.session.id)
  assert.equal(oversizedSnapshot.status, 'ready')
  assert.deepEqual(oversizedSnapshot.promptTemplates.full, {
    kind: 'builtin', path: null, attemptedPath: '.dsh/workflow-prompt.md', fallbackReason: 'too_large',
  })
  assert.match(oversizedSnapshot.prompt, /^# 软件开发任务：服务测试 — 第一阶段/)

  const empty = await fixture()
  await mkdir(path.join(empty.root, '.dsh'), { recursive: true })
  await writeFile(path.join(empty.root, '.dsh', 'workflow-prompt.md'), ' \n\t ', 'utf8')
  const emptySnapshot = await new WorkflowTrackerService(empty.ctx).getState(empty.session.id)
  assert.equal(emptySnapshot.status, 'ready')
  assert.equal(emptySnapshot.promptTemplates.full.fallbackReason, 'empty')
  assert.equal(emptySnapshot.promptTemplates.full.kind, 'builtin')

  const notFile = await fixture()
  await mkdir(path.join(notFile.root, '.dsh', 'workflow-short-prompt.md'), { recursive: true })
  const notFileSnapshot = await new WorkflowTrackerService(notFile.ctx).getState(notFile.session.id)
  assert.equal(notFileSnapshot.status, 'ready')
  assert.deepEqual(notFileSnapshot.promptTemplates.short, {
    kind: 'builtin', path: null, attemptedPath: '.dsh/workflow-short-prompt.md', fallbackReason: 'not_file',
  })
  assert.match(notFileSnapshot.shortPrompt, /^# 服务测试 · 第一阶段/)

  const unreadable = await fixture()
  await mkdir(path.join(unreadable.root, '.dsh'), { recursive: true })
  await writeFile(path.join(unreadable.root, '.dsh', 'workflow-prompt.md'), 'SHOULD NOT BE USED', 'utf8')
  const unreadableService = new WorkflowTrackerService(unreadable.ctx)
  unreadableService.readPromptTemplateContent = async () => {
    throw Object.assign(new Error('EACCES: permission denied'), { code: 'EACCES' })
  }
  const unreadableSnapshot = await unreadableService.getState(unreadable.session.id)
  assert.equal(unreadableSnapshot.status, 'ready')
  assert.deepEqual(unreadableSnapshot.promptTemplates.full, {
    kind: 'builtin', path: null, attemptedPath: '.dsh/workflow-prompt.md', fallbackReason: 'read_failed',
  })
  assert.match(unreadableSnapshot.prompt, /^# 软件开发任务：服务测试 — 第一阶段/)
})

test('all snapshot paths expose consistent promptTemplates metadata', async () => {
  const missing = await fixture(null)
  const missingSnapshot = await new WorkflowTrackerService(missing.ctx).getState(missing.session.id)
  assert.equal(missingSnapshot.status, 'missing')
  assert.deepEqual(Object.keys(missingSnapshot.promptTemplates).sort(), ['full', 'short'])
  assert.equal(missingSnapshot.promptTemplates.full.kind, 'builtin')
  assert.equal(missingSnapshot.promptTemplates.short.kind, 'builtin')

  const broken = await fixture('---\nworkflow: broken\nversion: 1\nproject: 坏\nnotes: []\nstages: [\n---\n')
  const brokenSnapshot = await new WorkflowTrackerService(broken.ctx).getState(broken.session.id)
  assert.equal(brokenSnapshot.status, 'error')
  assert.deepEqual(Object.keys(brokenSnapshot.promptTemplates).sort(), ['full', 'short'])
  assert.equal(brokenSnapshot.promptTemplates.full.kind, 'builtin')

  const fallbackSource = `---
workflow: recovered
version: 1
project: 恢复项目
notes: []
stages: [broken
---

<!-- workflow-stage {"id":"a","title":"恢复阶段","status":"active","project":"恢复项目","notes":[]} -->
## a
### 目标
恢复目标
### 边界
恢复边界
### 产出
恢复产出
### 验收标准
恢复验收
`
  const fallbackFixture = await fixture(fallbackSource)
  await mkdir(path.join(fallbackFixture.root, '.dsh'), { recursive: true })
  await writeFile(path.join(fallbackFixture.root, '.dsh', 'workflow-prompt.md'), 'FALLBACK {{stageTitle}}', 'utf8')
  const fallbackSnapshot = await new WorkflowTrackerService(fallbackFixture.ctx).getState(fallbackFixture.session.id)
  assert.equal(fallbackSnapshot.status, 'fallback')
  assert.equal(fallbackSnapshot.prompt, 'FALLBACK 恢复阶段')
  assert.deepEqual(fallbackSnapshot.promptTemplates.full, {
    kind: 'project', path: '.dsh/workflow-prompt.md', attemptedPath: '.dsh/workflow-prompt.md', fallbackReason: null,
  })
  assert.equal(fallbackSnapshot.promptTemplates.short.kind, 'builtin')

  const catchSnapshot = await new WorkflowTrackerService(missing.ctx).getState('session/missing')
  assert.equal(catchSnapshot.status, 'error')
  assert.deepEqual(catchSnapshot.promptTemplates, {
    full: { kind: 'builtin', path: null, attemptedPath: null, fallbackReason: null },
    short: { kind: 'builtin', path: null, attemptedPath: null, fallbackReason: null },
  })
})

test('the Typert Remote descriptor exposes state, source, history and stage mutation methods', () => {
  const descriptor = WorkflowTrackerService.prototype['@deepseek-ai/dsh-typert-protocol/remote-methods']
  assert.deepEqual(descriptor.methods.map(method => method.method), [
    'getState', 'getFlowState', 'getSource', 'saveSource', 'rollbackHistory',
    'advanceStage', 'rollbackStage', 'setStageChecklist',
  ])
})
