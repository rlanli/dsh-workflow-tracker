import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'
import { advanceWorkflowText, parseWorkflow } from '../lib/workflow.js'

function loadClientPlugin() {
  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  let registration
  const sandbox = {
    window: { __ModuleLoader__: { load(spec) { registration = spec } } },
  }
  vm.runInNewContext(source, sandbox, { filename: 'client.js' })
  const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(registration.id, manifest.name)
  const ReactStub = {
    createElement(type, props, ...children) {
      return {
        type,
        props: props ?? {},
        children: children.flat(Infinity).filter(child => child !== null && child !== undefined && child !== false),
      }
    },
    useCallback(fn) { return fn },
    useEffect() {},
    useRef() { return { current: 0 } },
    useState(value) { return [value, () => {}] },
  }
  return registration.factory(name => {
    assert.equal(name, 'react')
    return ReactStub
  })
}

const zh = {
  'notice.completed': '已完成：',
  'notice.next': ' → 当前阶段：',
  'notice.allDone': ' · 全部阶段已完成',
  'notice.noNext': ' · 没有后续待开始阶段；仍有未开始阶段，请手动设置下一个 active 阶段',
  'notice.branchDone': ' · 本分支已完成，等待其它并行分支',
  'list.sep': '、',
}

const en = {
  'notice.completed': 'Completed: ',
  'notice.next': ' → Current stage: ',
  'notice.allDone': ' · Every stage is complete',
  'notice.noNext': ' · No later pending stage exists. Pending stages remain, so set the next active stage manually.',
  'notice.branchDone': ' · This branch is complete; waiting for the other parallel branches',
  'list.sep': ', ',
}

const plugin = loadClientPlugin()
const {
  advanceActionKey, transitionNotice, rollbackNotice, isCompleteState, resolveActiveStages, promptForStage,
  components, STARTER_TEMPLATE, messages,
} = plugin._internals

function expandTree(node) {
  if (Array.isArray(node)) return node.map(expandTree)
  if (node === null || node === undefined || typeof node === 'string' || typeof node === 'number') return node
  if (typeof node.type === 'function') return expandTree(node.type(node.props))
  return { ...node, children: (node.children ?? []).map(expandTree) }
}

function collectElements(node, predicate, result = []) {
  if (Array.isArray(node)) {
    for (const child of node) collectElements(child, predicate, result)
    return result
  }
  if (node === null || node === undefined || typeof node !== 'object') return result
  if (predicate(node)) result.push(node)
  for (const child of node.children ?? []) collectElements(child, predicate, result)
  return result
}

function textContent(node) {
  if (Array.isArray(node)) return node.map(textContent).join('')
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (node === null || node === undefined || typeof node !== 'object') return ''
  return (node.children ?? []).map(textContent).join('')
}
const state = (statuses, activeIndex) => ({
  stages: statuses.map((status, index) => ({ id: `s${index}`, title: `阶段${index}`, status, index })),
  counts: {
    total: statuses.length,
    done: statuses.filter(status => status === 'done').length,
    active: statuses.filter(status => status === 'active').length,
    pending: statuses.filter(status => status === 'pending').length,
  },
  activeIndex,
})

test('normal transition feedback names the completed and next active stages', () => {
  const after = state(['done', 'active', 'pending'], 1)
  after.stages[1].title = '插件实现'
  assert.equal(isCompleteState(after), false)
  assert.equal(
    transitionNotice({ state: after }, { completed: { id: 's0', title: '整体方案' }, current: { id: 's1', title: '插件实现' } }, key => zh[key]),
    '已完成：整体方案 → 当前阶段：插件实现',
  )
  assert.equal(
    transitionNotice({ state: after }, { completed: { id: 's0', title: '整体方案' }, current: { id: 's1', title: '插件实现' } }, key => en[key]),
    'Completed: 整体方案 → Current stage: 插件实现',
  )
})

test('a truly completed workflow reports all done in both locales', () => {
  const after = state(['done', 'done', 'done'], -1)
  assert.equal(isCompleteState(after), true)
  const transition = { completed: { id: 's2', title: '实测验收' }, current: null }
  assert.equal(transitionNotice({ state: after }, transition, key => zh[key]), '已完成：实测验收 · 全部阶段已完成')
  assert.equal(transitionNotice({ state: after }, transition, key => en[key]), 'Completed: 实测验收 · Every stage is complete')
})

test('the [pending, active] -> [pending, done] edge never claims that every stage is complete', () => {
  const before = state(['pending', 'active'], 1)
  const after = state(['pending', 'done'], -1)
  assert.equal(advanceActionKey(before, before.stages[1]), 'action.advanceNoNext')
  assert.equal(isCompleteState(after), false)
  const transition = { completed: { id: 's1', title: '第二阶段' }, current: null }
  for (const dictionary of [zh, en]) {
    const text = transitionNotice({ state: after }, transition, key => dictionary[key])
    assert.match(text, /^已完成：第二阶段|^Completed: 第二阶段/)
    assert.equal(text.includes(dictionary['notice.allDone']), false)
    assert.equal(text.includes(dictionary['notice.next']), false)
    assert.equal(text.endsWith(dictionary['notice.noNext']), true)
  }
})

test('button intent follows whether later pending stages exist', () => {
  const normal = state(['active', 'pending', 'pending'], 0)
  assert.equal(advanceActionKey(normal, normal.stages[0]), 'action.advance')
  const last = state(['done', 'done', 'active'], 2)
  assert.equal(advanceActionKey(last, last.stages[2]), 'action.advanceLast')
  const unusual = state(['pending', 'active', 'done'], 1)
  assert.equal(advanceActionKey(unusual, unusual.stages[1]), 'action.advanceNoNext')
})

test('the missing-file starter template copied by the panel is itself a valid three-stage workflow', () => {
  const parsed = parseWorkflow(STARTER_TEMPLATE)
  assert.equal(parsed.project, '新项目')
  assert.deepEqual(parsed.stages.map(stage => stage.id), ['plan', 'build', 'verify'])
  assert.deepEqual(parsed.stages.map(stage => stage.status), ['active', 'pending', 'pending'])
  assert.equal(parsed.warnings.length, 0)
  assert.equal(parsed.notes.length, 2)
  assert.equal(messages.zh['state.templateCopyFailed'], '复制模板失败，请重试；也可以检查浏览器剪贴板权限。')
  assert.equal(messages.en['state.templateCopyFailed'], 'Could not copy the template. Try again, or check the browser clipboard permission.')
  assert.notEqual(messages.zh['state.templateCopyFailed'], messages.zh['action.copyFailed'])
  assert.notEqual(messages.en['state.templateCopyFailed'], messages.en['action.copyFailed'])
  for (const stage of parsed.stages) {
    for (const field of ['goal', 'boundary', 'outputs', 'acceptance']) assert.notEqual(stage[field], '')
  }
})

const UI_V2 = `---
workflow: ui
version: 2
project: UI
notes: []
stages:
  - id: A
    title: A
    status: done
  - type: parallel
    id: g
    title: 并行组
    branches:
      - id: b1
        title: 分支一
        stages:
          - id: B1
            title: B1
            status: active
          - id: C1
            title: C1
            status: pending
      - id: b2
        title: 分支二
        stages:
          - id: B2
            title: B2
            status: active
          - id: C2
            title: C2
            status: pending
  - id: F
    title: F
    status: pending
---
`
const UI_V2_START = UI_V2
  .replace('  - id: A\n    title: A\n    status: done', '  - id: A\n    title: A\n    status: active')
  .replace('          - id: B1\n            title: B1\n            status: active', '          - id: B1\n            title: B1\n            status: pending')
  .replace('          - id: B2\n            title: B2\n            status: active', '          - id: B2\n            title: B2\n            status: pending')

test('parallel branch button intent follows branch tails and group completion', () => {
  const start = parseWorkflow(UI_V2_START)
  assert.equal(advanceActionKey(start, start.stages[0]), 'action.advance')
  const atGroup = parseWorkflow(UI_V2)
  assert.equal(advanceActionKey(atGroup, atGroup.stages.find(stage => stage.id === 'B1')), 'action.advance')
  assert.equal(advanceActionKey(atGroup, atGroup.stages.find(stage => stage.id === 'B2')), 'action.advance')
  const afterB1 = advanceWorkflowText(UI_V2, { expectedStageId: 'B1' })
  assert.equal(advanceActionKey(afterB1.state, afterB1.state.stages.find(stage => stage.id === 'C1')), 'action.advanceNoNext')
  const afterB2 = advanceWorkflowText(UI_V2, { expectedStageId: 'B2' })
  assert.equal(advanceActionKey(afterB2.state, afterB2.state.stages.find(stage => stage.id === 'C2')), 'action.advanceNoNext')
  const branchDone = advanceWorkflowText(afterB1.source, { expectedStageId: 'C1' })
  const lastBranch = advanceWorkflowText(branchDone.source, { expectedStageId: 'B2' })
  assert.equal(advanceActionKey(lastBranch.state, lastBranch.state.stages.find(stage => stage.id === 'C2')), 'action.advance')
  const f = advanceWorkflowText(lastBranch.source, { expectedStageId: 'C2' })
  assert.deepEqual(f.state.activeStageIds, ['F'])
  assert.equal(advanceActionKey(f.state, f.state.stages.find(stage => stage.id === 'F')), 'action.advanceLast')

  const noF = UI_V2.replace('  - id: F\n    title: F\n    status: pending\n', '')
  const noFAfterB1 = advanceWorkflowText(noF, { expectedStageId: 'B1' })
  const noFAfterB2 = advanceWorkflowText(noFAfterB1.source, { expectedStageId: 'B2' })
  const noFBranchDone = advanceWorkflowText(noFAfterB2.source, { expectedStageId: 'C1' })
  assert.equal(
    advanceActionKey(noFBranchDone.state, noFBranchDone.state.stages.find(stage => stage.id === 'C2')),
    'action.advanceLast',
  )
})

test('parallel transition feedback names every unlocked stage and waiting branches', () => {
  const afterA = advanceWorkflowText(UI_V2_START, { expectedStageId: 'A' })
  assert.deepEqual(afterA.transition.activated.map(stage => stage.id), ['B1', 'B2'])
  assert.equal(
    transitionNotice({ state: afterA.state }, afterA.transition, key => zh[key]),
    '已完成：A → 当前阶段：B1、B2',
  )
  assert.equal(
    transitionNotice({ state: afterA.state }, afterA.transition, key => en[key]),
    'Completed: A → Current stage: B1, B2',
  )
  const afterB1 = advanceWorkflowText(UI_V2, { expectedStageId: 'B1' })
  const branchDone = advanceWorkflowText(afterB1.source, { expectedStageId: 'C1' })
  assert.equal(branchDone.transition.branchCompleted, true)
  assert.equal(branchDone.transition.groupCompleted, false)
  assert.equal(
    transitionNotice({ state: branchDone.state }, branchDone.transition, key => zh[key]),
    '已完成：C1 · 本分支已完成，等待其它并行分支',
  )
  assert.equal(
    transitionNotice({ state: branchDone.state }, branchDone.transition, key => en[key]),
    'Completed: C1 · This branch is complete; waiting for the other parallel branches',
  )
  const afterB2 = advanceWorkflowText(branchDone.source, { expectedStageId: 'B2' })
  const finish = advanceWorkflowText(afterB2.source, { expectedStageId: 'C2' })
  assert.deepEqual(finish.state.activeStageIds, ['F'])
  assert.equal(
    transitionNotice({ state: finish.state }, finish.transition, key => zh[key]),
    '已完成：C2 → 当前阶段：F',
  )
  const final = advanceWorkflowText(finish.source, { expectedStageId: 'F' })
  assert.equal(
    transitionNotice({ state: final.state }, final.transition, key => zh[key]),
    '已完成：F · 全部阶段已完成',
  )
})

test('selected parallel branch uses its own prompt and active-stage resolution keeps file order', () => {
  const afterA = advanceWorkflowText(UI_V2_START, { expectedStageId: 'A' })
  const state = afterA.state
  assert.deepEqual(resolveActiveStages(state).map(stage => stage.id), ['B1', 'B2'])
  const snapshot = { prompts: { B1: 'prompt-B1', B2: 'prompt-B2' }, prompt: 'prompt-B1' }
  assert.equal(promptForStage(snapshot, state, 'B1'), 'prompt-B1')
  assert.equal(promptForStage(snapshot, state, 'B2'), 'prompt-B2')
  assert.equal(promptForStage(snapshot, state, 'C1'), '')
  assert.equal(promptForStage({ prompts: { B1: 'prompt-B1' }, prompt: 'prompt-B1' }, state, 'B2'), '')
  assert.equal(promptForStage({ prompt: 'legacy' }, { activeStageId: 'B1' }, 'B1'), 'legacy')
  assert.equal(messages.zh['summary.parallelBranch'], '并行分支')
  assert.equal(messages.en['summary.parallelBranch'], 'Parallel branch')
  assert.notEqual(messages.zh['steps.parallelHint'], messages.en['steps.parallelHint'])
})

test('parallel group, branch switch and current-stage card render the expected accessible tree', () => {
  const t = key => messages.zh[key] ?? key
  const atGroup = parseWorkflow(UI_V2)
  const stepper = expandTree(components.BlockStepper({ t, state: atGroup }))
  const groups = collectElements(stepper, node => node.props?.['data-wf-group'] !== undefined)
  assert.equal(groups.length, 1)
  assert.equal(groups[0].props['data-wf-group'], 'g')
  assert.equal(groups[0].props['data-wf-group-status'], 'active')
  const branches = collectElements(stepper, node => node.props?.['data-wf-branch'] !== undefined)
  assert.deepEqual(branches.map(node => node.props['data-wf-branch']), ['b1', 'b2'])
  assert.deepEqual(branches.map(node => node.props['data-wf-branch-status']), ['active', 'active'])
  const stages = collectElements(stepper, node => node.props?.['data-wf-stage'] !== undefined)
  assert.deepEqual(stages.map(node => node.props['data-wf-stage-status']), [
    'done', 'active', 'pending', 'active', 'pending', 'pending',
  ])
  assert.match(textContent(stepper), /并行组/)
  assert.match(textContent(stepper), /分支一/)
  assert.match(textContent(stepper), /分支二/)

  const afterA = advanceWorkflowText(UI_V2_START, { expectedStageId: 'A' })
  const activeStages = resolveActiveStages(afterA.state)
  const selected = []
  const switcher = expandTree(components.BranchSwitcher({
    t, activeStages, selectedId: 'B2', onSelect: id => selected.push(id),
  }))
  const tabs = collectElements(switcher, node => node.props?.['data-wf-branch-tab'] !== undefined)
  assert.deepEqual(tabs.map(node => node.props['data-wf-branch-tab']), ['B1', 'B2'])
  assert.equal(tabs[0].props['aria-pressed'], 'false')
  assert.equal(tabs[1].props['aria-pressed'], 'true')
  tabs[0].props.onClick()
  assert.deepEqual(selected, ['B1'])

  const b2 = afterA.state.stages.find(stage => stage.id === 'B2')
  const card = expandTree(components.CurrentStage({
    t,
    snapshot: { status: 'ready', state: afterA.state, prompts: { B2: 'prompt-B2' } },
    active: b2,
    prompt: 'prompt-B2',
    copied: false,
    advancing: false,
    refreshing: false,
    onCopy() {},
    onAdvance() {},
  }))
  const [current] = collectElements(card, node => node.props?.['data-wf-current-stage'] !== undefined)
  assert.equal(current.props['data-wf-current-stage'], 'B2')
  const [prompt] = collectElements(card, node => node.props?.['data-wf-prompt'] !== undefined)
  assert.equal(textContent(prompt), 'prompt-B2')
  assert.match(textContent(card), /并行分支 · 分支二 · 1 \/ 2/)
  assert.match(textContent(card), /标记完成并进入下一阶段/)
})

test('rollback feedback names the target, current stage and dependent steps', () => {
  const tZh = key => messages.zh[key] ?? key
  const tEn = key => messages.en[key] ?? key
  const active = {
    stage: { id: 'b1', title: 'B1' },
    status: 'active',
    dependents: [{ id: 'c1', title: 'C1' }, { id: 'f', title: 'F' }],
    current: { id: 'b1', title: 'B1' },
  }
  assert.equal(rollbackNotice(active, tZh), '已回撤：B1 → 当前阶段：B1 · 依赖步骤已回退：C1、F')
  assert.equal(rollbackNotice(active, tEn), 'Rolled back: B1 → Current stage: B1 · Dependent steps reset: C1, F')
  const pending = {
    stage: { id: 'c', title: 'C' },
    status: 'pending',
    dependents: [],
    current: { id: 'b', title: 'B' },
  }
  assert.equal(rollbackNotice(pending, tZh), '已回撤：C · 目标阶段保持未开始（前置阶段未完成） → 当前阶段：B')
  assert.equal(rollbackNotice(pending, tEn), 'Rolled back: C · the target stays pending because an earlier stage is still in progress → Current stage: B')
  assert.equal(rollbackNotice(null, tZh), '已回撤：')
})

test('completed stages render a rollback button and invoke rollback with their stage id', () => {
  const t = key => messages.zh[key] ?? key
  const v1 = parseWorkflow(STARTER_TEMPLATE
    .replace('    status: active', '    status: done')
    .replace('title: 实现与示例\n    status: pending', 'title: 实现与示例\n    status: active'))
  const rolled = []
  const v1Tree = expandTree(components.Stepper({
    t, state: v1, onRollback: id => rolled.push(id), canRollback: true,
  }))
  const v1Buttons = collectElements(v1Tree, node => node.props?.['data-wf-rollback'] !== undefined)
  assert.deepEqual(v1Buttons.map(node => node.props['data-wf-rollback']), ['plan'])
  assert.equal(v1Buttons[0].props.disabled, false)
  assert.equal(v1Buttons[0].props.title, '回撤此阶段并回退依赖步骤')
  v1Buttons[0].props.onClick()
  assert.deepEqual(rolled, ['plan'])

  const disabledTree = expandTree(components.Stepper({
    t, state: v1, onRollback: id => rolled.push(id), canRollback: false,
  }))
  const [disabledButton] = collectElements(disabledTree, node => node.props?.['data-wf-rollback'] !== undefined)
  assert.equal(disabledButton.props.disabled, true)

  const afterB1 = advanceWorkflowText(UI_V2, { expectedStageId: 'B1' })
  const v2Rolled = []
  const v2Tree = expandTree(components.BlockStepper({
    t, state: afterB1.state, onRollback: id => v2Rolled.push(id), canRollback: true,
  }))
  const v2Buttons = collectElements(v2Tree, node => node.props?.['data-wf-rollback'] !== undefined)
  assert.deepEqual(v2Buttons.map(node => node.props['data-wf-rollback']), ['A', 'B1'])
  v2Buttons[1].props.onClick()
  assert.deepEqual(v2Rolled, ['B1'])

  const active = afterB1.state.stages.find(stage => stage.id === 'C1')
  const card = expandTree(components.CurrentStage({
    t,
    snapshot: { status: 'ready', state: afterB1.state, prompts: { C1: 'prompt-C1' } },
    active,
    prompt: 'prompt-C1',
    copied: false,
    advancing: false,
    rollingBack: true,
    refreshing: false,
    onCopy() {},
    onAdvance() {},
  }))
  const [advanceButton] = collectElements(card, node => node.props?.['data-wf-advance'] !== undefined)
  assert.equal(advanceButton.props.disabled, true)
  assert.match(
    readFileSync(new URL('../client.js', import.meta.url), 'utf8'),
    /callRpc\('rollbackStage', \{ sessionId, stageId, revision: snapshot\.revision \}\)/,
  )
})

test('dynamic panel content keeps stable keys so notice changes cannot remount the step list', () => {
  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  for (const key of ['notice-message', 'notice-fallback', 'meter', 'steps', 'branches', 'current', 'notes', 'footer']) {
    assert.match(source, new RegExp(`key: '${key}'`), `missing stable key: ${key}`)
  }
})
