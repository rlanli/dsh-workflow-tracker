import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'
import { advanceWorkflowText, parseWorkflow } from '../lib/workflow.js'

function loadClientPluginWith(ReactStub) {
  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  let registration
  const sandbox = {
    window: { __ModuleLoader__: { load(spec) { registration = spec } } },
  }
  vm.runInNewContext(source, sandbox, { filename: 'client.js' })
  const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(registration.id, manifest.name)
  return registration.factory(name => {
    assert.equal(name, 'react')
    return ReactStub
  })
}

function loadClientPlugin() {
  return loadClientPluginWith({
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
  })
}

function createHooksRuntime() {
  let hooks = []
  let cursor = 0
  let pendingEffects = []
  let rootComponent = null
  let rootProps = null
  let rootTree = null
  let busy = false
  let needsRender = false

  const scheduleRender = () => {
    if (busy) {
      needsRender = true
      return
    }
    renderNow()
  }

  const renderNow = () => {
    if (rootComponent === null) return
    busy = true
    do {
      needsRender = false
      cursor = 0
      pendingEffects = []
      rootTree = rootComponent(rootProps)
      const effects = pendingEffects
      pendingEffects = []
      for (const effect of effects) effect()
    } while (needsRender)
    busy = false
  }

  const React = {
    createElement(type, props, ...children) {
      return {
        type,
        props: props ?? {},
        children: children.flat(Infinity).filter(child => child !== null && child !== undefined && child !== false),
      }
    },
    useState(initial) {
      const index = cursor++
      if (hooks[index] === undefined) {
        hooks[index] = { value: typeof initial === 'function' ? initial() : initial }
      }
      const hook = hooks[index]
      return [hook.value, next => {
        const value = typeof next === 'function' ? next(hook.value) : next
        if (Object.is(value, hook.value)) return
        hook.value = value
        scheduleRender()
      }]
    },
    useEffect(effect, deps) {
      const index = cursor++
      const previous = hooks[index]
      const changed = previous === undefined
        || deps === undefined
        || deps.length !== previous.deps.length
        || deps.some((value, depIndex) => !Object.is(value, previous.deps[depIndex]))
      if (!changed) return
      hooks[index] = { deps: deps === undefined ? null : deps }
      pendingEffects.push(effect)
    },
    useRef(initial) {
      const index = cursor++
      if (hooks[index] === undefined) hooks[index] = { current: initial }
      return hooks[index]
    },
    useCallback(callback, deps) {
      const index = cursor++
      const previous = hooks[index]
      if (previous !== undefined && deps !== undefined
        && deps.length === previous.deps.length
        && deps.every((value, depIndex) => Object.is(value, previous.deps[depIndex]))) {
        return previous.callback
      }
      hooks[index] = { callback, deps }
      return callback
    },
  }

  return {
    React,
    mount(component, props) {
      rootComponent = component
      rootProps = props
      hooks = []
      cursor = 0
      busy = false
      needsRender = false
      renderNow()
      return {
        getTree: () => rootTree,
        setProps(next) {
          rootProps = next
          renderNow()
        },
      }
    },
  }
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
  shortPromptForStage, checklistOf, checklistCounts, toggleChecklistItem, moveChecklistItem,
  normalizeChecklistDraft, toChecklistDraft, checklistSignature, pruneEditingChecklists,
  workflowSnapshotChanged, isInteractiveEventTarget,
  components, STARTER_TEMPLATE, PARALLEL_TEMPLATE, messages,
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
const plain = value => JSON.parse(JSON.stringify(value))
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
  assert.deepEqual(parsed.stages[0].checklist, [
    { text: '梳理模块、边界与依赖方向', checked: false },
    { text: '整理待定项并提交用户评审', checked: false },
    { text: '起草架构图、接口职责清单与实施顺序', checked: false },
    { text: '根据审核结论修订并冻结方案', checked: false },
  ])
  assert.equal(messages.zh['state.templateCopyFailed'], '复制模板失败，请重试；也可以检查浏览器剪贴板权限。')
  assert.equal(messages.en['state.templateCopyFailed'], 'Could not copy the template. Try again, or check the browser clipboard permission.')
  assert.notEqual(messages.zh['state.templateCopyFailed'], messages.zh['action.copyFailed'])
  assert.notEqual(messages.en['state.templateCopyFailed'], messages.en['action.copyFailed'])
  for (const stage of parsed.stages) {
    for (const field of ['goal', 'boundary', 'outputs', 'acceptance']) assert.notEqual(stage[field], '')
    assert.ok(stage.checklist.length >= 4)
  }
})

test('the parallel-task example is a valid detailed version 2 workflow with branch checklists', () => {
  const parsed = parseWorkflow(PARALLEL_TEMPLATE)
  assert.equal(parsed.version, 2)
  assert.equal(parsed.project, '并行任务示例')
  assert.equal(parsed.warnings.length, 0)
  assert.deepEqual(parsed.stages.map(stage => stage.id), [
    'foundation',
    'backend-api',
    'backend-core',
    'frontend-flow',
    'frontend-integration',
    'docs-guide',
    'docs-example',
    'integration',
    'acceptance',
  ])
  assert.deepEqual(parsed.stages.map(stage => stage.status), [
    'active', 'pending', 'pending', 'pending', 'pending', 'pending', 'pending', 'pending', 'pending',
  ])
  const group = parsed.blocks.find(block => block.type === 'parallel')
  assert.equal(group.id, 'delivery')
  assert.deepEqual(group.branches.map(branch => branch.id), ['backend', 'frontend', 'docs'])
  assert.deepEqual(group.branches.map(branch => branch.stageIds.length), [2, 2, 2])
  for (const stage of parsed.stages) {
    for (const field of ['goal', 'boundary', 'outputs', 'acceptance']) assert.notEqual(stage[field], '')
    assert.ok(stage.checklist.length >= 3)
  }
  assert.notEqual(messages.zh['state.copyParallelTemplate'], messages.en['state.copyParallelTemplate'])
  assert.match(messages.zh['state.parallelTemplateCopied'], /并行任务示例已复制/)
  assert.match(messages.en['state.parallelTemplateCopied'], /Parallel-task example copied/)
})

test('the missing-file state offers separate three-stage and parallel copy actions', () => {
  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  assert.match(source, /copyText\(STARTER_TEMPLATE\)/)
  assert.match(source, /copyText\(PARALLEL_TEMPLATE\)/)
  assert.match(source, /onClick: onCopyParallelTemplate, 'data-wf-copy-parallel-template': ''/)
  assert.match(source, /onClick: onCopyTemplate, 'data-wf-copy-template': ''/)
  assert.match(messages.zh['state.copyTemplate'], /三阶段模板/)
  assert.match(messages.zh['state.copyParallelTemplate'], /并行任务示例/)
  assert.match(messages.en['state.copyTemplate'], /three-stage template/)
  assert.match(messages.en['state.copyParallelTemplate'], /parallel-task example/)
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

test('short prompts use branch-specific snapshots and checklist helpers stay independent', () => {
  const afterA = advanceWorkflowText(UI_V2_START, { expectedStageId: 'A' })
  const snapshot = {
    prompts: { B1: 'prompt-B1', B2: 'prompt-B2' },
    prompt: 'prompt-B1',
    shortPrompts: { B1: 'short-B1', B2: 'short-B2' },
    shortPrompt: 'short-B1',
  }
  assert.equal(promptForStage(snapshot, afterA.state, 'B1'), 'prompt-B1')
  assert.equal(shortPromptForStage(snapshot, afterA.state, 'B1'), 'short-B1')
  assert.equal(shortPromptForStage(snapshot, afterA.state, 'B2'), 'short-B2')
  assert.equal(shortPromptForStage(snapshot, afterA.state, 'C1'), '')
  assert.equal(shortPromptForStage({ shortPrompt: 'legacy' }, { activeStageId: 'B1' }, 'B1'), 'legacy')

  const items = [{ text: '第一步', checked: false }, { text: '第二步', checked: true }]
  assert.deepEqual(plain(toggleChecklistItem(items, 0, true)), [
    { text: '第一步', checked: true },
    { text: '第二步', checked: true },
  ])
  assert.deepEqual(items[0], { text: '第一步', checked: false })
  assert.deepEqual(plain(moveChecklistItem(items, 0, 1)), [
    { text: '第二步', checked: true },
    { text: '第一步', checked: false },
  ])
  assert.deepEqual(plain(normalizeChecklistDraft([
    { text: '  ', checked: true },
    { text: ' 新步骤 ', checked: true },
    { text: '待办', checked: false },
  ])), [{ text: '新步骤', checked: true }, { text: '待办', checked: false }])
  assert.deepEqual(plain(checklistOf({ checklist: [{ text: 'x', checked: 1 }, null] })), [{ text: 'x', checked: false }])
  assert.deepEqual(plain(checklistCounts(items)), { total: 2, done: 1 })
})

test('expanded stages render checklist checkboxes, progress and edit entry; read-only mode disables editing', () => {
  const t = key => messages.zh[key] ?? key
  const parsed = parseWorkflow(STARTER_TEMPLATE)
  const toggledStages = []
  const toggledItems = []
  const tree = expandTree(components.Stepper({
    t,
    state: parsed,
    expandedStages: { plan: true },
    onToggleStage: id => toggledStages.push(id),
    revision: 'rev-1',
    onChecklistToggle: (...args) => toggledItems.push(args),
    onChecklistSave: async () => true,
    onChecklistEdit: () => {},
  }))
  const toggles = collectElements(tree, node => node.props?.['data-wf-checklist-toggle'] !== undefined)
  assert.deepEqual(toggles.map(node => node.props['data-wf-checklist-toggle']), ['plan', 'build', 'verify'])
  assert.equal(toggles[0].props['aria-expanded'], 'true')
  assert.equal(toggles[1].props['aria-expanded'], 'false')
  toggles[1].props.onClick()
  assert.deepEqual(toggledStages, ['build'])
  const panels = collectElements(tree, node => node.props?.['data-wf-checklist-panel'] !== undefined)
  assert.deepEqual(panels.map(node => node.props['data-wf-checklist-panel']), ['plan'])
  const checks = collectElements(tree, node => node.props?.['data-wf-checklist-check'] !== undefined)
  assert.equal(checks.length, parsed.stages[0].checklist.length)
  assert.equal(checks[0].props.checked, false)
  assert.equal(checks[0].props['aria-label'], '小步骤 1: 梳理模块、边界与依赖方向')
  checks[0].props.onChange()
  assert.deepEqual(toggledItems, [['plan', 0, true]])
  const editButtons = collectElements(tree, node => node.props?.['data-wf-checklist-edit'] !== undefined)
  assert.equal(editButtons[0].props['data-wf-checklist-edit'], 'plan')
  assert.match(textContent(tree), /梳理模块、边界与依赖方向/)
  assert.match(textContent(tree), new RegExp(`0 / ${parsed.stages[0].checklist.length}`))
  assert.match(textContent(tree), /小步骤只记录当前大步骤内的进展/)

  const readOnlyTree = expandTree(components.Stepper({
    t, state: parsed, expandedStages: { plan: true }, revision: 'rev-1', readOnly: true,
  }))
  const readOnlyChecks = collectElements(readOnlyTree, node => node.props?.['data-wf-checklist-check'] !== undefined)
  assert.ok(readOnlyChecks.length === parsed.stages[0].checklist.length
    && readOnlyChecks.every(node => node.props.disabled === true))
  assert.equal(collectElements(readOnlyTree, node => node.props?.['data-wf-checklist-edit'] !== undefined).length, 0)
  assert.match(textContent(readOnlyTree), /只读模式下不能修改小步骤/)
})

test('checklist edit rows expose add, edit, reorder, remove, save and cancel callbacks', () => {
  const t = key => messages.zh[key] ?? key
  const events = []
  const draft = [
    { text: '第一步', checked: false, uid: 'row-a' },
    { text: '第二步', checked: true, uid: 'row-b' },
  ]
  const tree = expandTree(components.ChecklistRows({
    t,
    stage: { id: 's1' },
    items: draft,
    editing: true,
    draft,
    onDraftChange: (index, patch) => events.push(['draft', index, patch]),
    onAdd: () => events.push(['add']),
    onRemove: index => events.push(['remove', index]),
    onMove: (index, delta) => events.push(['move', index, delta]),
    onSave: () => events.push(['save']),
    onCancel: () => events.push(['cancel']),
    onToggle: () => events.push(['toggle']),
  }))
  const inputs = collectElements(tree, node => node.props?.['data-wf-checklist-input'] !== undefined)
  assert.deepEqual(inputs.map(node => node.props.value), ['第一步', '第二步'])
  const editRows = collectElements(tree, node => node.props?.['data-wf-checklist-edit-row'] !== undefined)
  assert.deepEqual(editRows.map(node => node.props.key), ['row-a', 'row-b'])
  assert.equal(inputs[0].props.autoFocus, true)
  assert.equal(inputs[0].props['aria-label'], '小步骤 1: 第一步')
  inputs[0].props.onChange({ target: { value: '第一步改' } })
  assert.deepEqual(plain(events.at(-1)), ['draft', 0, { text: '第一步改' }])
  const checks = collectElements(tree, node => node.props?.['data-wf-checklist-edit-check'] !== undefined)
  assert.equal(checks[0].props['aria-label'], '小步骤 1: 第一步')
  checks[0].props.onChange()
  assert.deepEqual(plain(events.at(-1)), ['draft', 0, { checked: true }])
  const add = collectElements(tree, node => node.props?.['data-wf-checklist-add'] !== undefined)[0]
  add.props.onClick()
  assert.deepEqual(events.at(-1), ['add'])
  const remove = collectElements(tree, node => node.props?.['data-wf-checklist-remove'] !== undefined)[1]
  remove.props.onClick()
  assert.deepEqual(events.at(-1), ['remove', 1])
  const [up0, up1] = collectElements(tree, node => node.props?.['data-wf-checklist-move-up'] !== undefined)
  assert.equal(up0.props.disabled, true)
  up1.props.onClick()
  assert.deepEqual(events.at(-1), ['move', 1, -1])
  const [, down1] = collectElements(tree, node => node.props?.['data-wf-checklist-move-down'] !== undefined)
  assert.equal(down1.props.disabled, true)
  const save = collectElements(tree, node => node.props?.['data-wf-checklist-save'] !== undefined)[0]
  save.props.onClick()
  assert.deepEqual(events.at(-1), ['save'])
  const cancel = collectElements(tree, node => node.props?.['data-wf-checklist-cancel'] !== undefined)[0]
  cancel.props.onClick()
  assert.deepEqual(events.at(-1), ['cancel'])
})

test('current-stage card switches between full and short prompts and copies the selected version', () => {
  const t = key => messages.zh[key] ?? key
  const afterA = advanceWorkflowText(UI_V2_START, { expectedStageId: 'A' })
  const b2 = afterA.state.stages.find(stage => stage.id === 'B2')
  const modes = []
  const card = expandTree(components.CurrentStage({
    t,
    snapshot: {
      status: 'ready',
      state: afterA.state,
      prompts: { B2: '完整提示词内容' },
      shortPrompts: { B2: '简短提示词内容' },
    },
    active: b2,
    prompt: '简短提示词内容',
    promptMode: 'short',
    copied: false,
    advancing: false,
    rollingBack: false,
    refreshing: false,
    savingChecklist: false,
    onCopy() {},
    onAdvance() {},
    onPromptModeChange: mode => modes.push(mode),
  }))
  const tabs = collectElements(card, node => node.props?.['data-wf-prompt-mode-tab'] !== undefined)
  assert.deepEqual(tabs.map(node => node.props['data-wf-prompt-mode-tab']), ['full', 'short'])
  assert.equal(tabs[0].props['aria-pressed'], 'false')
  assert.equal(tabs[1].props['aria-pressed'], 'true')
  tabs[0].props.onClick()
  assert.deepEqual(modes, ['full'])
  const [copy] = collectElements(card, node => node.props?.['data-wf-copy'] !== undefined)
  assert.equal(textContent(copy), '复制简短提示词')
  const [prompt] = collectElements(card, node => node.props?.['data-wf-prompt'] !== undefined)
  assert.equal(textContent(prompt), '简短提示词内容')
  assert.match(textContent(card), /简短提示词预览/)
  assert.match(textContent(card), /只给下一步/)
})

test('panel checklist mutations send the complete list with the displayed revision', () => {
  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  assert.match(source, /callRpc\('setStageChecklist', \{[\s\S]*?sessionId, stageId, items, revision: snapshot\.revision/)
  assert.match(source, /toggleChecklistItem\(checklistOf\(stage\), index, checked\)/)
  assert.match(source, /normalizeChecklistDraft\(items\)/)
  assert.match(source, /const busy = advancing \|\| rollingBack \|\| savingChecklist/)
})

test('workflow update detection compares status and revision and skips interactive click targets', () => {
  assert.equal(workflowSnapshotChanged({ status: 'ready', revision: 'a' }, { status: 'ready', revision: 'a' }), false)
  assert.equal(workflowSnapshotChanged({ status: 'ready', revision: 'a' }, { status: 'ready', revision: 'b' }), true)
  assert.equal(workflowSnapshotChanged({ status: 'ready', revision: 'a' }, { status: 'missing', revision: null }), true)
  assert.equal(workflowSnapshotChanged(null, { status: 'ready', revision: 'b' }), false)
  assert.equal(isInteractiveEventTarget({ closest: () => ({}) }), true)
  assert.equal(isInteractiveEventTarget({ closest: () => null }), false)
  assert.equal(isInteractiveEventTarget(null), false)
})

test('sticky header shows a clickable update prompt and polls only through the panel wiring', () => {
  const t = key => messages.zh[key] ?? key
  const refreshes = []
  const base = {
    t, snapshot: { state: { project: '项目' } }, refreshing: false,
    onRefresh: () => refreshes.push(true),
  }
  const idle = expandTree(components.Header({ ...base, updateAvailable: false }))
  assert.equal(collectElements(idle, node => node.props?.['data-wf-update'] !== undefined).length, 0)
  const tree = expandTree(components.Header({ ...base, updateAvailable: true }))
  const [banner] = collectElements(tree, node => node.props?.['data-wf-update'] !== undefined)
  assert.equal(textContent(banner), '检测到 WORKFLOW.md 已更新重新读取')
  assert.equal(banner.props.disabled, false)
  banner.props.onClick()
  assert.deepEqual(refreshes, [true])
  const [refresh] = collectElements(tree, node => node.props?.['data-wf-refresh'] !== undefined)
  assert.equal(refresh.props['aria-label'], '重新读取 WORKFLOW.md')
  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  assert.match(source, /\.dsh-wft-head-wrap\s*\{[\s\S]*?position:\s*sticky/)
  assert.match(source, /WORKFLOW_UPDATE_POLL_MS = 5000/)
  assert.match(source, /setInterval\(\(\) => \{[\s\S]*?WORKFLOW_UPDATE_POLL_MS/)
  assert.match(source, /window\.addEventListener\('focus', check\)/)
  assert.match(source, /document\.addEventListener\('visibilitychange', onVisibility\)/)
  assert.match(source, /onPointerDown: onPanelPointerDown/)
  assert.match(source, /workflowSnapshotChanged\(latest, next\)/)
})

test('checklist drafts keep stable uids through moves and drop them when saving', () => {
  const items = [{ text: '第一步', checked: false }, { text: '第二步', checked: true }]
  const draft = toChecklistDraft(items)
  assert.equal(typeof draft[0].uid, 'string')
  assert.notEqual(draft[0].uid, draft[1].uid)
  assert.equal(checklistSignature(draft), checklistSignature(items))
  const moved = moveChecklistItem(draft, 0, 1)
  assert.deepEqual(plain(moved.map(item => item.uid)), [draft[1].uid, draft[0].uid])
  const saved = normalizeChecklistDraft(moved)
  assert.deepEqual(plain(saved), [
    { text: '第二步', checked: true },
    { text: '第一步', checked: false },
  ])
  assert.equal(Object.hasOwn(saved[0], 'uid'), false)
  const ready = { status: 'ready', state: { stages: [{ id: 'a' }] } }
  const same = { a: true }
  assert.equal(pruneEditingChecklists(same, ready), same)
  assert.deepEqual(plain(pruneEditingChecklists({ a: true, b: true }, ready)), { a: true })
  assert.deepEqual(plain(pruneEditingChecklists({ a: true }, { status: 'missing', state: null })), {})
})

test('busy checklist controls are disabled and editing stages cannot be collapsed', () => {
  const t = key => messages.zh[key] ?? key
  const parsed = parseWorkflow(STARTER_TEMPLATE)
  const tree = expandTree(components.Stepper({
    t, state: parsed, expandedStages: { plan: true, build: true },
    checklistBusy: true, editingChecklists: { build: true },
    onToggleStage() {}, onRollback() {}, revision: 'rev',
  }))
  const toggles = collectElements(tree, node => node.props?.['data-wf-checklist-toggle'] !== undefined)
  assert.equal(toggles[0].props.disabled, false)
  assert.equal(toggles[1].props.disabled, true)
  assert.equal(toggles[1].props.title, '正在编辑小步骤，请先保存或取消')
  const checks = collectElements(tree, node => node.props?.['data-wf-checklist-check'] !== undefined)
  assert.equal(checks.length, parsed.stages[0].checklist.length + parsed.stages[1].checklist.length)
  assert.ok(checks.every(node => node.props.disabled === true))
  const actions = collectElements(tree, node => node.props?.['data-wf-checklist-edit'] !== undefined)
  assert.ok(actions.length >= 1 && actions.every(node => node.props.disabled === true))
})

test('draft survives unrelated revisions, flags same-stage conflicts, and reloads only on cancel', async () => {
  const runtime = createHooksRuntime()
  const pluginWithHooks = loadClientPluginWith(runtime.React)
  const t = key => pluginWithHooks._internals.messages.zh[key] ?? key
  const editingEvents = []
  let saves = 0
  const baseProps = {
    t,
    stage: { id: 's1', title: '阶段一' },
    items: [{ text: 'A', checked: false }, { text: 'B', checked: true }],
    revision: 'r1',
    readOnly: false,
    busy: false,
    saving: false,
    onSave: async () => { saves += 1; return true },
    onEditingChange: (stageId, editing) => editingEvents.push([stageId, editing]),
    onToggle() {},
  }
  const mounted = runtime.mount(pluginWithHooks._internals.components.ChecklistEditor, baseProps)
  let tree = expandTree(mounted.getTree())
  collectElements(tree, node => node.props?.['data-wf-checklist-edit'] !== undefined)[0].props.onClick()
  tree = expandTree(mounted.getTree())
  assert.deepEqual(editingEvents.at(-1), ['s1', true])
  const rowsBeforeMove = collectElements(tree, node => node.props?.['data-wf-checklist-edit-row'] !== undefined)
  const keysBeforeMove = plain(rowsBeforeMove.map(row => row.props.key))
  collectElements(tree, node => node.props?.['data-wf-checklist-move-up'] !== undefined)[1].props.onClick()
  tree = expandTree(mounted.getTree())
  const rowsAfterMove = collectElements(tree, node => node.props?.['data-wf-checklist-edit-row'] !== undefined)
  assert.deepEqual(plain(rowsAfterMove.map(row => row.props.key)), [keysBeforeMove[1], keysBeforeMove[0]])
  let inputs = collectElements(tree, node => node.props?.['data-wf-checklist-input'] !== undefined)
  assert.deepEqual(plain(inputs.map(input => input.props.value)), ['B', 'A'])
  inputs[1].props.onChange({ target: { value: 'A草稿' } })
  tree = expandTree(mounted.getTree())
  inputs = collectElements(tree, node => node.props?.['data-wf-checklist-input'] !== undefined)
  assert.equal(inputs[1].props.value, 'A草稿')

  mounted.setProps({ ...baseProps, revision: 'r2' })
  tree = expandTree(mounted.getTree())
  inputs = collectElements(tree, node => node.props?.['data-wf-checklist-input'] !== undefined)
  assert.equal(inputs[1].props.value, 'A草稿')
  assert.equal(collectElements(tree, node => node.props?.['data-wf-checklist-conflict'] !== undefined).length, 0)

  mounted.setProps({
    ...baseProps,
    revision: 'r3',
    items: [{ text: 'A外部', checked: false }, { text: 'B', checked: true }],
  })
  tree = expandTree(mounted.getTree())
  inputs = collectElements(tree, node => node.props?.['data-wf-checklist-input'] !== undefined)
  assert.equal(inputs[1].props.value, 'A草稿')
  assert.equal(collectElements(tree, node => node.props?.['data-wf-checklist-conflict'] !== undefined).length, 1)
  const conflictSave = collectElements(tree, node => node.props?.['data-wf-checklist-save'] !== undefined)[0]
  assert.equal(conflictSave.props.disabled, true)
  conflictSave.props.onClick()
  assert.equal(saves, 0)

  const cancel = collectElements(tree, node => node.props?.['data-wf-checklist-cancel'] !== undefined)[0]
  cancel.props.onClick()
  tree = expandTree(mounted.getTree())
  assert.equal(editingEvents.at(-1)[1], false)
  assert.match(textContent(tree), /A外部/)

  collectElements(tree, node => node.props?.['data-wf-checklist-edit'] !== undefined)[0].props.onClick()
  tree = expandTree(mounted.getTree())
  collectElements(tree, node => node.props?.['data-wf-checklist-save'] !== undefined)[0].props.onClick()
  await new Promise(resolve => setTimeout(resolve, 0))
  tree = expandTree(mounted.getTree())
  assert.equal(saves, 1)
  assert.equal(editingEvents.at(-1)[1], false)
  assert.match(textContent(tree), /A外部/)

  collectElements(tree, node => node.props?.['data-wf-checklist-edit'] !== undefined)[0].props.onClick()
  mounted.setProps({
    ...baseProps,
    revision: 'r4',
    readOnly: true,
    items: [{ text: 'A外部', checked: false }, { text: 'B', checked: true }],
  })
  tree = expandTree(mounted.getTree())
  assert.equal(editingEvents.at(-1)[1], false)
  assert.equal(collectElements(tree, node => node.props?.['data-wf-checklist-edit'] !== undefined).length, 0)
  const readOnlyChecks = collectElements(tree, node => node.props?.['data-wf-checklist-check'] !== undefined)
  assert.ok(readOnlyChecks.length > 0 && readOnlyChecks.every(check => check.props.disabled === true))
})
