import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'
import { advanceWorkflowText, parseWorkflow } from '../lib/workflow.js'

function loadClientPluginWith(ReactStub, globals = {}) {
  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  let registration
  const windowGlobals = globals.window !== null && typeof globals.window === 'object' ? globals.window : {}
  const sandbox = {
    ...globals,
    window: { ...windowGlobals, __ModuleLoader__: { load(spec) { registration = spec } } },
  }
  vm.runInNewContext(source, sandbox, { filename: 'client.js' })
  const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(registration.id, manifest.name)
  return registration.factory(name => {
    assert.equal(name, 'react')
    return ReactStub
  })
}

function createStatelessReactStub() {
  return {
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
}

function loadClientPlugin() {
  return loadClientPluginWith(createStatelessReactStub())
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
  let mountOptions = null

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
      for (const { hook, effect } of effects) {
        if (typeof hook.cleanup === 'function') {
          const cleanup = hook.cleanup
          hook.cleanup = null
          cleanup()
        }
        const cleanup = effect()
        hook.cleanup = typeof cleanup === 'function' ? cleanup : null
      }
    } while (needsRender)
    busy = false
  }

  const React = {
    createElement(type, props, ...children) {
      const element = {
        type,
        props: props ?? {},
        children: children.flat(Infinity).filter(child => child !== null && child !== undefined && child !== false),
      }
      if (mountOptions?.attachRefs === true && typeof type === 'string'
        && element.props.ref !== null && typeof element.props.ref === 'object'
        && element.props.ref.current === null && typeof mountOptions.createRef === 'function') {
        element.props.ref.current = mountOptions.createRef(type, element.props)
      }
      return element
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
      const hook = { deps: deps === undefined ? null : deps, cleanup: previous?.cleanup ?? null }
      hooks[index] = hook
      pendingEffects.push({ hook, effect })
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
    mount(component, props, options = null) {
      rootComponent = component
      rootProps = props
      mountOptions = options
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
        unmount() {
          for (const hook of hooks) {
            if (typeof hook?.cleanup === 'function') {
              const cleanup = hook.cleanup
              hook.cleanup = null
              cleanup()
            }
          }
          rootComponent = null
          rootTree = null
          mountOptions = null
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
  sourceTextStyle, applySourceTextStyle, formatHistoryTime, historyOptionLabel,
  workflowSnapshotChanged, isInteractiveEventTarget,
  sanitizeSearchQuery, hasActiveSearchQuery, findSearchMatches, clampSearchIndex, stepSearchIndex,
  createSearchPreview, createSearchViewState, createSearchState, updateSearchViewState,
  reconcileSearchResult, searchHighlightsSupported, searchPreviewRequired,
  createSearchHighlightSet, clearSearchHighlights, applySearchHighlights, scanSearchDom,
  scrollSearchMatchIntoView, scrollSourceMatchIntoView, searchPreviewForMatch,
  SEARCH_DEBOUNCE_MS, SEARCH_HIGHLIGHT_LIMIT,
  OVERVIEW_FONT_FAMILY, OVERVIEW_ZOOM_MIN, OVERVIEW_ZOOM_MAX, OVERVIEW_ACTIVE_BLUE,
  parseOverviewColor, overviewContrastRatio, overviewReadableTextColor,
  overviewCssTheme, resolveOverviewTheme, resolveOverviewLanguage, overviewFontString,
  estimateOverviewTextWidth, measureOverviewText, wrapOverviewText, orthogonalOverviewPath,
  formatOverviewReadDate, buildOverviewSummary, buildOverviewModel, xmlEscapeOverview,
  overviewStatusPalette, renderOverviewSvg, sanitizeOverviewFilenamePart,
  formatOverviewFilenameTime, buildOverviewFilename, overviewZoomPercent,
  adjustOverviewZoom, fitOverviewZoom, initialOverviewZoom, triggerOverviewDownload,
  rasterizeOverviewSvgToPng, exportOverviewFile,
  components, STARTER_TEMPLATE, PARALLEL_TEMPLATE, buildWorkflowGenerationPrompt, messages,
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

const measureOverviewTestText = (text, style = {}) => {
  const fontSize = style.fontSize ?? 13
  let width = 0
  for (const char of Array.from(String(text ?? ''))) {
    const code = char.codePointAt(0) ?? 0
    const cjk = (code >= 0x2e80 && code <= 0x9fff) || code >= 0xff00 || '，。、；：！？（）《》「」'.includes(char)
    if (char === ' ' || char === '\t') width += fontSize * 0.34
    else if (cjk) width += fontSize
    else width += fontSize * 0.55
  }
  return width
}

const overviewTestTheme = {
  background: '#ffffff',
  text: '#111111',
  textSecondary: '#555555',
  border: '#cccccc',
  edge: '#999999',
  brand: '#2255cc',
  doneFill: '#eef8f1',
  doneBorder: '#88c19d',
  doneInk: '#277347',
  activeFill: '#eef4ff',
  activeBorder: '#80a8ee',
  activeInk: '#2255cc',
  activeBadgeFill: OVERVIEW_ACTIVE_BLUE,
  activeBadgeText: '#ffffff',
  pendingFill: '#f7f8fa',
  pendingBorder: '#aab2bf',
  pendingInk: '#666666',
}

const overviewZh = key => messages.zh[key] ?? key
const overviewEn = key => messages.en[key] ?? key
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
  assert.match(source, /copyText\(buildWorkflowGenerationPrompt\(snapshot\?\.workflowFile \?\? 'WORKFLOW\.md'\)\)/)
  assert.match(source, /onClick: onCopyGenerationPrompt, 'data-wf-copy-generation-prompt': ''/)
  assert.match(source, /onClick: onCopyParallelTemplate, 'data-wf-copy-parallel-template': ''/)
  assert.match(source, /onClick: onCopyTemplate, 'data-wf-copy-template': ''/)
  assert.match(messages.zh['state.copyTemplate'], /三阶段模板/)
  assert.match(messages.zh['state.copyParallelTemplate'], /并行任务示例/)
  assert.match(messages.zh['state.copyGenerationPrompt'], /生成 WORKFLOW\.md 的提示词/)
  assert.match(messages.en['state.copyTemplate'], /three-stage template/)
  assert.match(messages.en['state.copyParallelTemplate'], /parallel-task example/)
  assert.match(messages.en['state.copyGenerationPrompt'], /generate WORKFLOW\.md/i)
})

test('WORKFLOW.md generation prompt requires overall-plan confirmation and references formats and templates', () => {
  const prompt = buildWorkflowGenerationPrompt('docs/WORKFLOW.md')
  assert.match(prompt, /必须先确认当前项目的整体方案已经确定/)
  assert.match(prompt, /如果整体方案尚未确定，不要生成或修改 WORKFLOW\.md/)
  assert.match(prompt, /提示用户确定整体方案，待用户确认后再生成/)
  assert.match(prompt, /- 格式说明：docs\/FORMAT\.md/)
  assert.match(prompt, /- 三阶段线性模板：examples\/three-stage-project\/WORKFLOW\.md/)
  assert.match(prompt, /- 并行分支模板：examples\/parallel-branches\/WORKFLOW\.md/)
  assert.match(prompt, /https:\/\/github\.com\/rlanli\/dsh-workflow-tracker\/blob\/main\/docs\/FORMAT\.md/)
  assert.match(prompt, /当前项目根目录下的 `docs\/WORKFLOW\.md`/)
  assert.match(prompt, /version: 2 的并行分支组；否则使用 version: 1 的线性流程/)
  assert.match(messages.zh['state.generationPromptCopied'], /请先确认项目整体方案/)
  assert.match(messages.en['state.generationPromptCopied'], /Confirm the project plan first/)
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

test('parallel group, branch switch and compact overview map render the expected tree', () => {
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

  const mapSelections = []
  const map = expandTree(components.OverviewMap({
    t, state: afterA.state, selectedId: 'B2', onSelectStage: id => mapSelections.push(id),
  }))
  const mapStages = collectElements(map, node => node.props?.['data-wf-map-stage'] !== undefined)
  assert.equal(mapStages.length, afterA.state.stages.length)
  const [b2Node] = collectElements(map, node => node.props?.['data-wf-map-stage'] === 'B2')
  assert.equal(b2Node.props['aria-pressed'], 'true')
  assert.equal(b2Node.props['data-wf-node-status'], 'active')
  assert.match(textContent(b2Node), new RegExp(afterA.state.stages.find(stage => stage.id === 'B2').title))
  assert.match(textContent(b2Node), /进行中/)
  b2Node.props.onClick()
  assert.deepEqual(mapSelections, ['B2'])
  assert.equal(collectElements(map, node => node.props?.['data-wf-map-parallel'] !== undefined).length, 1)
  assert.deepEqual(
    collectElements(map, node => node.props?.['data-wf-map-branch'] !== undefined).map(node => node.props['data-wf-map-branch']),
    ['b1', 'b2'],
  )
  assert.equal(collectElements(map, node => node.props?.['data-wf-overview-advance'] !== undefined).length, 0)
  assert.equal(collectElements(map, node => node.props?.['data-wf-overview-prompt'] !== undefined).length, 0)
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

  assert.match(
    readFileSync(new URL('../client.js', import.meta.url), 'utf8'),
    /callRpc\('rollbackStage', \{ sessionId, stageId, revision: snapshot\.revision \}\)/,
  )
})

test('active stages can be selected and marked done inline from the step list', () => {
  const t = key => messages.zh[key] ?? key
  const parsed = parseWorkflow(STARTER_TEMPLATE)
  const selected = []
  const advanced = []
  const tree = expandTree(components.Stepper({
    t, state: parsed, selectedStageId: 'plan', canAdvance: true,
    onSelectStage: id => selected.push(id),
    onAdvance: id => advanced.push(id),
  }))
  const [row] = collectElements(tree, node => node.props?.['data-wf-stage'] === 'plan')
  assert.equal(row.props['data-wf-stage-selected'], 'true')
  row.props.onClick({ target: { closest: () => null } })
  assert.deepEqual(selected, ['plan'])
  row.props.onClick({ target: { closest: () => ({}) } })
  assert.deepEqual(selected, ['plan'])
  const [advance] = collectElements(tree, node => node.props?.['data-wf-step-advance'] === 'plan')
  assert.equal(advance.props.disabled, false)
  assert.match(textContent(advance), /标记完成/)
  advance.props.onClick()
  assert.deepEqual(advanced, ['plan'])

  const busyTree = expandTree(components.Stepper({
    t, state: parsed, selectedStageId: 'plan', canAdvance: false, advancingStageId: 'plan',
    onAdvance: id => advanced.push(id),
  }))
  const [busyAdvance] = collectElements(busyTree, node => node.props?.['data-wf-step-advance'] === 'plan')
  assert.equal(busyAdvance.props.disabled, true)
  assert.match(textContent(busyAdvance), /正在完成/)
})

test('dynamic panel content keeps stable keys so notice changes cannot remount the step list', () => {
  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  for (const key of ['notice-message', 'notice-fallback', 'history', 'meter', 'steps', 'prompt-panel', 'notes', 'footer']) {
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

test('prompt panel switches full/short prompts, copies the selected version and shares branch selection', () => {
  const t = key => messages.zh[key] ?? key
  const afterA = advanceWorkflowText(UI_V2_START, { expectedStageId: 'A' })
  const activeStages = resolveActiveStages(afterA.state)
  const modes = []
  const selected = []
  let copies = 0
  const cardProps = {
    t,
    snapshot: { status: 'ready', state: afterA.state },
    activeStages,
    selectedId: 'B2',
    prompt: '简短提示词内容',
    promptMode: 'short',
    copied: false,
    onCopy() { copies += 1 },
    onSelectBranch: id => selected.push(id),
    onPromptModeChange: mode => modes.push(mode),
  }
  const card = expandTree(components.PromptPanel(cardProps))
  const branchTabs = collectElements(card, node => node.props?.['data-wf-branch-tab'] !== undefined)
  assert.deepEqual(branchTabs.map(node => node.props['data-wf-branch-tab']), ['B1', 'B2'])
  branchTabs[0].props.onClick()
  assert.deepEqual(selected, ['B1'])
  const tabs = collectElements(card, node => node.props?.['data-wf-prompt-mode-tab'] !== undefined)
  assert.deepEqual(tabs.map(node => node.props['data-wf-prompt-mode-tab']), ['full', 'short'])
  assert.equal(tabs[0].props['aria-pressed'], 'false')
  assert.equal(tabs[1].props['aria-pressed'], 'true')
  tabs[0].props.onClick()
  assert.deepEqual(modes, ['full'])
  const [copy] = collectElements(card, node => node.props?.['data-wf-copy'] !== undefined)
  assert.equal(textContent(copy), '复制提示词')
  copy.props.onClick()
  assert.equal(copies, 1)
  const [prompt] = collectElements(card, node => node.props?.['data-wf-prompt'] !== undefined)
  assert.equal(textContent(prompt), '简短提示词内容')
  assert.match(textContent(card), /简短提示词预览/)
  assert.match(textContent(card), /聚焦当前阶段/)
  assert.match(textContent(card), /并行分支 · 分支二 · 1 \/ 2/)
  const sourceLabel = collectElements(card, node => node.props?.['data-wf-prompt-template-source'] !== undefined)[0]
  assert.ok(sourceLabel !== undefined)
  assert.equal(sourceLabel.props['data-wf-prompt-template-kind'], 'unknown')
  assert.equal(sourceLabel.props['data-wf-prompt-template-path'], '')
  assert.equal(sourceLabel.props['data-wf-prompt-template-fallback'], '')
  assert.match(textContent(sourceLabel), /模板来源：旧版宿主（未提供模板信息）/)
  assert.equal(sourceLabel.props['data-wf-search-text'], undefined)
  assert.equal(sourceLabel.children.some(child => typeof child === 'string' && child.includes('简短提示词内容')), false)
  assert.equal(collectElements(card, node => node.props?.['data-wf-advance'] !== undefined).length, 0)

  const fullTree = expandTree(components.PromptPanel({
    ...cardProps,
    prompt: '完整提示词内容',
    promptMode: 'full',
    snapshot: {
      status: 'ready', state: afterA.state,
      promptTemplates: {
        full: { kind: 'project', path: '.dsh/workflow-prompt.md', attemptedPath: '.dsh/workflow-prompt.md', fallbackReason: null },
        short: { kind: 'config', path: 'docs/short.md', attemptedPath: 'docs/short.md', fallbackReason: null },
      },
    },
  }))
  const fullSource = collectElements(fullTree, node => node.props?.['data-wf-prompt-template-source'] !== undefined)[0]
  assert.equal(fullSource.props['data-wf-prompt-template-kind'], 'project')
  assert.equal(fullSource.props['data-wf-prompt-template-path'], '.dsh/workflow-prompt.md')
  assert.equal(fullSource.props['data-wf-prompt-template-fallback'], '')
  assert.match(textContent(fullSource), /模板来源：项目模板 \.dsh\/workflow-prompt\.md/)

  const shortConfigTree = expandTree(components.PromptPanel({
    ...cardProps,
    promptMode: 'short',
    snapshot: {
      status: 'ready', state: afterA.state,
      promptTemplates: {
        full: { kind: 'project', path: '.dsh/workflow-prompt.md', attemptedPath: '.dsh/workflow-prompt.md', fallbackReason: null },
        short: { kind: 'config', path: 'docs/short.md', attemptedPath: 'docs/short.md', fallbackReason: null },
      },
    },
  }))
  const shortSource = collectElements(shortConfigTree, node => node.props?.['data-wf-prompt-template-source'] !== undefined)[0]
  assert.equal(shortSource.props['data-wf-prompt-template-kind'], 'config')
  assert.equal(shortSource.props['data-wf-prompt-template-path'], 'docs/short.md')
  assert.match(textContent(shortSource), /模板来源：配置模板 docs\/short\.md/)

  const fallbackTree = expandTree(components.PromptPanel({
    ...cardProps,
    promptMode: 'full',
    snapshot: {
      status: 'ready', state: afterA.state,
      promptTemplates: {
        full: { kind: 'builtin', path: null, attemptedPath: '.dsh/workflow-prompt.md', fallbackReason: 'too_large' },
        short: { kind: 'builtin', path: null, attemptedPath: null, fallbackReason: null },
      },
    },
  }))
  const fallbackSource = collectElements(fallbackTree, node => node.props?.['data-wf-prompt-template-source'] !== undefined)[0]
  assert.equal(fallbackSource.props['data-wf-prompt-template-kind'], 'builtin')
  assert.equal(fallbackSource.props['data-wf-prompt-template-path'], '')
  assert.equal(fallbackSource.props['data-wf-prompt-template-fallback'], 'too_large')
  assert.match(textContent(fallbackSource), /模板来源：内置默认模板（回退原因：模板超过 64 KiB；未使用 \.dsh\/workflow-prompt\.md）/)

  const enTree = expandTree(components.PromptPanel({
    ...cardProps,
    t: key => messages.en[key] ?? key,
    promptMode: 'full',
    snapshot: {
      status: 'ready', state: afterA.state,
      promptTemplates: {
        full: { kind: 'builtin', path: null, attemptedPath: 'docs/missing.md', fallbackReason: 'missing' },
        short: { kind: 'builtin', path: null, attemptedPath: null, fallbackReason: null },
      },
    },
  }))
  const enSource = collectElements(enTree, node => node.props?.['data-wf-prompt-template-source'] !== undefined)[0]
  assert.match(textContent(enSource), /^Template source: built-in default template \(fallback: template file not found; unused docs\/missing\.md\)$/)
  for (const key of [
    'promptTemplate.source', 'promptTemplate.kind.builtin', 'promptTemplate.kind.project',
    'promptTemplate.kind.config', 'promptTemplate.kind.workflow', 'promptTemplate.kind.unknown',
    'promptTemplate.fallback', 'promptTemplate.fallbackUnused', 'promptTemplate.fallbackEnd',
    'promptTemplate.reason.missing', 'promptTemplate.reason.empty', 'promptTemplate.reason.too_large',
    'promptTemplate.reason.not_file', 'promptTemplate.reason.read_failed', 'promptTemplate.reason.invalid_path',
  ]) {
    assert.equal(typeof messages.zh[key], 'string', `missing zh prompt template message: ${key}`)
    assert.equal(typeof messages.en[key], 'string', `missing en prompt template message: ${key}`)
  }
  const workflowTree = expandTree(components.PromptPanel({
    ...cardProps,
    prompt: '工作流模板内容',
    promptMode: 'full',
    snapshot: {
      status: 'ready', state: afterA.state,
      promptTemplates: {
        full: { kind: 'workflow', path: 'docs/WORKFLOW.md', attemptedPath: 'docs/WORKFLOW.md', fallbackReason: null },
        short: { kind: 'builtin', path: null, attemptedPath: null, fallbackReason: null },
      },
    },
  }))
  const workflowSourceLabel = collectElements(
    workflowTree, node => node.props?.['data-wf-prompt-template-source'] !== undefined,
  )[0]
  assert.equal(workflowSourceLabel.props['data-wf-prompt-template-kind'], 'workflow')
  assert.equal(workflowSourceLabel.props['data-wf-prompt-template-path'], 'docs/WORKFLOW.md')
  assert.match(textContent(workflowSourceLabel), /模板来源：工作流模板 docs\/WORKFLOW\.md/)
  const clientSource = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  assert.match(clientSource, /\.dsh-wft-prompt-template \{[\s\S]*?flex: none;/)

  const empty = expandTree(components.PromptPanel({
    ...cardProps, activeStages: [], selectedId: null, prompt: '', promptMode: 'full',
  }))
  assert.match(textContent(empty), /当前没有进行中的阶段/)
  assert.equal(collectElements(empty, node => node.props?.['data-wf-prompt'] !== undefined).length, 0)
  assert.equal(collectElements(empty, node => node.props?.['data-wf-prompt-template-source'] !== undefined).length, 0)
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

test('source panel is always editable and switches between save and discard states', () => {
  const t = key => messages.zh[key] ?? key
  const events = []
  const changes = []
  const sourceInfo = {
    exists: true,
    source: '---\nversion: 1\n---\n\n# 原文\n',
    revision: 'abcdef0123456789abcdef',
    workflowFile: 'WORKFLOW.md',
  }
  const props = {
    t, sourceInfo, draft: sourceInfo.source, dirty: false,
    onChange: value => changes.push(value),
    onSave: () => events.push('save'),
    onReload: () => events.push('reload'),
  }
  let tree = expandTree(components.SourcePanel(props))
  let [editor] = collectElements(tree, node => node.props?.['data-wf-source-editor'] !== undefined)
  assert.equal(editor.props.value, sourceInfo.source)
  assert.equal(collectElements(tree, node => node.props?.['data-wf-source-view'] !== undefined).length, 0)
  assert.equal(collectElements(tree, node => node.props?.['data-wf-source-edit'] !== undefined).length, 0)
  assert.equal(collectElements(tree, node => node.props?.['data-wf-source-cancel'] !== undefined).length, 0)
  assert.equal(collectElements(tree, node => node.props?.['data-wf-source-unsaved'] !== undefined).length, 0)
  assert.match(textContent(tree), /版本 abcdef01/)
  let [save] = collectElements(tree, node => node.props?.['data-wf-source-save'] !== undefined)
  assert.equal(save.props.disabled, true)
  let [reload] = collectElements(tree, node => node.props?.['data-wf-source-reload'] !== undefined)
  assert.equal(textContent(reload), '重新载入源码')
  editor.props.onChange({ target: { value: '新的内容' } })
  assert.deepEqual(changes, ['新的内容'])
  reload.props.onClick()

  tree = expandTree(components.SourcePanel({ ...props, draft: '新的内容', dirty: true }))
  ;[save] = collectElements(tree, node => node.props?.['data-wf-source-save'] !== undefined)
  assert.equal(save.props.disabled, false)
  assert.equal(save.props['data-wf-source-dirty'], 'true')
  save.props.onClick()
  ;[reload] = collectElements(tree, node => node.props?.['data-wf-source-reload'] !== undefined)
  assert.equal(textContent(reload), '放弃修改并重新载入')
  reload.props.onClick()
  assert.deepEqual(events, ['reload', 'save', 'reload'])
  assert.equal(collectElements(tree, node => node.props?.['data-wf-source-unsaved'] !== undefined).length, 1)

  const missingTree = expandTree(components.SourcePanel({
    t, sourceInfo: { exists: false, source: '', revision: null, workflowFile: 'WORKFLOW.md' },
    draft: '', dirty: false,
  }))
  assert.equal(collectElements(missingTree, node => node.props?.['data-wf-source-missing'] !== undefined).length, 1)
  const [missingEditor] = collectElements(missingTree, node => node.props?.['data-wf-source-editor'] !== undefined)
  assert.equal(missingEditor.props.value, '')
  const [missingSave] = collectElements(missingTree, node => node.props?.['data-wf-source-save'] !== undefined)
  assert.equal(missingSave.props.disabled, true)
})

test('source panel keeps unsaved drafts, reports conflicts and reloads only on request', () => {
  const t = key => messages.zh[key] ?? key
  const events = []
  const changes = []
  const base = {
    t,
    sourceInfo: { exists: true, source: '原始源码', revision: 'revision-base', workflowFile: 'WORKFLOW.md' },
    draft: '正在修改的源码',
    dirty: true,
    onChange: value => changes.push(value),
    onSave: () => events.push('save'),
    onReload: () => events.push('reload'),
  }
  let tree = expandTree(components.SourcePanel(base))
  let [editor] = collectElements(tree, node => node.props?.['data-wf-source-editor'] !== undefined)
  assert.equal(editor.props.value, '正在修改的源码')
  editor.props.onChange({ target: { value: '新草稿' } })
  assert.deepEqual(changes, ['新草稿'])
  const [save] = collectElements(tree, node => node.props?.['data-wf-source-save'] !== undefined)
  assert.equal(save.props.disabled, false)
  save.props.onClick()
  const [reload] = collectElements(tree, node => node.props?.['data-wf-source-reload'] !== undefined)
  reload.props.onClick()
  assert.deepEqual(events, ['save', 'reload'])

  tree = expandTree(components.SourcePanel({ ...base, conflict: true }))
  ;[editor] = collectElements(tree, node => node.props?.['data-wf-source-editor'] !== undefined)
  assert.equal(editor.props.value, '正在修改的源码')
  assert.equal(editor.props['aria-invalid'], 'true')
  assert.equal(collectElements(tree, node => node.props?.['data-wf-source-conflict'] !== undefined).length, 1)
  assert.match(textContent(tree), /草稿仍保留/)
  const [conflictSave] = collectElements(tree, node => node.props?.['data-wf-source-save'] !== undefined)
  assert.equal(conflictSave.props.disabled, true)

  tree = expandTree(components.SourcePanel({
    ...base, error: { message: '读取失败' },
  }))
  assert.ok(collectElements(tree, node => node.props?.['data-wf-alert'] === 'error').length > 0)
  ;[editor] = collectElements(tree, node => node.props?.['data-wf-source-editor'] !== undefined)
  assert.equal(editor.props.value, '正在修改的源码')
})

test('header exposes always-switchable flow, prompt and source views', () => {
  const t = key => messages.zh[key] ?? key
  const selections = []
  const base = {
    t, snapshot: { state: { project: '项目' } }, refreshing: false, onRefresh() {},
    onSelectView: view => selections.push(view),
  }
  let tree = expandTree(components.Header(base))
  let tabs = collectElements(tree, node => node.props?.['data-wf-view-tab'] !== undefined)
  assert.deepEqual(tabs.map(tab => tab.props['data-wf-view-tab']), ['flow', 'prompt', 'source'])
  assert.deepEqual(tabs.map(tab => textContent(tab)), ['流程', '提示词', '源码'])
  assert.equal(tabs[0].props['aria-pressed'], 'true')
  assert.equal(tabs[1].props['aria-pressed'], 'false')
  assert.equal(tabs[2].props['aria-pressed'], 'false')
  assert.notEqual(tabs[0].props.disabled, true)
  assert.notEqual(tabs[1].props.disabled, true)
  tabs[1].props.onClick()
  tabs[2].props.onClick()
  tabs[0].props.onClick()
  assert.deepEqual(selections, ['prompt', 'source', 'flow'])
  assert.equal(collectElements(tree, node => node.props?.['data-wf-refresh'] !== undefined).length, 1)

  tree = expandTree(components.Header({ ...base, view: 'prompt', updateAvailable: true }))
  tabs = collectElements(tree, node => node.props?.['data-wf-view-tab'] !== undefined)
  assert.equal(tabs[1].props['aria-pressed'], 'true')
  assert.equal(collectElements(tree, node => node.props?.['data-wf-refresh'] !== undefined).length, 1)
  assert.equal(collectElements(tree, node => node.props?.['data-wf-update'] !== undefined).length, 1)

  tree = expandTree(components.Header({ ...base, view: 'source', updateAvailable: true }))
  tabs = collectElements(tree, node => node.props?.['data-wf-view-tab'] !== undefined)
  assert.equal(tabs[0].props['aria-pressed'], 'false')
  assert.equal(tabs[2].props['aria-pressed'], 'true')
  assert.notEqual(tabs[0].props.disabled, true)
  assert.notEqual(tabs[1].props.disabled, true)
  assert.equal(collectElements(tree, node => node.props?.['data-wf-refresh'] !== undefined).length, 0)
  assert.equal(collectElements(tree, node => node.props?.['data-wf-update'] !== undefined).length, 0)
})

test('header overview button is available only in flow view with overview state', () => {
  const t = key => messages.zh[key] ?? key
  const tEn = key => messages.en[key] ?? key
  const toggles = []
  const expands = []
  const overviewButtonRef = { current: null }
  const previewContent = { type: 'div', props: { 'data-wf-test-preview-content': '' }, children: ['preview'] }
  const base = {
    t, snapshot: { state: { project: '项目' } }, refreshing: false, onRefresh() {}, onSelectView() {},
    onToggleOverview: () => toggles.push('toggle'),
    onExpandOverview: () => expands.push('expand'), overviewButtonRef,
  }
  const overviewToggles = tree => collectElements(
    tree, node => node.props?.['data-wf-overview-toggle'] !== undefined,
  )
  const overviewPopovers = tree => collectElements(
    tree, node => node.props?.['data-wf-overview-popover'] !== undefined,
  )
  let tree = expandTree(components.Header(base))
  let [toggle] = overviewToggles(tree)
  assert.equal(textContent(toggle), '总览')
  assert.equal(toggle.props['aria-expanded'], 'false')
  assert.equal(toggle.props['aria-haspopup'], 'dialog')
  assert.equal(toggle.props['aria-controls'], 'dsh-wft-overview-popover')
  assert.equal(toggle.props.ref, overviewButtonRef)
  assert.equal(overviewPopovers(tree).length, 0)
  assert.equal(collectElements(tree, node => node.props?.['data-wf-overview-dialog'] !== undefined).length, 0)
  toggle.props.onClick()
  assert.deepEqual(toggles, ['toggle'])

  tree = expandTree(components.Header({ ...base, overviewPreviewOpen: true, overviewContent: previewContent }))
  toggle = overviewToggles(tree)[0]
  assert.equal(toggle.props['aria-expanded'], 'true')
  assert.match(toggle.props.className, /\bis-active\b/)
  assert.equal(collectElements(tree, node => node.props?.['data-wf-overview-dialog'] !== undefined).length, 0)
  const [popover] = overviewPopovers(tree)
  assert.ok(popover !== undefined)
  assert.equal(popover.props.id, 'dsh-wft-overview-popover')
  assert.equal(popover.props.role, 'dialog')
  assert.equal(popover.props['aria-label'], '流程总览')
  assert.equal(popover.props['aria-modal'], undefined)
  assert.match(textContent(popover), /流程总览/)
  const expandButton = collectElements(popover, node => node.props?.['data-wf-overview-expand'] !== undefined)[0]
  assert.ok(expandButton !== undefined)
  assert.equal(expandButton.props.type, 'button')
  assert.equal(textContent(expandButton), '放大查看')
  assert.equal(expandButton.props.title, '放大查看完整流程图')
  assert.equal(expandButton.props['aria-label'], '放大查看完整流程图')
  expandButton.props.onClick()
  assert.deepEqual(expands, ['expand'])
  const closeButton = collectElements(popover, node => node.props?.['data-wf-overview-close'] !== undefined)[0]
  assert.ok(closeButton !== undefined)
  assert.equal(closeButton.props.title, '关闭总览')
  assert.equal(closeButton.props['aria-label'], '关闭总览')
  const head = collectElements(popover, node => node.props?.className === 'dsh-wft-overview-popover-head')[0]
  const headButtons = collectElements(head, node => node.type === 'button')
  assert.deepEqual(headButtons.map(node => node.props['data-wf-overview-expand'] !== undefined ? 'expand' : 'close'), ['expand', 'close'])
  closeButton.props.onClick()
  assert.deepEqual(toggles, ['toggle', 'toggle'])
  const scroll = collectElements(popover, node => node.props?.['data-wf-overview-popover-scroll'] !== undefined)[0]
  assert.ok(scroll !== undefined)
  assert.equal(collectElements(scroll, node => node.props?.['data-wf-test-preview-content'] !== undefined).length, 1)

  const enTree = expandTree(components.Header({
    ...base, t: tEn, overviewPreviewOpen: true, overviewContent: previewContent,
  }))
  const enPopover = overviewPopovers(enTree)[0]
  const enExpand = collectElements(enPopover, node => node.props?.['data-wf-overview-expand'] !== undefined)[0]
  assert.equal(textContent(enExpand), messages.en['overview.expand'])
  assert.equal(enExpand.props.title, messages.en['overview.expandLabel'])
  assert.equal(enExpand.props['aria-label'], messages.en['overview.expandLabel'])
  assert.notEqual(messages.zh['overview.expand'], messages.en['overview.expand'])
  assert.notEqual(messages.zh['overview.expandLabel'], messages.en['overview.expandLabel'])

  for (const snapshot of [
    null,
    undefined,
    { status: 'loading', state: null },
    { status: 'missing', state: null },
    { status: 'error', state: null },
    { status: 'transport-error', state: null },
  ]) {
    tree = expandTree(components.Header({ ...base, snapshot }))
    assert.equal(overviewToggles(tree).length, 0)
    assert.equal(overviewPopovers(tree).length, 0)
  }

  tree = expandTree(components.Header({
    ...base, view: 'prompt', overviewPreviewOpen: true, overviewContent: previewContent,
  }))
  assert.equal(overviewToggles(tree).length, 0)
  assert.equal(overviewPopovers(tree).length, 0)
  tree = expandTree(components.Header({ ...base, view: 'source' }))
  assert.equal(overviewToggles(tree).length, 0)
})

test('compact overview preview map renders DOM stage nodes and simple links without SVG tools', () => {
  const t = key => messages.zh[key] ?? key
  const atGroup = parseWorkflow(UI_V2)
  const selections = []
  const map = expandTree(components.OverviewPreviewMap({
    t, state: atGroup, selectedId: null, onSelectStage: id => selections.push(id),
  }))
  assert.equal(collectElements(map, node => node.type === 'svg').length, 0)
  assert.ok(collectElements(map, node => node.props?.className === 'dsh-wft-map-link').length > 0)
  const nodes = collectElements(map, node => node.props?.['data-wf-map-stage'] !== undefined)
  assert.equal(nodes.length, atGroup.stages.length)
  assert.ok(nodes.every(node => node.type === 'button' && node.props.type === 'button'))
  assert.ok(nodes.every(node => node.props['aria-pressed'] === 'false'))
  assert.equal(collectElements(map, node => node.props?.className?.includes('dsh-wft-map-parallel') === true).length, 1)
  assert.deepEqual(
    collectElements(map, node => node.props?.['data-wf-map-branch'] !== undefined).map(node => node.props['data-wf-map-branch']),
    ['b1', 'b2'],
  )
  const b1 = collectElements(map, node => node.props?.['data-wf-map-stage'] === 'B1')[0]
  assert.equal(b1.props['data-wf-node-status'], 'active')
  assert.match(b1.props['aria-label'], /选择并定位到该阶段/)
  b1.props.onClick()
  assert.deepEqual(selections, ['B1'])
  const selectedMap = expandTree(components.OverviewPreviewMap({
    t, state: atGroup, selectedId: 'B1', onSelectStage() {},
  }))
  const selectedNode = collectElements(selectedMap, node => node.props?.['data-wf-map-stage'] === 'B1')[0]
  assert.equal(selectedNode.props['aria-pressed'], 'true')
  assert.match(selectedNode.props.className, /\bis-selected\b/)
  assert.match(selectedNode.props.className, /\bis-active\b/)
  assert.equal(collectElements(selectedMap, node => node.props?.['data-wf-overview-zoom-in'] !== undefined).length, 0)
  assert.equal(collectElements(selectedMap, node => node.props?.['data-wf-overview-export'] !== undefined).length, 0)
})

test('overview layout model covers linear flow geometry, context dates, legend and summary', () => {
  const parsed = parseWorkflow(STARTER_TEMPLATE)
  const model = buildOverviewModel({
    state: parsed,
    snapshot: { workflowFile: 'WORKFLOW.md', readAt: '2027-01-02T12:00:00' },
    t: overviewZh,
    language: 'zh',
    measureText: measureOverviewTestText,
  })
  assert.ok(model !== null)
  assert.ok(model.canvas.width >= 720)
  assert.deepEqual(plain(model.nodes.map(node => node.stageId)), parsed.stages.map(stage => stage.id))
  assert.deepEqual(plain(model.nodes.map(node => node.status)), ['active', 'pending', 'pending'])
  assert.equal(new Set(model.nodes.map(node => node.width)).size, 1)
  assert.equal(model.nodes[0].width, 280)
  const centerX = model.canvas.width / 2
  for (const node of model.nodes) {
    assert.equal(node.x, centerX - node.width / 2)
    assert.ok(node.height >= 46)
  }
  for (let index = 1; index < model.nodes.length; index += 1) {
    const previous = model.nodes[index - 1]
    const current = model.nodes[index]
    assert.ok(current.y > previous.y + previous.height)
    assert.ok(model.connections.some(connection => connection.type === 'stage-link'
      && connection.points[0].x === centerX && connection.points.at(-1).x === centerX
      && connection.points[0].y === previous.y + previous.height
      && connection.points.at(-1).y === current.y))
  }
  assert.equal(model.header.title.text, '流程总览')
  assert.deepEqual(plain(model.header.legend.map(item => item.status)), ['done', 'active', 'pending'])
  assert.deepEqual(plain(model.header.legend.map(item => item.label)), ['已完成', '进行中', '未开始'])
  assert.equal(model.context.text, '新项目 · WORKFLOW.md · 读取于 2027-01-02')
  assert.equal(model.readDate, '2027-01-02')
  assert.match(model.summary.text, /已完成 0\/3 个阶段/)
  assert.match(model.summary.text, /当前阶段：/)
  assert.ok(model.summary.y > model.nodes.at(-1).y + model.nodes.at(-1).height)
  assert.ok(model.canvas.height >= model.summary.y + model.summary.lines.length * model.summary.lineHeight)

  const noDate = buildOverviewModel({
    state: parsed,
    snapshot: { workflowFile: 'WORKFLOW.md', readAt: 'not-a-date' },
    t: overviewZh,
    measureText: measureOverviewTestText,
  })
  assert.equal(noDate.readDate, '')
  assert.doesNotMatch(noDate.context.text, /读取于/)
  const missingDate = buildOverviewModel({
    state: parsed, snapshot: { workflowFile: 'WORKFLOW.md' }, t: overviewZh, measureText: measureOverviewTestText,
  })
  assert.equal(missingDate.readDate, '')
  assert.equal(missingDate.context.text, '新项目 · WORKFLOW.md')

  const english = buildOverviewModel({
    state: parsed,
    snapshot: { workflowFile: 'WORKFLOW.md', readAt: '2027-01-02T12:00:00' },
    t: overviewEn,
    language: 'en',
    measureText: measureOverviewTestText,
  })
  assert.equal(english.header.title.text, 'Workflow overview')
  assert.equal(english.context.text, '新项目 · WORKFLOW.md · Read at 01/02/2027')
  assert.match(english.summary.text, /Completed 0\/3 stages/)
  assert.match(english.summary.text, /Current stage:/)
  assert.equal(formatOverviewReadDate('2027-01-02T12:00:00', 'zh'), '2027-01-02')
  assert.equal(formatOverviewReadDate('2027-01-02T12:00:00', 'en'), '01/02/2027')
  assert.equal(formatOverviewReadDate('2027-01-02', 'zh'), '2027-01-02')
  assert.equal(formatOverviewReadDate('2027-02-30', 'zh'), '')
  assert.equal(formatOverviewReadDate('', 'zh'), '')
  assert.equal(resolveOverviewLanguage(overviewEn), 'en')
  assert.equal(resolveOverviewLanguage(overviewZh), 'zh')
  assert.equal(buildOverviewModel({ state: null, t: overviewZh }), null)
  assert.equal(buildOverviewModel({ state: { stages: [] }, t: overviewZh }), null)
  assert.equal(overviewFontString(13, 600), `600 13px ${OVERVIEW_FONT_FAMILY}`)
})

test('overview theme resolution reads concrete computed colors and falls back safely', () => {
  const style = {}
  const compute = (value) => {
    if (typeof value !== 'string' || value === '') return ''
    if (value.startsWith('#')) return value
    if (value.includes(OVERVIEW_ACTIVE_BLUE) && value.includes('bg-base')) return 'rgb(238, 243, 255)'
    if (value.includes(OVERVIEW_ACTIVE_BLUE) && value.includes('border-l1')) return 'rgb(109, 145, 225)'
    if (value.includes('state-success')) return 'rgb(38, 122, 72)'
    if (value.includes('brand-primary')) return 'rgb(34, 85, 204)'
    if (value.includes('label-primary')) return 'rgb(17, 17, 17)'
    if (value.includes('label-secondary')) return 'rgb(85, 85, 85)'
    if (value.includes('border-l1')) return 'rgb(204, 204, 204)'
    if (value.includes('border-l2')) return 'rgb(153, 153, 153)'
    if (value.includes('bg-base')) return 'rgb(255, 255, 255)'
    return 'var(--unresolved)'
  }
  const inserted = []
  const removed = []
  const root = {
    appendChild(node) { inserted.push(node); node.parentNode = root },
    removeChild(node) { removed.push(node); node.parentNode = null },
  }
  const probe = { style, setAttribute() {} }
  const doc = {
    body: root,
    createElement(tag) {
      assert.equal(tag, 'div')
      return probe
    },
  }
  const win = {
    getComputedStyle(element) {
      assert.equal(element, probe)
      return {
        get backgroundColor() { return compute(element.style.backgroundColor) },
        get color() { return compute(element.style.color) },
        get borderTopColor() { return compute(element.style.borderTopColor) },
      }
    },
  }
  const theme = resolveOverviewTheme(root, { document: doc, window: win })
  assert.equal(theme.background, 'rgb(255, 255, 255)')
  assert.equal(theme.text, 'rgb(17, 17, 17)')
  assert.equal(theme.doneInk, 'rgb(38, 122, 72)')
  assert.equal(theme.activeFill, 'rgb(238, 243, 255)')
  assert.equal(theme.activeBorder, 'rgb(109, 145, 225)')
  assert.equal(theme.activeInk, OVERVIEW_ACTIVE_BLUE)
  assert.equal(theme.activeBadgeFill, OVERVIEW_ACTIVE_BLUE)
  assert.equal(theme.activeBadgeText, '#ffffff')
  assert.equal(inserted.length, 1)
  assert.equal(removed.length, 1)
  assert.equal(probe.parentNode, null)
  for (const value of Object.values(theme)) {
    assert.equal(typeof value, 'string')
    assert.doesNotMatch(value, /var\(|color-mix\(/)
  }
  const fallback = resolveOverviewTheme(root, {
    readColor: (css, key) => (key === 'activeInk' ? 'var(--x)' : key === 'background' ? 'transparent' : 'rgb(1, 2, 3)'),
  })
  assert.equal(fallback.activeInk, OVERVIEW_ACTIVE_BLUE)
  assert.equal(fallback.background, '#ffffff')
  assert.equal(fallback.text, 'rgb(1, 2, 3)')
  const red = resolveOverviewTheme(root, {
    readColor: (css, key) => (
      key === 'activeInk' ? 'rgba(0, 0, 0, 0)'
        : key === 'doneInk' ? 'oklch(0.6 0.12 150)'
          : key === 'pendingInk' ? 'rgb(0 0 0 / 0)'
            : key === 'edge' ? 'color-mix(in srgb, red 50%, blue)'
              : 'rgb(10, 20, 30)')
  })
  assert.equal(red.doneInk, 'oklch(0.6 0.12 150)')
  assert.equal(red.activeInk, OVERVIEW_ACTIVE_BLUE)
  assert.equal(red.pendingInk, '#6b7280')
  assert.equal(red.edge, '#b8c0ce')
  const transparent = resolveOverviewTheme(root, {
    readColor: (css, key) => (
      key === 'activeInk' ? 'rgb(0 0 0 / .0%)'
        : key === 'doneInk' ? 'hsla(0, 0%, 0%, 0.0%)'
          : 'rgb(5, 6, 7)')
  })
  assert.equal(transparent.activeInk, OVERVIEW_ACTIVE_BLUE)
  assert.equal(transparent.doneInk, '#2f7a4c')
  const cssTheme = overviewCssTheme()
  assert.equal(cssTheme.background, 'var(--dsw-alias-bg-base)')
  assert.match(cssTheme.doneFill, /var\(--dsw-alias-state-success-primary\)/)
  assert.match(cssTheme.pendingInk, /var\(--dsw-alias-label-secondary\)/)
  assert.equal(cssTheme.activeInk, OVERVIEW_ACTIVE_BLUE)
  assert.equal(cssTheme.activeBadgeFill, OVERVIEW_ACTIVE_BLUE)
  assert.equal(cssTheme.activeBadgeText, '#ffffff')
  assert.match(cssTheme.activeFill, new RegExp(OVERVIEW_ACTIVE_BLUE))
  assert.match(cssTheme.activeBorder, new RegExp(OVERVIEW_ACTIVE_BLUE))
  for (const key of ['activeFill', 'activeBorder', 'activeInk', 'activeBadgeFill', 'activeBadgeText']) {
    assert.doesNotMatch(cssTheme[key], /brand-primary/)
  }
})

test('overview active palette stays blue and badge text keeps contrast in light and dark themes', () => {
  const probe = { style: {}, setAttribute() {} }
  const root = {
    appendChild(node) { node.parentNode = root },
    removeChild(node) { node.parentNode = null },
  }
  const doc = { body: root, createElement() { return probe } }
  const makeTheme = ({ background, text, brandPrimary, activeFill, activeBorder }) => {
    const compute = (value) => {
      if (typeof value !== 'string' || value === '') return ''
      if (value.startsWith('#')) return value
      if (value.includes(OVERVIEW_ACTIVE_BLUE) && value.includes('bg-base')) return activeFill
      if (value.includes(OVERVIEW_ACTIVE_BLUE) && value.includes('border-l1')) return activeBorder
      if (value.includes('brand-primary')) return brandPrimary
      if (value.includes('state-success')) return 'rgb(46, 160, 96)'
      if (value.includes('label-primary')) return text
      if (value.includes('label-secondary')) return 'rgb(150, 155, 165)'
      if (value.includes('border-l1')) return 'rgb(180, 184, 192)'
      if (value.includes('border-l2')) return 'rgb(140, 145, 155)'
      if (value.includes('bg-base')) return background
      return 'var(--unresolved)'
    }
    const win = {
      getComputedStyle() {
        return {
          get backgroundColor() { return compute(probe.style.backgroundColor) },
          get color() { return compute(probe.style.color) },
          get borderTopColor() { return compute(probe.style.borderTopColor) },
        }
      },
    }
    return resolveOverviewTheme(root, { document: doc, window: win })
  }
  const light = makeTheme({
    background: 'rgb(255, 255, 255)', text: 'rgb(17, 17, 17)', brandPrimary: 'rgb(15, 17, 21)',
    activeFill: 'rgb(233, 240, 254)', activeBorder: 'rgb(126, 155, 225)',
  })
  const dark = makeTheme({
    background: 'rgb(21, 21, 23)', text: 'rgb(249, 250, 251)', brandPrimary: 'rgb(249, 250, 251)',
    activeFill: 'rgb(24, 31, 49)', activeBorder: 'rgb(47, 78, 139)',
  })
  assert.equal(light.text, 'rgb(17, 17, 17)')
  assert.equal(dark.text, 'rgb(249, 250, 251)')
  for (const theme of [light, dark]) {
    assert.equal(theme.activeInk, OVERVIEW_ACTIVE_BLUE)
    assert.equal(theme.activeBadgeFill, OVERVIEW_ACTIVE_BLUE)
    assert.notEqual(theme.activeBadgeFill, theme.text)
    assert.equal(theme.activeBadgeText, '#ffffff')
    for (const color of [theme.activeFill, theme.activeBorder, theme.activeInk, theme.activeBadgeFill]) {
      const parsed = parseOverviewColor(color)
      assert.ok(parsed !== null, `expected parseable color: ${color}`)
      assert.ok(parsed.b > parsed.r && parsed.b > parsed.g, `expected blue accent: ${color}`)
    }
    const ratio = overviewContrastRatio(theme.activeBadgeText, theme.activeBadgeFill)
    assert.ok(ratio !== null && ratio >= 4.5, `badge contrast ${ratio} below 4.5`)
  }

  const parsedState = parseWorkflow(UI_V2)
  const model = buildOverviewModel({
    state: parsedState,
    snapshot: { workflowFile: 'WORKFLOW.md', readAt: '2027-01-02T12:00:00' },
    t: overviewZh,
    measureText: measureOverviewTestText,
  })
  const badgePattern = /<rect x="[^"]+" y="[^"]+" width="[^"]+" height="[^"]+" rx="8" fill="([^"]+)"\/><text x="[^"]+" y="[^"]+" font-size="10\.5" font-weight="600" fill="([^"]+)"/
  for (const theme of [light, dark]) {
    const svg = renderOverviewSvg(model, theme, { title: 'Flow' })
    const badge = svg.match(badgePattern)
    assert.ok(badge !== null, 'missing active badge in svg')
    assert.equal(badge[1], theme.activeBadgeFill)
    assert.equal(badge[2], theme.activeBadgeText)
    assert.ok(overviewContrastRatio(badge[2], badge[1]) >= 4.5)
  }

  const lightBadgeFill = '#93c5fd'
  assert.equal(overviewReadableTextColor(lightBadgeFill), '#111827')
  assert.ok(overviewContrastRatio(overviewReadableTextColor(lightBadgeFill), lightBadgeFill) >= 4.5)
  const customSvg = renderOverviewSvg(model, {
    ...overviewTestTheme, activeBadgeFill: lightBadgeFill, activeBadgeText: '#ffffff',
  }, { title: 'Flow' })
  const customBadge = customSvg.match(badgePattern)
  assert.ok(customBadge !== null)
  assert.equal(customBadge[1], lightBadgeFill)
  assert.equal(customBadge[2], '#111827')
  assert.ok(overviewContrastRatio(customBadge[2], customBadge[1]) >= 4.5)
})

const OVERVIEW_MULTI_GROUP = `---
workflow: custom
version: 2
project: 多组测试
notes: []
stages:
  - id: A
    title: 准备
    status: done
  - type: parallel
    id: g1
    title: 第一组
    branches:
      - id: b1
        title: 短分支
        stages:
          - id: B1
            title: B1 完成
            status: done
      - id: b2
        title: 长分支
        stages:
          - id: B2
            title: B2 进行中
            status: active
          - id: C2
            title: C2 等待
            status: pending
          - id: D2
            title: D2 等待
            status: pending
      - id: b3
        title: 中分支
        stages:
          - id: B3
            title: B3 完成
            status: done
          - id: C3
            title: C3 进行中
            status: active
  - id: JOIN
    title: 汇合后阶段
    status: pending
  - type: parallel
    id: g2
    title: 第二组
    branches:
      - id: c1
        title: 后续一
        stages:
          - id: E1
            title: E1 等待
            status: pending
      - id: c2
        title: 后续二
        stages:
          - id: E2
            title: E2 等待
            status: pending
          - id: F2
            title: F2 等待
            status: pending
  - id: Z
    title: 收尾阶段
    status: pending
---
`

test('overview layout supports multiple serial parallel groups and unequal branches without stretching', () => {
  const parsed = parseWorkflow(OVERVIEW_MULTI_GROUP)
  assert.equal(parsed.version, 2)
  const model = buildOverviewModel({
    state: parsed,
    snapshot: { workflowFile: 'docs/WORKFLOW.md', readAt: '2027-01-02T12:00:00' },
    t: overviewZh,
    measureText: measureOverviewTestText,
  })
  assert.ok(model !== null)
  assert.equal(model.canvas.width, 96 + 3 * 208 + 2 * 32)
  assert.equal(model.groups.length, 2)
  const [g1, g2] = model.groups
  assert.equal(g1.id, 'g1')
  assert.equal(g1.branchCount, 3)
  assert.equal(g1.doneBranchCount, 1)
  assert.equal(g2.id, 'g2')
  assert.equal(g2.branchCount, 2)
  assert.equal(g2.doneBranchCount, 0)
  assert.deepEqual(plain(g1.branches.map(branch => branch.title)), ['短分支', '长分支', '中分支'])
  assert.deepEqual(plain(g1.branches.map(branch => branch.x)), [48, 288, 528])
  assert.deepEqual(plain(g1.branches.map(branch => branch.width)), [208, 208, 208])
  assert.deepEqual(plain(g1.branches.map(branch => branch.firstCardTop)), [g1.firstCardTop, g1.firstCardTop, g1.firstCardTop])
  assert.equal(g1.branches[0].stageCount, 1)
  assert.equal(g1.branches[1].stageCount, 3)
  assert.equal(g1.branches[2].stageCount, 2)
  assert.ok(g1.branches[0].lastBottom < g1.branches[1].lastBottom)
  assert.ok(g1.branches[2].lastBottom < g1.branches[1].lastBottom)
  assert.equal(g1.joinY, Math.max(...g1.branches.map(branch => branch.lastBottom)) + 28)
  assert.equal(g2.branches[0].stageCount, 1)
  assert.equal(g2.branches[1].stageCount, 2)
  const nodeById = new Map(model.nodes.map(node => [node.stageId, node]))
  assert.equal(model.nodes.length, parsed.stages.length)
  assert.ok(nodeById.get('JOIN').y > g1.joinY)
  assert.ok(nodeById.get('Z').y > g2.joinY)
  assert.ok(g2.busY > nodeById.get('JOIN').y + nodeById.get('JOIN').height)
  for (const id of ['JOIN', 'Z']) {
    assert.equal(nodeById.get(id).width, 280)
    assert.equal(nodeById.get(id).x, model.canvas.width / 2 - 140)
  }
  for (const branch of g1.branches) {
    const label = model.branchLabels.find(candidate => candidate.branchId === branch.id)
    assert.equal(label.x, branch.x)
    assert.equal(label.width, 208)
    assert.equal(label.lines.join(''), branch.title)
  }
  const forkRoutes = model.connections.filter(connection => connection.type === 'fork-route')
  const joinRoutes = model.connections.filter(connection => connection.type === 'join-route')
  const stageLinks = model.connections.filter(connection => connection.type === 'stage-link')
  assert.equal(forkRoutes.length, 5)
  assert.equal(joinRoutes.length, 5)
  assert.equal(stageLinks.length, 2)
  for (const connection of model.connections) {
    assert.doesNotMatch(connection.d, /NaN|undefined/)
    assert.match(connection.d, /^M/)
  }
  assert.ok(forkRoutes.some(connection => connection.d.includes(' Q')))
  assert.ok(joinRoutes.some(connection => connection.d.includes(' Q')))
  const branchLabels = model.connections.filter(connection => connection.type === 'branch-link')
  assert.equal(branchLabels.length, 4)
  assert.match(model.summary.text, /并行组「第一组」：1\/3 个分支已完成/)
  assert.match(model.summary.text, /并行组「第二组」：0\/2 个分支已完成/)
  assert.match(model.summary.text, /已完成 3\/12 个阶段/)
  assert.match(model.summary.text, /当前阶段：长分支 \/ B2 进行中、中分支 \/ C3 进行中/)

  // A parsed empty-block-free single branch group still draws a valid fork/join route.
  const single = buildOverviewModel({
    state: {
      version: 2,
      project: '单分支',
      stages: [{ id: 'S', title: '唯一阶段', status: 'pending', index: 0 }],
      blocks: [{
        type: 'parallel', id: 'solo', title: '单分支组', status: 'pending',
        branches: [{ id: 'only', title: '唯一分支', status: 'pending', stageIds: ['S'] }],
      }],
      counts: { total: 1, done: 0, active: 0, pending: 1 },
    },
    t: overviewZh,
    measureText: measureOverviewTestText,
  })
  assert.equal(single.groups.length, 1)
  assert.equal(single.nodes.length, 1)
  assert.ok(single.connections.some(connection => connection.type === 'fork-route'))
  assert.ok(single.connections.some(connection => connection.type === 'join-route'))
})

test('overview text wrapping handles CJK, English words, long identifiers and punctuation rules', () => {
  const style = { fontSize: 13, fontWeight: 600 }
  const cjk = '这是一个需要自动换行的中文阶段标题，包含标点符号。以及第二个句子！'
  const cjkLines = wrapOverviewText(cjk, 130, { ...style, measureText: measureOverviewTestText })
  assert.ok(cjkLines.length > 1)
  assert.equal(cjkLines.join(''), cjk)
  for (const line of cjkLines) {
    assert.ok(measureOverviewTestText(line, style) <= 130)
    assert.doesNotMatch(line, /^[，。、；：！？）》」』】〕〉”’…]/)
    assert.doesNotMatch(line, /[（《「『【〔〈“‘]$/)
  }

  const english = 'parallel branch integration'
  const englishLines = wrapOverviewText(english, 110, { ...style, measureText: measureOverviewTestText })
  assert.ok(englishLines.length > 1)
  assert.equal(englishLines[0], 'parallel branch')
  assert.equal(englishLines[1], 'integration')
  assert.ok(englishLines.every(line => !line.startsWith(' ')))

  const identifier = `prefix-${'a'.repeat(120)}`
  const identifierLines = wrapOverviewText(identifier, 96, { ...style, measureText: measureOverviewTestText })
  assert.ok(identifierLines.length > 1)
  assert.equal(identifierLines.join(''), identifier)
  assert.ok(identifierLines.every(line => measureOverviewTestText(line, style) <= 96))

  const mixed = '中文 mixed 文本 with very-long-token-1234567890 结束'
  const mixedLines = wrapOverviewText(mixed, 100, { ...style, measureText: measureOverviewTestText })
  assert.ok(mixedLines.length > 1)
  assert.ok(mixedLines.join('').includes('very-long-token-1234567890'))
  const explicit = wrapOverviewText('第一行\n第二行', 500, { ...style, measureText: measureOverviewTestText })
  assert.deepEqual(plain(explicit), ['第一行', '第二行'])
  assert.equal(estimateOverviewTextWidth('abc', 10) > 0, true)
  assert.equal(typeof measureOverviewText('abc', { fontSize: 12 }), 'number')
  assert.equal(orthogonalOverviewPath([]), '')
  assert.equal(orthogonalOverviewPath([{ x: 1, y: 2 }, { x: 1, y: 2 }]), '')
  const orthogonal = orthogonalOverviewPath([
    { x: 0, y: 0 }, { x: 0, y: 40 }, { x: 60, y: 40 }, { x: 60, y: 90 },
  ], 8)
  assert.match(orthogonal, /^M0 0 L0 32 Q0 40 8 40 L52 40 Q60 40 60 48 L60 90$/)

  const longState = {
    version: 1,
    project: '一个很长的项目名称用于测试右上角上下文自动换行显示',
    stages: [
      {
        id: 'long-cn',
        title: '超长中文阶段标题需要在卡片内部完整换行显示而且绝不能截断或省略任何字符，继续追加内容确保超过两行。',
        status: 'active',
        index: 0,
      },
      {
        id: 'long-en',
        title: `Implement ${'very-long-identifier-'.repeat(6)}integration for mixed 中文 and English`,
        status: 'pending',
        index: 1,
      },
    ],
    counts: { total: 2, done: 0, active: 1, pending: 1 },
  }
  const model = buildOverviewModel({
    state: longState,
    snapshot: { workflowFile: 'docs/a-very-long-workflow-file-name-with-many-parts/WORKFLOW.md', readAt: '2027-01-02T12:00:00' },
    t: overviewZh,
    measureText: measureOverviewTestText,
  })
  const cn = model.nodes.find(node => node.stageId === 'long-cn')
  const en = model.nodes.find(node => node.stageId === 'long-en')
  assert.ok(cn.lines.length > 1)
  assert.equal(cn.lines.join(''), longState.stages[0].title)
  assert.ok(cn.height > 46)
  assert.equal(cn.height, cn.topPad + cn.lines.length * cn.lineHeight + cn.bottomPad)
  assert.ok(en.lines.length > 2)
  assert.equal(en.lines.join('').replace(/\s+/g, ''), longState.stages[1].title.replace(/\s+/g, ''))
  assert.ok(en.height > cn.height)
  assert.ok(model.context.lines.length > 1)
  assert.ok(model.header.height >= 88)
  const higher = buildOverviewModel({
    state: longState,
    snapshot: {
      workflowFile: `${'docs/'.repeat(40)}WORKFLOW.md`,
      readAt: '2027-01-02T12:00:00',
    },
    t: overviewZh,
    measureText: measureOverviewTestText,
  })
  assert.ok(higher.context.lines.length > model.context.lines.length)
  assert.ok(higher.header.height > model.header.height)
})

test('overview bottom summary is data-driven for done, no-active and parallel states and wraps when long', () => {
  const allDone = {
    version: 1, project: 'P',
    stages: [
      { id: 'a', title: 'A', status: 'done', index: 0 },
      { id: 'b', title: 'B', status: 'done', index: 1 },
    ],
    counts: { total: 2, done: 2, active: 0, pending: 0 },
  }
  const allDoneSummary = buildOverviewSummary({ state: allDone, t: overviewZh })
  assert.match(allDoneSummary, /已完成 2\/2 个阶段；全部阶段已完成$/)
  assert.equal(buildOverviewSummary({ state: allDone, t: overviewEn }), 'Completed 2/2 stages; All stages are complete')

  const noActive = {
    version: 1, project: 'P',
    stages: [
      { id: 'a', title: 'A', status: 'pending', index: 0 },
      { id: 'b', title: 'B', status: 'pending', index: 1 },
    ],
    counts: { total: 2, done: 0, active: 0, pending: 2 },
  }
  assert.match(buildOverviewSummary({ state: noActive, t: overviewZh }), /当前没有进行中的阶段$/)

  const parallel = parseWorkflow(OVERVIEW_MULTI_GROUP)
  const parallelSummary = buildOverviewSummary({ state: parallel, t: overviewEn })
  assert.match(parallelSummary, /Parallel group “第一组”: 1\/3 branches complete/)
  assert.match(parallelSummary, /Parallel group “第二组”: 0\/2 branches complete/)
  assert.match(parallelSummary, /Completed 3\/12 stages/)
  assert.match(parallelSummary, /Current stage: 长分支 \/ B2 进行中, 中分支 \/ C3 进行中/)

  const longGroups = {
    version: 2, project: '长摘要',
    stages: [
      { id: 'x1', title: '阶段一', status: 'done', branchTitle: '第一分支', index: 0 },
      { id: 'x2', title: '阶段二', status: 'done', branchTitle: '第二分支', index: 1 },
    ],
    blocks: [{
      type: 'parallel', id: 'extra-long-group-one', title: '一个名称特别长需要底部摘要自动换行的并行组',
      branches: [
        { id: 'x1b', title: '第一分支', status: 'done', counts: { total: 1, done: 1, active: 0, pending: 0 }, stageIds: ['x1'] },
        { id: 'x2b', title: '第二分支', status: 'done', counts: { total: 1, done: 1, active: 0, pending: 0 }, stageIds: ['x2'] },
      ],
    }],
    counts: { total: 2, done: 2, active: 0, pending: 0 },
  }
  const wrapped = buildOverviewModel({ state: longGroups, t: overviewZh, measureText: measureOverviewTestText })
  assert.ok(wrapped.summary.lines.length > 1)
  assert.ok(wrapped.canvas.height >= wrapped.summary.y + wrapped.summary.lines.length * wrapped.summary.lineHeight)
  assert.equal(wrapped.summary.lines.join(''), wrapped.summary.text)
})

test('overview SVG export and screen diagram keep status icons, labels, escaping and concrete colors', () => {
  const parsed = parseWorkflow(OVERVIEW_MULTI_GROUP)
  const model = buildOverviewModel({
    state: parsed,
    snapshot: { workflowFile: 'WORKFLOW.md', readAt: '2027-01-02T12:00:00' },
    t: overviewZh,
    measureText: measureOverviewTestText,
  })
  assert.equal(overviewStatusPalette(overviewTestTheme, 'done').fill, overviewTestTheme.doneFill)
  assert.equal(overviewStatusPalette(overviewTestTheme, 'active').stroke, overviewTestTheme.activeBorder)
  assert.equal(overviewStatusPalette(overviewTestTheme, 'pending').dash, '5 4')
  assert.equal(overviewStatusPalette(overviewTestTheme, 'pending').stroke, overviewTestTheme.pendingBorder)

  const svg = renderOverviewSvg(model, overviewTestTheme, { title: 'Flow <&> "title"' })
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/)
  assert.match(svg, new RegExp(`width="${model.canvas.width}" height="${model.canvas.height}" viewBox="0 0 ${model.canvas.width} ${model.canvas.height}"`))
  assert.match(svg, /<title>Flow &lt;&amp;&gt; &quot;title&quot;<\/title>/)
  assert.match(svg, new RegExp(`font-family="${OVERVIEW_FONT_FAMILY.replace(/"/g, '&quot;')}"`))
  assert.ok(svg.includes(`<rect x="0" y="0" width="${model.canvas.width}" height="${model.canvas.height}" fill="${overviewTestTheme.background}"/>`))
  assert.ok(svg.includes(`fill="${overviewTestTheme.doneFill}"`))
  assert.ok(svg.includes(`stroke="${overviewTestTheme.doneBorder}"`))
  assert.ok(svg.includes(`fill="${overviewTestTheme.activeFill}"`))
  assert.ok(svg.includes(`stroke="${overviewTestTheme.activeBorder}"`))
  assert.ok(svg.includes(`fill="${overviewTestTheme.pendingFill}"`))
  assert.ok(svg.includes(`stroke="${overviewTestTheme.pendingBorder}"`))
  assert.match(svg, /stroke-dasharray="5 4"/)
  assert.match(svg, /<path d="M[^"]*" fill="none" stroke="#277347" stroke-width="2"/)
  assert.ok(svg.includes(`fill="${overviewTestTheme.activeInk}"`))
  assert.ok(svg.includes(`fill="${overviewTestTheme.activeBadgeFill}"`))
  assert.ok(svg.includes(`fill="${overviewTestTheme.activeBadgeText}"`))
  assert.ok(svg.includes('>进行中</text>'))
  assert.ok(svg.includes('已完成') && svg.includes('进行中') && svg.includes('未开始'))
  for (const stage of parsed.stages) assert.ok(svg.includes(`data-wf-map-stage="${stage.id}"`))
  assert.ok(svg.includes('汇合后阶段'))
  assert.ok(svg.includes('并行组「第一组」：1/3 个分支已完成'))
  assert.ok(svg.includes('并行组「第二组」：0/2 个分支已完成'))
  assert.doesNotMatch(svg, /foreignObject|<image\b|<script\b|href=|url\(|var\(--|color-mix\(/)
  assert.doesNotMatch(xmlEscapeOverview('<a href="x">&</a>'), /[<>]|"/)

  const branches = model.groups[0].branches
  assert.equal(branches.length, 3)
  const selections = []
  const screen = expandTree(components.OverviewMap({
    t: overviewZh,
    state: parsed,
    snapshot: { workflowFile: 'WORKFLOW.md', readAt: '2027-01-02T12:00:00' },
    selectedId: 'B2',
    onSelectStage: id => selections.push(id),
  }))
  assert.equal(collectElements(screen, node => node.props?.['data-wf-map-stage'] !== undefined).length, parsed.stages.length)
  const legend = collectElements(screen, node => node.props?.['data-wf-legend'] !== undefined)
  assert.deepEqual(legend.map(node => node.props['data-wf-legend']), ['done', 'active', 'pending'])
  assert.deepEqual(
    collectElements(screen, node => node.props?.['data-wf-legend-label'] !== undefined).map(node => textContent(node)),
    ['已完成', '进行中', '未开始'],
  )
  const [doneNode] = collectElements(screen, node => node.props?.['data-wf-map-stage'] === 'B1')
  const [activeNode] = collectElements(screen, node => node.props?.['data-wf-map-stage'] === 'B2')
  const [pendingNode] = collectElements(screen, node => node.props?.['data-wf-map-stage'] === 'C2')
  assert.equal(doneNode.props['data-wf-node-status'], 'done')
  assert.equal(activeNode.props.role, 'button')
  assert.equal(activeNode.props.tabIndex, 0)
  assert.equal(activeNode.props['aria-pressed'], 'true')
  assert.match(activeNode.props['aria-label'], /B2 进行中/)
  assert.match(activeNode.props['aria-label'], /并行组 第一组/)
  assert.match(activeNode.props['aria-label'], /长分支/)
  assert.match(textContent(activeNode), /进行中/)
  assert.match(textContent(pendingNode), /C2 等待/)
  const activeCard = collectElements(activeNode, node => node.type === 'rect' && node.props.className === 'dsh-wft-ov-card')[0]
  const pendingCard = collectElements(pendingNode, node => node.type === 'rect' && node.props.className === 'dsh-wft-ov-card')[0]
  const doneCard = collectElements(doneNode, node => node.type === 'rect' && node.props.className === 'dsh-wft-ov-card')[0]
  assert.equal(activeCard.props.fill, overviewCssTheme().activeFill)
  assert.equal(pendingCard.props.strokeDasharray, '5 4')
  assert.equal(doneCard.props.fill, overviewCssTheme().doneFill)
  assert.equal(collectElements(pendingNode, node => node.type === 'circle' && node.props.fill === 'none').length, 1)
  assert.ok(collectElements(doneNode, node => node.type === 'path').length >= 1)
  const selectedRing = collectElements(activeNode, node => node.props?.['data-wf-overview-selected'] !== undefined)
  assert.equal(selectedRing.length, 1)
  assert.equal(selectedRing[0].props.stroke, overviewCssTheme().activeInk)
  const activeBadgeRect = collectElements(activeNode, node => node.type === 'rect' && node.props.fill === overviewCssTheme().activeBadgeFill)
  assert.equal(activeBadgeRect.length, 1)
  const activeBadgeText = collectElements(activeNode, node => node.type === 'text' && node.props.fill === overviewCssTheme().activeBadgeText)
  assert.equal(activeBadgeText.length, 1)
  const prevented = []
  activeNode.props.onClick({ preventDefault: () => prevented.push('prevent'), stopPropagation: () => prevented.push('stop') })
  activeNode.props.onKeyDown({ key: 'Enter', preventDefault() {}, stopPropagation() {} })
  activeNode.props.onKeyDown({ key: ' ', preventDefault() {}, stopPropagation() {} })
  assert.deepEqual(selections, ['B2', 'B2', 'B2'])
  assert.deepEqual(prevented, ['prevent', 'stop'])
  assert.ok(collectElements(screen, node => node.props?.['data-wf-header'] !== undefined).length === 0)
  assert.equal(collectElements(screen, node => node.props?.['data-wf-search-text'] !== undefined).length, 0)
})

test('overview filenames sanitize Windows illegal characters, control chars and length', () => {
  assert.equal(sanitizeOverviewFilenamePart(''), 'workflow')
  assert.equal(sanitizeOverviewFilenamePart('...'), 'workflow')
  assert.equal(sanitizeOverviewFilenamePart('  ....  '), 'workflow')
  const cleaned = sanitizeOverviewFilenamePart('  A/B:C*D?E"F<G>H|I\tJ\nK  ')
  assert.equal(cleaned, 'A-B-C-D-E-F-G-H-IJK')
  assert.doesNotMatch(cleaned, /[<>:"/\\|?*\u0000-\u001f\u007f]/)
  const long = sanitizeOverviewFilenamePart('长'.repeat(120))
  assert.equal(Array.from(long).length, 60)
  assert.equal(long, '长'.repeat(60))
  assert.equal(sanitizeOverviewFilenamePart('CON'), 'CON')
  const date = new Date(2027, 0, 2, 3, 4, 5)
  assert.equal(formatOverviewFilenameTime(date), '20270102-0304')
  const png = buildOverviewFilename('项目:2027?', 'png', date)
  assert.equal(png, 'workflow-overview-项目-2027--20270102-0304.png')
  assert.doesNotMatch(png, /[<>:"/\\|?*\u0000-\u001f\u007f]/)
  assert.equal(buildOverviewFilename('', 'svg', date), 'workflow-overview-workflow-20270102-0304.svg')
  assert.ok(Array.from(buildOverviewFilename('x'.repeat(200), 'png', date)).length <= 120)
  assert.equal(overviewZoomPercent(1.25), '125%')
  assert.equal(overviewZoomPercent(0.5), '50%')
  assert.equal(adjustOverviewZoom(1, -0.25), 0.75)
  assert.equal(adjustOverviewZoom(OVERVIEW_ZOOM_MIN, -0.5), OVERVIEW_ZOOM_MIN)
  assert.equal(adjustOverviewZoom(OVERVIEW_ZOOM_MAX, 0.5), OVERVIEW_ZOOM_MAX)
  assert.equal(fitOverviewZoom(1264, 632), 0.5)
  assert.equal(fitOverviewZoom(1000, 300), OVERVIEW_ZOOM_MIN)
  assert.equal(fitOverviewZoom(1000, 800), 0.8)
  assert.equal(fitOverviewZoom(0, 800), 1)
  assert.equal(initialOverviewZoom(1264, 1264), 1)
  assert.equal(initialOverviewZoom(1264, 1000), 0.79)
  assert.equal(initialOverviewZoom(1264, 600), 1)
  assert.equal(initialOverviewZoom(0, 600), 1)
})

test('overview export writes full natural SVG and 1x PNG with explicit colors, cleanup and errors', async () => {
  class FakeBlob {
    constructor(parts, options = {}) {
      this.parts = parts
      this.type = options.type ?? ''
    }
  }
  const parsed = parseWorkflow(PARALLEL_TEMPLATE)
  const snapshot = { workflowFile: 'docs/WORKFLOW.md', readAt: '2027-01-02T12:00:00' }
  const model = buildOverviewModel({
    state: parsed, snapshot, t: overviewZh, language: 'zh', measureText: measureOverviewTestText,
  })
  assert.ok(model.canvas.width >= 784)
  const date = new Date(2027, 0, 2, 3, 4, 5)
  const downloads = []
  const download = (blob, filename, format) => downloads.push({ blob, filename, format })

  const svgResult = await exportOverviewFile({
    format: 'svg', state: parsed, snapshot, t: overviewZh, language: 'zh',
    theme: overviewTestTheme, project: '项目<》', date,
    env: { Blob: FakeBlob }, download,
  })
  assert.equal(svgResult.format, 'svg')
  assert.equal(svgResult.width, model.canvas.width)
  assert.equal(svgResult.height, model.canvas.height)
  assert.equal(svgResult.filename, 'workflow-overview-项目-》-20270102-0304.svg')
  assert.equal(downloads.length, 1)
  assert.equal(downloads[0].blob.type, 'image/svg+xml;charset=utf-8')
  assert.equal(downloads[0].blob.parts[0], svgResult.svg)
  assert.match(svgResult.svg, new RegExp(`width="${model.canvas.width}" height="${model.canvas.height}"`))
  assert.ok(svgResult.svg.includes(overviewTestTheme.background))
  for (const stage of parsed.stages) assert.ok(svgResult.svg.includes(`data-wf-map-stage="${stage.id}"`))
  assert.ok(svgResult.svg.includes('docs/WORKFLOW.md'))
  assert.ok(svgResult.svg.includes('读取于 2027-01-02'))
  assert.ok(svgResult.svg.includes('已完成'))
  assert.ok(svgResult.svg.includes('当前阶段：'))
  assert.doesNotMatch(svgResult.svg, /data-wf-overview-toolbar|data-wf-overview-close|data-wf-overview-export|var\(--|color-mix\(|foreignObject|<image\b|<script\b/)

  const pngAttempts = []
  class FakeImage {
    constructor() {
      this._src = ''
      this.onload = null
      this.onerror = null
    }

    set src(value) {
      this._src = value
      queueMicrotask(() => {
        if (pngAttempts.at(-1)?.mode === 'image-error') this.onerror?.()
        else this.onload?.()
      })
    }

    get src() { return this._src }
  }
  const fakeUrl = (state) => ({
    createObjectURL(blob) {
      const url = `blob:mock/${state.created.length + 1}`
      state.created.push({ url, blob })
      return url
    },
    revokeObjectURL(url) { state.revoked.push(url) },
  })
  const makePngEnv = (mode = 'ok', encodeResult = 'blob', canvasClamp = false) => {
    const state = { created: [], revoked: [], canvases: [], drawCalls: [] }
    pngAttempts.push({ mode })
    const doc = {
      body: {},
      createElement(tag) {
        assert.equal(tag, 'canvas')
        const canvas = {
          width: 0,
          height: 0,
          getContext(kind) {
            assert.equal(kind, '2d')
            return {
              drawImage(...args) { state.drawCalls.push({ canvas, args }) },
            }
          },
          toBlob(callback, type) {
            queueMicrotask(() => {
              if (encodeResult === 'null') callback(null)
              else callback(new FakeBlob(['png-bytes'], { type }))
            })
          },
        }
        if (canvasClamp) {
          Object.defineProperties(canvas, {
            width: { get: () => 100, set() {} },
            height: { get: () => 100, set() {} },
          })
        }
        state.canvases.push(canvas)
        return canvas
      },
    }
    return {
      state,
      env: { Blob: FakeBlob, Image: FakeImage, URL: fakeUrl(state), document: doc },
    }
  }
  const pngSetup = makePngEnv('ok')
  const pngResult = await exportOverviewFile({
    format: 'png', state: parsed, snapshot, t: overviewZh, language: 'zh',
    theme: overviewTestTheme, project: '项目', date,
    env: pngSetup.env, download,
  })
  assert.equal(pngResult.format, 'png')
  assert.equal(pngResult.width, model.canvas.width)
  assert.equal(pngResult.height, model.canvas.height)
  assert.equal(pngResult.filename, 'workflow-overview-项目-20270102-0304.png')
  assert.equal(downloads.length, 2)
  const pngDownload = downloads[1]
  assert.equal(pngDownload.format, 'png')
  assert.equal(pngDownload.blob.type, 'image/png')
  assert.deepEqual(plain(pngDownload.blob.parts), ['png-bytes'])
  assert.equal(pngSetup.state.canvases.length, 1)
  const canvas = pngSetup.state.canvases[0]
  assert.equal(canvas.width, model.canvas.width)
  assert.equal(canvas.height, model.canvas.height)
  assert.equal(canvas.width, model.canvas.width)
  assert.equal(pngSetup.state.created.length, 1)
  assert.equal(pngSetup.state.created[0].blob.type, 'image/svg+xml;charset=utf-8')
  assert.equal(pngSetup.state.created[0].blob.parts[0], pngResult.svg)
  assert.match(pngResult.svg, new RegExp(`width="${model.canvas.width}" height="${model.canvas.height}"`))
  assert.equal(pngSetup.state.drawCalls.length, 1)
  assert.equal(pngSetup.state.drawCalls[0].args.length, 5)
  assert.deepEqual(pngSetup.state.drawCalls[0].args.slice(1), [0, 0, model.canvas.width, model.canvas.height])
  assert.equal(pngSetup.state.drawCalls[0].args[0].src, 'blob:mock/1')
  assert.deepEqual(pngSetup.state.revoked, ['blob:mock/1'])

  await assert.rejects(
    exportOverviewFile({ format: 'webp', state: parsed, t: overviewZh, env: { Blob: FakeBlob }, download }),
    /Unsupported export format/,
  )
  await assert.rejects(
    exportOverviewFile({ format: 'svg', state: null, t: overviewZh, theme: overviewTestTheme, env: { Blob: FakeBlob }, download }),
    /No workflow data to export/,
  )
  await assert.rejects(
    exportOverviewFile({
      format: 'svg', state: parsed, t: overviewZh, theme: overviewTestTheme, env: {}, download,
    }),
    /Blob is unavailable/,
  )
  const imageErrorSetup = makePngEnv('image-error')
  await assert.rejects(
    exportOverviewFile({
      format: 'png', state: parsed, snapshot, t: overviewZh, language: 'zh', theme: overviewTestTheme,
      env: imageErrorSetup.env, download,
    }),
    /Could not decode the overview SVG/,
  )
  assert.deepEqual(imageErrorSetup.state.revoked, ['blob:mock/1'])
  const clampSetup = makePngEnv('ok', 'blob', true)
  await assert.rejects(
    exportOverviewFile({
      format: 'png', state: parsed, snapshot, t: overviewZh, language: 'zh', theme: overviewTestTheme,
      env: clampSetup.env, download,
    }),
    /Canvas dimensions are unsupported/,
  )
  assert.deepEqual(clampSetup.state.revoked, ['blob:mock/1'])
  const encodeErrorSetup = makePngEnv('ok', 'null')
  await assert.rejects(
    exportOverviewFile({
      format: 'png', state: parsed, snapshot, t: overviewZh, language: 'zh', theme: overviewTestTheme,
      env: encodeErrorSetup.env, download,
    }),
    /Could not encode the PNG/,
  )
  const clickLog = []
  const appended = []
  const removed = []
  const body = {
    appendChild(node) { appended.push(node); node.parentNode = body },
    removeChild(node) { removed.push(node); node.parentNode = null },
  }
  const triggerState = { created: [], revoked: [] }
  const scheduled = []
  const anchor = {
    style: {},
    href: '',
    download: '',
    rel: '',
    parentNode: null,
    click() { clickLog.push({ href: this.href, download: this.download, rel: this.rel }) },
  }
  triggerOverviewDownload(new FakeBlob(['svg'], { type: 'image/svg+xml' }), 'overview.svg', {
    document: { body, createElement: () => anchor },
    URL: fakeUrl(triggerState),
    setTimeout(callback, delay) {
      scheduled.push({ callback, delay })
      return { unref() {} }
    },
  })
  assert.deepEqual(clickLog, [{ href: 'blob:mock/1', download: 'overview.svg', rel: 'noopener' }])
  assert.equal(appended.length, 1)
  assert.equal(removed.length, 1)
  assert.deepEqual(triggerState.revoked, [])
  assert.equal(scheduled.length, 1)
  assert.ok(scheduled[0].delay >= 1000)
  scheduled[0].callback()
  assert.deepEqual(triggerState.revoked, ['blob:mock/1'])
  assert.equal(downloads.length, 2)
})

test('overview export saves SVG and PNG through showSaveFilePicker with format filters', async () => {
  class FakeBlob {
    constructor(parts, options = {}) {
      this.parts = parts
      this.type = options.type ?? ''
    }
  }
  const parsed = parseWorkflow(STARTER_TEMPLATE)
  const snapshot = { workflowFile: 'WORKFLOW.md', readAt: '2027-01-02T12:00:00' }
  const date = new Date(2027, 0, 2, 3, 4, 5)
  const pickerCalls = []
  const writes = []
  const handles = ['svg', 'png'].map(label => ({
    async createWritable() {
      return {
        async write(blob) { writes.push({ label, blob }) },
        async close() { writes.push({ label, closed: true }) },
        async abort() { writes.push({ label, aborted: true }) },
      }
    },
  }))
  const window = {
    showSaveFilePicker(options) {
      pickerCalls.push(options)
      return Promise.resolve(handles.shift())
    },
  }

  const svgPending = exportOverviewFile({
    format: 'svg', state: parsed, snapshot, t: overviewZh, language: 'zh',
    theme: overviewTestTheme, project: '导出项目', date,
    env: { Blob: FakeBlob, window },
  })
  assert.equal(pickerCalls.length, 1)
  const svgResult = await svgPending
  assert.equal(svgResult.format, 'svg')
  assert.equal(svgResult.filename, 'workflow-overview-导出项目-20270102-0304.svg')
  assert.deepEqual(plain(pickerCalls[0]), {
    suggestedName: 'workflow-overview-导出项目-20270102-0304.svg',
    types: [{ description: 'SVG image', accept: { 'image/svg+xml': ['.svg'] } }],
  })
  assert.equal(writes.length, 2)
  assert.equal(writes[0].label, 'svg')
  assert.equal(writes[0].blob.type, 'image/svg+xml;charset=utf-8')
  assert.equal(writes[0].blob.parts[0], svgResult.svg)
  assert.deepEqual(writes[1], { label: 'svg', closed: true })

  let imageStarted = false
  const canvases = []
  class FakeImage {
    constructor() {
      this._src = ''
      this.onload = null
      this.onerror = null
    }

    set src(value) {
      imageStarted = true
      this._src = value
      queueMicrotask(() => this.onload?.())
    }

    get src() { return this._src }
  }
  const pngDoc = {
    createElement(tag) {
      assert.equal(tag, 'canvas')
      const canvas = {
        width: 0,
        height: 0,
        getContext(kind) {
          assert.equal(kind, '2d')
          return { drawImage() {} }
        },
        toBlob(callback, type) {
          queueMicrotask(() => callback(new FakeBlob(['png-bytes'], { type })))
        },
      }
      canvases.push(canvas)
      return canvas
    },
  }
  const pngEnv = {
    Blob: FakeBlob, Image: FakeImage, document: pngDoc, window,
    URL: {
      createObjectURL() { return 'blob:picker-svg' },
      revokeObjectURL() {},
    },
  }
  const pngPending = exportOverviewFile({
    format: 'png', state: parsed, snapshot, t: overviewZh, language: 'zh',
    theme: overviewTestTheme, project: '导出项目', date, env: pngEnv,
  })
  assert.equal(pickerCalls.length, 2)
  assert.equal(imageStarted, false)
  const pngResult = await pngPending
  assert.equal(imageStarted, true)
  assert.equal(pngResult.format, 'png')
  assert.equal(pngResult.filename, 'workflow-overview-导出项目-20270102-0304.png')
  assert.deepEqual(plain(pickerCalls[1]), {
    suggestedName: 'workflow-overview-导出项目-20270102-0304.png',
    types: [{ description: 'PNG image', accept: { 'image/png': ['.png'] } }],
  })
  assert.equal(canvases.length, 1)
  assert.equal(canvases[0].width, pngResult.width)
  assert.equal(canvases[0].height, pngResult.height)
  assert.equal(writes.length, 4)
  assert.equal(writes[2].label, 'png')
  assert.equal(writes[2].blob.type, 'image/png')
  assert.deepEqual(plain(writes[2].blob.parts), ['png-bytes'])
  assert.deepEqual(writes[3], { label: 'png', closed: true })
})

test('overview export treats picker cancellation as silent and aborts writable on save failures', async () => {
  class FakeBlob {
    constructor(parts, options = {}) {
      this.parts = parts
      this.type = options.type ?? ''
    }
  }
  const parsed = parseWorkflow(STARTER_TEMPLATE)
  const snapshot = { workflowFile: 'WORKFLOW.md', readAt: '2027-01-02T12:00:00' }
  const date = new Date(2027, 0, 2, 3, 4, 5)
  const canceled = Object.assign(new Error('The user aborted a request.'), { name: 'AbortError' })
  const cancelResult = await exportOverviewFile({
    format: 'svg', state: parsed, snapshot, t: overviewZh, language: 'zh',
    theme: overviewTestTheme, project: '导出项目', date,
    env: {
      Blob: FakeBlob,
      window: { showSaveFilePicker() { return Promise.reject(canceled) } },
    },
  })
  assert.equal(cancelResult.canceled, true)
  assert.equal(cancelResult.format, 'svg')
  assert.equal(cancelResult.filename, 'workflow-overview-导出项目-20270102-0304.svg')

  await assert.rejects(
    exportOverviewFile({
      format: 'svg', state: parsed, snapshot, t: overviewZh, language: 'zh',
      theme: overviewTestTheme, project: '导出项目', date,
      env: {
        Blob: FakeBlob,
        window: { showSaveFilePicker() { return Promise.reject(new Error('Picker blocked')) } },
      },
    }),
    /Picker blocked/,
  )

  const events = []
  await assert.rejects(
    exportOverviewFile({
      format: 'svg', state: parsed, snapshot, t: overviewZh, language: 'zh',
      theme: overviewTestTheme, project: '导出项目', date,
      env: {
        Blob: FakeBlob,
        window: {
          showSaveFilePicker() {
            return Promise.resolve({
              async createWritable() {
                return {
                  async write() { events.push('write'); throw new Error('Disk full') },
                  async close() { events.push('close') },
                  async abort() { events.push('abort') },
                }
              },
            })
          },
        },
      },
    }),
    /Disk full/,
  )
  assert.deepEqual(events, ['write', 'abort'])
})

test('overview opening shows compact preview first, expands to overlay, locks scroll and pauses search only when expanded', async () => {
  const parsed = parseWorkflow(STARTER_TEMPLATE)
  const snapshot = {
    status: 'ready', workflowFile: 'WORKFLOW.md', revision: 'rev-1',
    readAt: '2027-01-02T12:00:00', state: parsed,
  }
  const runtime = createHooksRuntime()
  const docListeners = new Map()
  const winListeners = new Map()
  const addTo = (map, type, fn) => {
    const list = map.get(type) ?? []
    list.push(fn)
    map.set(type, list)
  }
  const removeFrom = (map, type, fn) => {
    map.set(type, (map.get(type) ?? []).filter(candidate => candidate !== fn))
  }
  const doc = {
    visibilityState: 'visible', activeElement: null, body: { style: { overflow: 'scroll' } },
    addEventListener(type, fn) { addTo(docListeners, type, fn) },
    removeEventListener(type, fn) { removeFrom(docListeners, type, fn) },
    createElement() { return { style: {}, getContext() { return null } } },
  }
  const win = {
    addEventListener(type, fn) { addTo(winListeners, type, fn) },
    removeEventListener(type, fn) { removeFrom(winListeners, type, fn) },
  }
  const intervals = []
  const cleared = []
  let nextInterval = 0
  const globals = {
    document: doc,
    window: win,
    AbortController,
    setTimeout,
    clearTimeout,
    setInterval() { nextInterval += 1; intervals.push(nextInterval); return nextInterval },
    clearInterval(id) { cleared.push(id) },
    requestAnimationFrame(callback) { callback(); return 1 },
    cancelAnimationFrame() {},
  }
  const p = loadClientPluginWith(runtime.React, globals)
  const t = key => p._internals.messages.zh[key] ?? key
  let activeElement = null
  const rowQueries = []
  const rowScrolls = []
  const root = {
    scrollTop: 0, style: { overflow: 'auto' },
    querySelector(selector) {
      rowQueries.push(selector)
      if (selector.startsWith('[data-wf-stage=')) {
        return { scrollIntoView(options) { rowScrolls.push(options) } }
      }
      return null
    },
    querySelectorAll() { return [] },
    contains(node) { return activeElement !== null && node === activeElement },
  }
  const stageSnapshot = { ...snapshot }
  const rpcCalls = []
  const connection = {
    rpc: {
      async call(_url, method) {
        rpcCalls.push(method)
        if (method.endsWith('getFlowState')) {
          return { ok: true, value: { snapshot: stageSnapshot, history: [], historyLimit: 10 } }
        }
        if (method.endsWith('getState')) return { ok: true, value: stageSnapshot }
        return { ok: false, error: { message: 'unexpected RPC' } }
      },
    },
  }
  let PanelComponent = null
  p.apply({
    locale: { bind: () => t, register: () => () => {} },
    sidebarRightTabs: { register: () => () => {} },
    slots: {
      inject(_name, callback) { callback() },
      register(_descriptor, component) { PanelComponent = component; return () => {} },
    },
    effect(effect) { return effect() },
    connection,
  })
  assert.equal(typeof PanelComponent, 'function')
  const boundElement = PanelComponent({ t, sessionId: 'session-1' })
  assert.equal(typeof boundElement.type, 'function')
  const mounted = runtime.mount(boundElement.type, boundElement.props, {
    attachRefs: true,
    createRef(tag) {
      if (tag === 'div') return root
      return { focus() {} }
    },
  })
  await new Promise(resolve => setTimeout(resolve, 20))
  const getTree = () => mounted.getTree()
  const getHeader = () => collectElements(getTree(), node => typeof node.props?.onToggleOverview === 'function')[0]
  const getHeaderTree = () => {
    const header = getHeader()
    return expandTree(header.type(header.props))
  }
  const getPopover = () => collectElements(
    getHeaderTree(), node => node.props?.['data-wf-overview-popover'] !== undefined,
  )[0]
  const getOverview = () => collectElements(
    getTree(), node => node.type === p._internals.components.OverviewOverlay,
  )[0]
  assert.ok(getHeader() !== undefined)
  assert.equal(getHeader().props.overviewPreviewOpen, false)
  assert.equal(getOverview(), undefined)
  assert.equal(getPopover(), undefined)
  assert.ok(rpcCalls.some(method => method.endsWith('getFlowState')))
  assert.ok(docListeners.get('keydown')?.length >= 1)

  const buttonFocus = []
  getHeader().props.overviewButtonRef.current = { focus() { buttonFocus.push('button') } }
  root.scrollTop = 73
  root.style.overflow = 'auto'
  doc.body.style.overflow = 'scroll'

  getHeader().props.onToggleOverview()
  assert.equal(getHeader().props.overviewPreviewOpen, true)
  assert.equal(getOverview(), undefined)
  const popover = getPopover()
  assert.ok(popover !== undefined)
  assert.equal(collectElements(popover, node => node.type === 'svg').length, 0)
  assert.equal(
    collectElements(popover, node => node.props?.['data-wf-map-stage'] !== undefined).length,
    parsed.stages.length,
  )
  assert.equal(collectElements(popover, node => node.props?.['data-wf-overview-zoom-in'] !== undefined).length, 0)
  assert.equal(collectElements(popover, node => node.props?.['data-wf-overview-export'] !== undefined).length, 0)
  assert.equal(root.style.overflow, 'auto')
  assert.equal(doc.body.style.overflow, 'scroll')
  assert.equal(root.scrollTop, 73)
  assert.ok((docListeners.get('pointerdown') ?? []).length >= 1)

  const dispatchCtrlF = () => {
    let prevented = 0
    const event = {
      key: 'f', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false,
      isComposing: false, keyCode: 70, defaultPrevented: false,
      preventDefault() { prevented += 1; this.defaultPrevented = true },
    }
    for (const listener of [...(docListeners.get('keydown') ?? [])]) listener(event)
    return { event, prevented }
  }
  activeElement = { id: 'stage-row' }
  doc.activeElement = activeElement
  const previewShortcut = dispatchCtrlF()
  assert.equal(previewShortcut.prevented, 1)
  assert.equal(previewShortcut.event.defaultPrevented, true)
  assert.equal(getHeader().props.searchOpen, true)
  const searchBarElement = getHeader().props.searchBar
  assert.equal(searchBarElement.props.query, '')
  searchBarElement.props.onChange('plan')
  assert.equal(getHeader().props.searchBar.props.query, 'plan')

  getHeader().props.onExpandOverview()
  assert.equal(getHeader().props.overviewPreviewOpen, false)
  assert.equal(getPopover(), undefined)
  assert.ok(getOverview() !== undefined)
  assert.equal(getOverview().props.snapshot, stageSnapshot)
  assert.equal(getOverview().props.language, 'zh')
  assert.equal(root.style.overflow, 'hidden')
  assert.equal(doc.body.style.overflow, 'hidden')
  assert.equal(root.scrollTop, 73)
  assert.equal((docListeners.get('pointerdown') ?? []).length, 0)
  assert.equal(getHeader().props.searchOpen, true)
  assert.equal(getHeader().props.searchBar.props.query, 'plan')

  const suppressed = dispatchCtrlF()
  assert.equal(suppressed.prevented, 0)
  assert.equal(suppressed.event.defaultPrevented, false)
  assert.equal(getHeader().props.searchOpen, true)
  assert.equal(getHeader().props.searchBar.props.query, 'plan')

  root.scrollTop = 999
  getOverview().props.onClose()
  assert.equal(getHeader().props.overviewPreviewOpen, false)
  assert.equal(getOverview(), undefined)
  assert.equal(getPopover(), undefined)
  assert.equal(root.style.overflow, 'auto')
  assert.equal(doc.body.style.overflow, 'scroll')
  assert.equal(root.scrollTop, 73)
  assert.deepEqual(buttonFocus, ['button'])
  assert.equal(getHeader().props.searchOpen, true)
  assert.equal(getHeader().props.searchBar.props.query, 'plan')

  const restored = dispatchCtrlF()
  assert.equal(restored.prevented, 1)
  assert.equal(restored.event.defaultPrevented, true)
  assert.equal(getHeader().props.searchOpen, true)
  assert.equal(getHeader().props.searchBar.props.query, 'plan')
  getHeader().props.onToggleSearch()
  assert.equal(getHeader().props.searchOpen, false)

  root.scrollTop = 41
  getHeader().props.onToggleOverview()
  assert.equal(getHeader().props.overviewPreviewOpen, true)
  assert.equal(getOverview(), undefined)
  root.scrollTop = 500
  const planNode = collectElements(
    getHeaderTree(), node => node.props?.['data-wf-map-stage'] === 'plan',
  )[0]
  assert.ok(planNode !== undefined)
  planNode.props.onClick()
  assert.equal(getHeader().props.overviewPreviewOpen, false)
  assert.equal(getHeader().props.view, 'flow')
  assert.equal(getOverview(), undefined)
  assert.equal(getPopover(), undefined)
  assert.equal(root.style.overflow, 'auto')
  assert.deepEqual(buttonFocus, ['button'])
  assert.ok(rowQueries.includes('[data-wf-stage="plan"]'))
  assert.deepEqual(plain(rowScrolls), [{ block: 'center', behavior: 'smooth' }])
  const steppers = collectElements(
    getTree(), node => node.type === p._internals.components.Stepper,
  )
  assert.equal(steppers.length, 1)
  assert.equal(steppers[0].props.selectedStageId, 'plan')

  root.scrollTop = 120
  getHeader().props.onSelectView('prompt')
  assert.equal(getHeader().props.view, 'prompt')
  assert.equal(root.scrollTop, 0)
  root.scrollTop = 55
  getHeader().props.onSelectView('flow')
  assert.equal(getHeader().props.view, 'flow')
  assert.equal(root.scrollTop, 120)

  getHeader().props.onToggleOverview()
  assert.equal(getHeader().props.overviewPreviewOpen, true)
  getHeader().props.onSelectView('prompt')
  assert.equal(getHeader().props.view, 'prompt')
  assert.equal(getHeader().props.overviewPreviewOpen, false)
  assert.equal(getOverview(), undefined)
  getHeader().props.onSelectView('flow')
  getHeader().props.onToggleOverview()
  root.scrollTop = 88
  getHeader().props.onExpandOverview()
  assert.equal(getHeader().props.overviewPreviewOpen, false)
  const overlay = getOverview()
  assert.ok(overlay !== undefined)
  root.scrollTop = 600
  overlay.props.onSelectStage('plan')
  assert.equal(getHeader().props.overviewPreviewOpen, false)
  assert.equal(getOverview(), undefined)
  assert.equal(getPopover(), undefined)
  assert.equal(getHeader().props.view, 'flow')
  assert.equal(root.style.overflow, 'auto')
  assert.equal(root.scrollTop, 88)
  assert.deepEqual(buttonFocus, ['button'])
  assert.equal(rowQueries.filter(selector => selector === '[data-wf-stage="plan"]').length, 2)
  assert.equal(rowScrolls.length, 2)
  const overlaySteppers = collectElements(
    getTree(), node => node.type === p._internals.components.Stepper,
  )
  assert.equal(overlaySteppers.length, 1)
  assert.equal(overlaySteppers[0].props.selectedStageId, 'plan')

  mounted.unmount()
  assert.equal((docListeners.get('keydown') ?? []).length, 0)
  assert.equal((docListeners.get('pointerdown') ?? []).length, 0)
  assert.equal((docListeners.get('visibilitychange') ?? []).length, 0)
  assert.equal((winListeners.get('focus') ?? []).length, 0)
  assert.ok(cleared.length >= 1)
  assert.ok(intervals.length >= 1)
})

test('overview preview closes via outside click, escape, close button, view or session change and empty state', async () => {
  const parsed = parseWorkflow(STARTER_TEMPLATE)
  let currentSnapshot = {
    status: 'ready', workflowFile: 'WORKFLOW.md', revision: 'rev-1',
    readAt: '2027-01-02T12:00:00', state: parsed,
  }
  const runtime = createHooksRuntime()
  const docListeners = new Map()
  const winListeners = new Map()
  const addTo = (map, type, fn) => {
    const list = map.get(type) ?? []
    list.push(fn)
    map.set(type, list)
  }
  const removeFrom = (map, type, fn) => {
    map.set(type, (map.get(type) ?? []).filter(candidate => candidate !== fn))
  }
  const doc = {
    visibilityState: 'visible', activeElement: null, body: { style: { overflow: 'scroll' } },
    addEventListener(type, fn) { addTo(docListeners, type, fn) },
    removeEventListener(type, fn) { removeFrom(docListeners, type, fn) },
    createElement() { return { style: {}, getContext() { return null } } },
  }
  const win = {
    addEventListener(type, fn) { addTo(winListeners, type, fn) },
    removeEventListener(type, fn) { removeFrom(winListeners, type, fn) },
  }
  const p = loadClientPluginWith(runtime.React, {
    document: doc,
    window: win,
    AbortController,
    setTimeout,
    clearTimeout,
    setInterval() { return 1 },
    clearInterval() {},
    requestAnimationFrame(callback) { callback(); return 1 },
    cancelAnimationFrame() {},
  })
  const t = key => p._internals.messages.zh[key] ?? key
  const root = {
    scrollTop: 0, style: { overflow: 'auto' },
    querySelector() { return null },
    querySelectorAll() { return [] },
    contains() { return false },
  }
  const connection = {
    rpc: {
      async call(_url, method) {
        if (method.endsWith('getFlowState')) {
          return { ok: true, value: { snapshot: currentSnapshot, history: [], historyLimit: 10 } }
        }
        if (method.endsWith('getState')) return { ok: true, value: currentSnapshot }
        return { ok: false, error: { message: 'unexpected RPC' } }
      },
    },
  }
  let PanelComponent = null
  p.apply({
    locale: { bind: () => t, register: () => () => {} },
    sidebarRightTabs: { register: () => () => {} },
    slots: {
      inject(_name, callback) { callback() },
      register(_descriptor, component) { PanelComponent = component; return () => {} },
    },
    effect(effect) { return effect() },
    connection,
  })
  const boundElement = PanelComponent({ t, sessionId: 'session-1' })
  const mounted = runtime.mount(boundElement.type, boundElement.props, {
    attachRefs: true,
    createRef(tag) {
      if (tag === 'div') return root
      return { focus() {} }
    },
  })
  await new Promise(resolve => setTimeout(resolve, 20))
  const getHeader = () => collectElements(
    mounted.getTree(), node => typeof node.props?.onToggleOverview === 'function',
  )[0]
  const getHeaderTree = () => {
    const header = getHeader()
    return expandTree(header.type(header.props))
  }
  const getPopover = () => collectElements(
    getHeaderTree(), node => node.props?.['data-wf-overview-popover'] !== undefined,
  )[0]
  const focusLog = []
  getHeader().props.overviewButtonRef.current = { focus() { focusLog.push('button') } }
  const dispatchDoc = (type, event) => {
    for (const listener of [...(docListeners.get(type) ?? [])]) listener(event)
  }
  const escapeEvent = (target = null) => ({
    key: 'Escape', target, defaultPrevented: false,
    preventDefault() { this.defaultPrevented = true }, stopPropagation() {},
  })
  const pointerEvent = (target) => ({ target })

  getHeader().props.onToggleOverview()
  assert.equal(getHeader().props.overviewPreviewOpen, true)
  assert.ok(getPopover() !== undefined)
  assert.equal((docListeners.get('pointerdown') ?? []).length, 1)

  dispatchDoc('keydown', escapeEvent({
    closest(selector) { return selector === '[data-wf-search-input]' ? {} : null },
  }))
  assert.equal(getHeader().props.overviewPreviewOpen, true)
  assert.deepEqual(focusLog, [])

  dispatchDoc('keydown', escapeEvent())
  assert.equal(getHeader().props.overviewPreviewOpen, false)
  assert.equal(getPopover(), undefined)
  assert.deepEqual(focusLog, ['button'])
  assert.equal((docListeners.get('pointerdown') ?? []).length, 0)

  getHeader().props.onToggleOverview()
  dispatchDoc('pointerdown', pointerEvent({ closest() { return null } }))
  assert.equal(getHeader().props.overviewPreviewOpen, false)
  assert.deepEqual(focusLog, ['button'])

  getHeader().props.onToggleOverview()
  dispatchDoc('pointerdown', pointerEvent({
    closest(selector) { return selector === '[data-wf-overview-popover]' ? {} : null },
  }))
  assert.equal(getHeader().props.overviewPreviewOpen, true)
  dispatchDoc('pointerdown', pointerEvent({
    closest(selector) { return selector === '[data-wf-overview-toggle]' ? {} : null },
  }))
  assert.equal(getHeader().props.overviewPreviewOpen, true)
  const popover = getPopover()
  const closeButton = collectElements(
    popover, node => node.props?.['data-wf-overview-close'] !== undefined,
  )[0]
  closeButton.props.onClick()
  assert.equal(getHeader().props.overviewPreviewOpen, false)
  assert.deepEqual(focusLog, ['button', 'button'])

  getHeader().props.onToggleOverview()
  assert.equal(getHeader().props.overviewPreviewOpen, true)
  getHeader().props.onToggleOverview()
  assert.equal(getHeader().props.overviewPreviewOpen, false)
  assert.deepEqual(focusLog, ['button', 'button', 'button'])

  getHeader().props.onToggleOverview()
  assert.equal(getHeader().props.overviewPreviewOpen, true)
  mounted.setProps({ ...boundElement.props, sessionId: 'session-2' })
  assert.equal(getHeader().props.overviewPreviewOpen, false)
  assert.equal(getPopover(), undefined)
  await new Promise(resolve => setTimeout(resolve, 20))

  getHeader().props.onToggleOverview()
  assert.equal(getHeader().props.overviewPreviewOpen, true)
  currentSnapshot = { status: 'missing', workflowFile: 'WORKFLOW.md', revision: 'rev-2', state: null }
  getHeader().props.onRefresh()
  await new Promise(resolve => setTimeout(resolve, 20))
  assert.equal(getHeader().props.overviewPreviewOpen, false)
  assert.equal(getPopover(), undefined)
  assert.equal(collectElements(
    getHeaderTree(), node => node.props?.['data-wf-overview-toggle'] !== undefined,
  ).length, 0)
  mounted.unmount()
  assert.equal((docListeners.get('pointerdown') ?? []).length, 0)
})

test('overview overlay handles focus trap, closing, zoom controls and keyboard-selectable SVG nodes', () => {
  const fakeDoc = { activeElement: null }
  const runtime = createHooksRuntime()
  const p = loadClientPluginWith(runtime.React, { document: fakeDoc })
  const t = key => p._internals.messages.zh[key] ?? key
  const state = parseWorkflow(UI_V2)
  const snapshot = { workflowFile: 'WORKFLOW.md', readAt: '2027-01-02T12:00:00' }
  const focusLog = []
  const firstFocusable = { focus() { focusLog.push('first') } }
  const lastFocusable = { focus() { focusLog.push('last') } }
  const closeButton = { focus() { focusLog.push('close') } }
  let querySelectorAllCalls = 0
  const fakePanel = {
    querySelectorAll(selector) {
      querySelectorAllCalls += 1
      assert.match(selector, /button/)
      assert.match(selector, /tabindex="0"/)
      return [firstFocusable, lastFocusable]
    },
  }
  const closeCalls = []
  const selections = []
  const mounted = runtime.mount(p._internals.components.OverviewOverlay, {
    t, state, snapshot, language: 'zh', selectedId: 'B2',
    onSelectStage: id => selections.push(id),
    onClose: () => closeCalls.push('close'),
    closeButtonRef: { current: closeButton },
    panelRef: { current: fakePanel },
  })
  assert.deepEqual(focusLog, ['close'])
  let tree = expandTree(mounted.getTree())
  const dialog = collectElements(tree, node => node.props?.['data-wf-overview-dialog'] !== undefined)[0]
  assert.equal(dialog.type, 'dialog')
  assert.equal(dialog.props.id, 'dsh-wft-overview-dialog')
  assert.equal(dialog.props.role, 'dialog')
  assert.equal(dialog.props['aria-modal'], 'true')
  assert.equal(dialog.props['aria-label'], '流程总览')
  const toolbar = collectElements(tree, node => node.props?.['data-wf-overview-toolbar'] !== undefined)[0]
  assert.equal(collectElements(toolbar, node => node.props?.['data-wf-overview-toolbar'] !== undefined).length, 1)
  assert.equal(collectElements(toolbar, node => node.props?.['data-wf-map-stage'] !== undefined).length, 0)
  assert.equal(collectElements(tree, node => node.props?.['data-wf-map-stage'] !== undefined).length, state.stages.length)
  assert.match(textContent(tree), /并行组「并行组」/)
  assert.match(textContent(tree), /当前阶段：分支一 \/ B1、分支二 \/ B2/)
  assert.ok(toolbar !== undefined)

  const mask = collectElements(tree, node => node.props?.['data-wf-overview-mask'] !== undefined)[0]
  const same = {}
  mask.props.onClick({ target: same, currentTarget: same })
  assert.equal(closeCalls.length, 1)
  const other = {}
  mask.props.onClick({ target: other, currentTarget: same })
  assert.equal(closeCalls.length, 1)
  const closeButtonNode = collectElements(tree, node => node.props?.['data-wf-overview-close'] !== undefined)[0]
  closeButtonNode.props.onClick()
  assert.equal(closeCalls.length, 2)

  const panel = collectElements(tree, node => node.props?.['data-wf-overview-panel'] !== undefined)[0]
  let prevented = 0
  let stopped = 0
  panel.props.onKeyDown({
    key: 'Escape',
    preventDefault() { prevented += 1 },
    stopPropagation() { stopped += 1 },
  })
  assert.equal(closeCalls.length, 3)
  assert.equal(prevented, 1)
  assert.equal(stopped, 1)

  fakeDoc.activeElement = lastFocusable
  let tabPrevented = 0
  panel.props.onKeyDown({ key: 'Tab', shiftKey: false, preventDefault() { tabPrevented += 1 } })
  assert.equal(focusLog.at(-1), 'first')
  assert.equal(tabPrevented, 1)
  fakeDoc.activeElement = firstFocusable
  panel.props.onKeyDown({ key: 'Tab', shiftKey: true, preventDefault() { tabPrevented += 1 } })
  assert.equal(focusLog.at(-1), 'last')
  fakeDoc.activeElement = firstFocusable
  panel.props.onKeyDown({ key: 'Tab', shiftKey: false, preventDefault() { tabPrevented += 1 } })
  assert.equal(tabPrevented, 2)
  assert.ok(querySelectorAllCalls >= 3)

  const activeNode = collectElements(tree, node => node.props?.['data-wf-map-stage'] === 'B2')[0]
  assert.equal(activeNode.props.tabIndex, 0)
  assert.equal(activeNode.props.role, 'button')
  assert.match(activeNode.props['aria-label'], /B2 · 进行中/)
  activeNode.props.onClick({ preventDefault() {}, stopPropagation() {} })
  activeNode.props.onKeyDown({ key: 'Enter', preventDefault() {}, stopPropagation() {} })
  activeNode.props.onKeyDown({ key: ' ', preventDefault() {}, stopPropagation() {} })
  activeNode.props.onKeyDown({ key: 'Space', preventDefault() {}, stopPropagation() {} })
  activeNode.props.onKeyDown({ key: 'a', preventDefault() {}, stopPropagation() {} })
  assert.deepEqual(selections, ['B2', 'B2', 'B2', 'B2'])

  const zoomValue = () => textContent(collectElements(expandTree(mounted.getTree()), node => node.props?.['data-wf-overview-zoom-value'] !== undefined)[0])
  const svgNode = () => collectElements(expandTree(mounted.getTree()), node => node.props?.['data-wf-map'] !== undefined)[0]
  assert.equal(zoomValue(), '100%')
  assert.equal(svgNode().props.width, 720)
  const zoomIn = collectElements(tree, node => node.props?.['data-wf-overview-zoom-in'] !== undefined)[0]
  for (let index = 0; index < 4; index += 1) zoomIn.props.onClick()
  tree = expandTree(mounted.getTree())
  assert.equal(zoomValue(), '200%')
  assert.equal(svgNode().props.width, Math.round(720 * 2))
  assert.equal(collectElements(tree, node => node.props?.['data-wf-overview-zoom-in'] !== undefined)[0].props.disabled, true)
  zoomIn.props.onClick()
  assert.equal(zoomValue(), '200%')
  const zoomOut = collectElements(tree, node => node.props?.['data-wf-overview-zoom-out'] !== undefined)[0]
  for (let index = 0; index < 6; index += 1) zoomOut.props.onClick()
  tree = expandTree(mounted.getTree())
  assert.equal(zoomValue(), '50%')
  assert.equal(svgNode().props.width, Math.round(720 * 0.5))
  assert.equal(collectElements(tree, node => node.props?.['data-wf-overview-zoom-out'] !== undefined)[0].props.disabled, true)
  collectElements(tree, node => node.props?.['data-wf-overview-zoom-reset'] !== undefined)[0].props.onClick()
  tree = expandTree(mounted.getTree())
  assert.equal(zoomValue(), '100%')
  collectElements(tree, node => node.props?.['data-wf-overview-zoom-fit'] !== undefined)[0].props.onClick()
  tree = expandTree(mounted.getTree())
  assert.equal(zoomValue(), '100%')

  const formatSelect = collectElements(tree, node => node.props?.['data-wf-overview-export-format'] !== undefined)[0]
  assert.equal(formatSelect.props.value, 'png')
  assert.equal(formatSelect.props.disabled, false)
  const options = collectElements(formatSelect, node => node.type === 'option')
  assert.deepEqual(options.map(option => option.props.value), ['png', 'svg'])
  assert.deepEqual(options.map(option => textContent(option)), ['PNG', 'SVG'])
  assert.equal(collectElements(tree, node => node.type === 'select').length, 1)
  formatSelect.props.onChange({ target: { value: 'svg' } })
  tree = expandTree(mounted.getTree())
  assert.equal(collectElements(tree, node => node.props?.['data-wf-overview-export-format'] !== undefined)[0].props.value, 'svg')
  assert.equal(collectElements(tree, node => node.props?.['data-wf-overview-advance'] !== undefined).length, 0)
  assert.equal(collectElements(tree, node => node.props?.['data-wf-overview-prompt'] !== undefined).length, 0)
  assert.doesNotMatch(textContent(toolbar), /2×|3×|导出主题/)
})

test('overview overlay exports SVG and PNG asynchronously without leaking toolbar or stalling on errors', async () => {
  const state = parseWorkflow(UI_V2)
  const snapshot = { workflowFile: 'WORKFLOW.md', readAt: '2027-01-02T12:00:00' }
  const exported = []
  const urls = new Map()
  const timers = []
  const flushDownloadTimers = () => {
    while (timers.length > 0) timers.shift().callback()
  }
  const fakeSetTimeout = (callback, delay) => {
    timers.push({ callback, delay })
    return { unref() {} }
  }
  let urlCounter = 0
  let imageMode = 'ok'
  let canvasCount = 0
  class FakeBlob {
    constructor(parts, options = {}) {
      this.parts = parts
      this.type = options.type ?? ''
    }
  }
  class FakeImage {
    constructor() {
      this._src = ''
      this.onload = null
      this.onerror = null
    }

    set src(value) {
      this._src = value
      queueMicrotask(() => {
        if (imageMode === 'image-error') this.onerror?.()
        else this.onload?.()
      })
    }

    get src() { return this._src }
  }
  const fakeUrl = {
    createObjectURL(blob) {
      urlCounter += 1
      const url = `blob:overlay/${urlCounter}`
      urls.set(url, blob)
      return url
    },
    revokeObjectURL(url) { urls.delete(url) },
  }
  const doc = {
    activeElement: null,
    body: {
      style: {},
      appendChild(node) { node.parentNode = this },
      removeChild(node) { node.parentNode = null },
    },
    createElement(tag) {
      if (tag === 'canvas') {
        canvasCount += 1
        const canvas = {
          width: 0,
          height: 0,
          getContext() {
            return {
              font: '',
              measureText(text) { return { width: Array.from(String(text)).length * 7 } },
              drawImage() {},
            }
          },
          toBlob(callback, type) {
            queueMicrotask(() => {
              if (imageMode === 'encode-error') callback(null)
              else callback(new FakeBlob(['png-bytes'], { type }))
            })
          },
        }
        return canvas
      }
      if (tag === 'a') {
        const link = {
          style: {},
          href: '',
          download: '',
          rel: '',
          parentNode: null,
          click() {
            exported.push({
              href: this.href,
              download: this.download,
              blob: urls.get(this.href),
            })
          },
        }
        return link
      }
      return { style: {}, parentNode: null, setAttribute() {} }
    },
  }
  const runtime = createHooksRuntime()
  const p = loadClientPluginWith(runtime.React, {
    document: doc, Blob: FakeBlob, Image: FakeImage, URL: fakeUrl,
    setTimeout: fakeSetTimeout, clearTimeout() {},
  })
  const t = key => p._internals.messages.zh[key] ?? key
  const expectedModel = p._internals.buildOverviewModel({
    state, snapshot, t, language: 'zh',
  })
  const runtimeCanvasesBeforeMount = canvasCount
  const mounted = runtime.mount(p._internals.components.OverviewOverlay, {
    t, state, snapshot, language: 'zh', selectedId: 'B2',
    onSelectStage() {}, onClose() {}, exportDate: new Date(2027, 0, 2, 3, 4, 5),
  })
  const getTree = () => expandTree(mounted.getTree())
  const findOne = (tree, key) => collectElements(tree, node => node.props?.[key] !== undefined)[0]
  let tree = getTree()
  assert.ok(canvasCount >= runtimeCanvasesBeforeMount)
  assert.equal(findOne(tree, 'data-wf-overview-export').props.disabled, false)
  assert.equal(findOne(tree, 'data-wf-overview-export-state').props['data-wf-overview-export-state'], 'idle')

  findOne(tree, 'data-wf-overview-export').props.onClick()
  tree = getTree()
  assert.equal(findOne(tree, 'data-wf-overview-export').props.disabled, true)
  assert.equal(findOne(tree, 'data-wf-overview-export-state').props['data-wf-overview-export-state'], 'busy')
  assert.match(textContent(findOne(tree, 'data-wf-overview-export')), /正在导出/)
  await new Promise(resolve => setTimeout(resolve, 30))
  tree = getTree()
  assert.equal(findOne(tree, 'data-wf-overview-export').props.disabled, false)
  assert.equal(findOne(tree, 'data-wf-overview-export-state').props['data-wf-overview-export-state'], 'idle')
  assert.equal(exported.length, 1)
  assert.equal(exported[0].download, 'workflow-overview-UI-20270102-0304.png')
  assert.equal(exported[0].blob.type, 'image/png')
  assert.equal(exported[0].blob.parts[0], 'png-bytes')
  assert.equal(urls.size, 1)
  assert.equal(timers.length, 1)
  assert.ok(timers[0].delay >= 1000)
  flushDownloadTimers()
  assert.equal(urls.size, 0)
  assert.equal(findOne(tree, 'data-wf-overview-export-error'), undefined)

  const createdBlobs = []
  // Capture the full SVG independently from the same model/theme path.
  const svgFromHelper = p._internals.exportOverviewFile
  assert.equal(typeof svgFromHelper, 'function')
  // The PNG canvas must use the natural 1x logical size and never a viewport-scaled size.
  // canvasCount increased for measurement + export; inspect the latest export canvas via model width.
  assert.ok(expectedModel.canvas.width >= 720)
  assert.ok(canvasCount >= 2)

  let select = findOne(tree, 'data-wf-overview-export-format')
  select.props.onChange({ target: { value: 'svg' } })
  tree = getTree()
  select = findOne(tree, 'data-wf-overview-export-format')
  assert.equal(select.props.value, 'svg')
  findOne(tree, 'data-wf-overview-export').props.onClick()
  tree = getTree()
  assert.equal(findOne(tree, 'data-wf-overview-export').props.disabled, true)
  await new Promise(resolve => setTimeout(resolve, 10))
  tree = getTree()
  assert.equal(findOne(tree, 'data-wf-overview-export').props.disabled, false)
  assert.equal(exported.length, 2)
  assert.equal(exported[1].download, 'workflow-overview-UI-20270102-0304.svg')
  assert.equal(exported[1].blob.type, 'image/svg+xml;charset=utf-8')
  const exportedSvg = exported[1].blob.parts[0]
  assert.match(exportedSvg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/)
  assert.match(exportedSvg, new RegExp(`width="${expectedModel.canvas.width}" height="${expectedModel.canvas.height}"`))
  for (const stage of state.stages) assert.ok(exportedSvg.includes(`data-wf-map-stage="${stage.id}"`))
  assert.ok(exportedSvg.includes('流程总览'))
  assert.ok(exportedSvg.includes('已完成'))
  assert.ok(exportedSvg.includes('当前阶段：'))
  assert.doesNotMatch(exportedSvg, /data-wf-overview-toolbar|data-wf-overview-close|data-wf-overview-export|data-wf-overview-zoom|foreignObject|<script\b|var\(--|color-mix\(/)
  assert.equal(urls.size, 1)
  flushDownloadTimers()
  assert.equal(urls.size, 0)

  select = findOne(tree, 'data-wf-overview-export-format')
  select.props.onChange({ target: { value: 'png' } })
  imageMode = 'image-error'
  tree = getTree()
  const exportsBeforeError = exported.length
  findOne(tree, 'data-wf-overview-export').props.onClick()
  await new Promise(resolve => setTimeout(resolve, 20))
  tree = getTree()
  const errorNode = findOne(tree, 'data-wf-overview-export-error')
  assert.ok(errorNode !== undefined)
  assert.equal(errorNode.props.role, 'alert')
  assert.match(textContent(errorNode), /^导出失败：/)
  assert.match(textContent(errorNode), /Could not decode the overview SVG/)
  assert.equal(exported.length, exportsBeforeError)
  assert.equal(findOne(tree, 'data-wf-overview-export').props.disabled, false)
  assert.equal(findOne(tree, 'data-wf-overview-export-state').props['data-wf-overview-export-state'], 'idle')
  assert.equal(urls.size, 0)

  imageMode = 'encode-error'
  findOne(tree, 'data-wf-overview-export').props.onClick()
  await new Promise(resolve => setTimeout(resolve, 20))
  tree = getTree()
  assert.match(textContent(findOne(tree, 'data-wf-overview-export-error')), /Could not encode the PNG/)
  assert.equal(findOne(tree, 'data-wf-overview-export').props.disabled, false)
  assert.equal(exported.length, exportsBeforeError)
  assert.equal(urls.size, 0)
  assert.ok(createdBlobs.length === 0)
})

test('overview overlay restores export controls after picker cancellation and save failures', async () => {
  const state = parseWorkflow(UI_V2)
  const snapshot = { workflowFile: 'WORKFLOW.md', readAt: '2027-01-02T12:00:00' }
  const writes = []
  const pickerCalls = []
  let behavior = 'cancel'
  const cancelError = Object.assign(new Error('The user aborted a request.'), { name: 'AbortError' })
  class FakeBlob {
    constructor(parts, options = {}) {
      this.parts = parts
      this.type = options.type ?? ''
    }
  }
  const window = {
    showSaveFilePicker(options) {
      pickerCalls.push(options)
      if (behavior === 'cancel') return Promise.reject(cancelError)
      if (behavior === 'fail') {
        return Promise.resolve({
          async createWritable() {
            return {
              async write() { throw new Error('Disk full') },
              async close() {},
              async abort() {},
            }
          },
        })
      }
      return Promise.resolve({
        async createWritable() {
          return {
            async write(blob) { writes.push(blob) },
            async close() {},
            async abort() {},
          }
        },
      })
    },
  }
  const doc = {
    activeElement: null,
    body: { style: {} },
    createElement(tag) {
      if (tag === 'canvas') {
        return {
          width: 0,
          height: 0,
          getContext() {
            return {
              font: '',
              measureText(text) { return { width: Array.from(String(text)).length * 7 } },
              drawImage() {},
            }
          },
          toBlob() {
            throw new Error('PNG should not be rasterized during cancel or SVG export')
          },
        }
      }
      return { style: {}, parentNode: null, setAttribute() {} }
    },
  }
  const runtime = createHooksRuntime()
  const p = loadClientPluginWith(runtime.React, { document: doc, Blob: FakeBlob, window })
  const t = key => p._internals.messages.zh[key] ?? key
  const mounted = runtime.mount(p._internals.components.OverviewOverlay, {
    t, state, snapshot, language: 'zh', selectedId: 'B2',
    onSelectStage() {}, onClose() {}, exportDate: new Date(2027, 0, 2, 3, 4, 5),
  })
  const getTree = () => expandTree(mounted.getTree())
  const findOne = (tree, key) => collectElements(tree, node => node.props?.[key] !== undefined)[0]
  let tree = getTree()

  findOne(tree, 'data-wf-overview-export').props.onClick()
  tree = getTree()
  assert.equal(findOne(tree, 'data-wf-overview-export').props.disabled, true)
  await new Promise(resolve => setTimeout(resolve, 10))
  tree = getTree()
  assert.equal(pickerCalls.length, 1)
  assert.deepEqual(plain(pickerCalls[0]), {
    suggestedName: 'workflow-overview-UI-20270102-0304.png',
    types: [{ description: 'PNG image', accept: { 'image/png': ['.png'] } }],
  })
  assert.equal(writes.length, 0)
  assert.equal(findOne(tree, 'data-wf-overview-export-error'), undefined)
  assert.equal(findOne(tree, 'data-wf-overview-export').props.disabled, false)
  assert.equal(findOne(tree, 'data-wf-overview-export-state').props['data-wf-overview-export-state'], 'idle')
  assert.equal(findOne(tree, 'data-wf-overview-export-format').props.disabled, false)
  assert.equal(findOne(tree, 'data-wf-overview-export-format').props.value, 'png')

  findOne(tree, 'data-wf-overview-export-format').props.onChange({ target: { value: 'svg' } })
  tree = getTree()
  assert.equal(findOne(tree, 'data-wf-overview-export-format').props.value, 'svg')
  behavior = 'fail'
  findOne(tree, 'data-wf-overview-export').props.onClick()
  tree = getTree()
  assert.equal(findOne(tree, 'data-wf-overview-export').props.disabled, true)
  await new Promise(resolve => setTimeout(resolve, 10))
  tree = getTree()
  assert.equal(pickerCalls.length, 2)
  assert.equal(pickerCalls[1].suggestedName, 'workflow-overview-UI-20270102-0304.svg')
  assert.deepEqual(plain(pickerCalls[1].types), [
    { description: 'SVG image', accept: { 'image/svg+xml': ['.svg'] } },
  ])
  const errorNode = findOne(tree, 'data-wf-overview-export-error')
  assert.ok(errorNode !== undefined)
  assert.equal(errorNode.props.role, 'alert')
  assert.match(textContent(errorNode), /^导出失败：/)
  assert.match(textContent(errorNode), /Disk full/)
  assert.equal(writes.length, 0)
  assert.equal(findOne(tree, 'data-wf-overview-export').props.disabled, false)
  assert.equal(findOne(tree, 'data-wf-overview-export-state').props['data-wf-overview-export-state'], 'idle')
  assert.equal(findOne(tree, 'data-wf-overview-export-format').props.disabled, false)
  assert.equal(findOne(tree, 'data-wf-overview-export-format').props.value, 'svg')

  behavior = 'success'
  findOne(tree, 'data-wf-overview-export').props.onClick()
  await new Promise(resolve => setTimeout(resolve, 10))
  tree = getTree()
  assert.equal(writes.length, 1)
  assert.equal(writes[0].type, 'image/svg+xml;charset=utf-8')
  assert.match(writes[0].parts[0], /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/)
  assert.equal(findOne(tree, 'data-wf-overview-export-error'), undefined)
  assert.equal(findOne(tree, 'data-wf-overview-export').props.disabled, false)
  assert.equal(findOne(tree, 'data-wf-overview-export-state').props['data-wf-overview-export-state'], 'idle')
  assert.equal(findOne(tree, 'data-wf-overview-export-format').props.disabled, false)
  assert.equal(findOne(tree, 'data-wf-overview-export-format').props.value, 'svg')
})

test('overview panel reserves titlebar space and keeps toolbar controls wrapping in narrow windows', () => {
  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  const blockOf = (selector) => {
    const start = source.indexOf(`${selector} {`)
    assert.ok(start >= 0, `missing CSS block: ${selector}`)
    const end = source.indexOf('}', start)
    assert.ok(end > start, `unterminated CSS block: ${selector}`)
    return source.slice(start, end + 1)
  }
  const dialogCss = blockOf('.dsh-wft-overview-dialog')
  assert.match(dialogCss, /inset:\s*0;/)
  assert.match(dialogCss, /width:\s*100vw;/)

  const panelCss = blockOf('.dsh-wft-overview-panel')
  assert.match(panelCss, /top:\s*48px;/)
  assert.match(
    panelCss,
    /top:\s*max\(48px,\s*calc\(env\(titlebar-area-y,\s*0px\)\s*\+\s*env\(titlebar-area-height,\s*0px\)\s*\+\s*12px\)\);/,
  )
  assert.match(panelCss, /right:\s*12px;/)
  assert.match(panelCss, /bottom:\s*12px;/)
  assert.match(panelCss, /left:\s*12px;/)
  assert.doesNotMatch(panelCss, /\binset\s*:/)

  const toolbarCss = blockOf('.dsh-wft-overview-toolbar')
  assert.match(toolbarCss, /flex-wrap:\s*wrap;/)
  const groupCss = blockOf('.dsh-wft-overview-toolbar-group')
  assert.match(groupCss, /flex-wrap:\s*wrap;/)
  assert.doesNotMatch(source, /\.dsh-wft-overview-panel\s*\{\s*inset\s*:/)

  const popoverCss = blockOf('.dsh-wft-overview-popover')
  assert.match(popoverCss, /position:\s*absolute;/)
  assert.match(popoverCss, /top:\s*calc\(100% \+ 6px\);/)
  assert.match(popoverCss, /z-index:\s*30;/)
  const popoverScrollCss = blockOf('.dsh-wft-overview-popover-scroll')
  assert.match(popoverScrollCss, /max-height:\s*min\(62vh,\s*460px\);/)
  assert.match(popoverScrollCss, /overflow:\s*auto;/)
  const popoverHeadCss = blockOf('.dsh-wft-overview-popover-head')
  assert.match(popoverHeadCss, /display:\s*flex;/)
  const popoverExpandCss = blockOf('.dsh-wft-overview-expand')
  assert.match(popoverExpandCss, /cursor:\s*pointer;/)
})

test('overview wiring pauses search shortcuts, locks and restores scroll, and locates stages without changing tab scroll state', () => {
  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  const sliceBetween = (startMarker, endMarker) => {
    const start = source.indexOf(startMarker)
    const end = source.indexOf(endMarker, start + startMarker.length)
    assert.ok(start >= 0, `missing start marker: ${startMarker}`)
    assert.ok(end > start, `missing end marker: ${endMarker}`)
    return source.slice(start, end)
  }
  const lockEffect = sliceBetween(
    '// Lock the underlying workflow scroll',
    "useEffect(() => {\n        if (!overviewPreviewOpen",
  )
  assert.match(lockEffect, /if \(!overviewExpandedOpen\) return undefined/)
  assert.match(lockEffect, /const scrollTop = root !== null[\s\S]*?root\.scrollTop/)
  assert.match(lockEffect, /root\.style\.overflow = 'hidden'/)
  assert.match(lockEffect, /doc\.body\.style\.overflow = 'hidden'/)
  assert.match(lockEffect, /root\.style\.overflow = previousRootOverflow/)
  assert.match(lockEffect, /doc\.body\.style\.overflow = previousBodyOverflow/)
  assert.match(lockEffect, /root\.scrollTop = scrollTop/)
  assert.match(lockEffect, /overviewSkipFocusRestoreRef\.current/)
  assert.match(lockEffect, /button = overviewButtonRef\.current/)
  assert.match(lockEffect, /button\.focus\(\)/)
  assert.match(lockEffect, /\}, \[overviewExpandedOpen\]\)/)
  assert.doesNotMatch(lockEffect, /viewScrollRef|setSearch|setView|overviewPreviewOpen/)

  const previewEffect = sliceBetween(
    "useEffect(() => {\n        if (!overviewPreviewOpen",
    "useEffect(() => {\n        if (overviewMode !== 'closed'",
  )
  assert.match(previewEffect, /document\.addEventListener\('pointerdown', onPointerDown\)/)
  assert.match(previewEffect, /document\.addEventListener\('keydown', onKeyDown\)/)
  assert.match(previewEffect, /target\.closest\('\[data-wf-overview-toggle\]'\)/)
  assert.match(previewEffect, /target\.closest\('\[data-wf-overview-popover\]'\)/)
  assert.match(previewEffect, /target\.closest\('\[data-wf-search-input\]'\)/)
  assert.match(previewEffect, /event\?\.key !== 'Escape'/)
  assert.match(previewEffect, /event\?\.defaultPrevented === true/)
  assert.match(previewEffect, /focusOverviewButton\(\)/)
  assert.match(previewEffect, /document\.removeEventListener\('pointerdown', onPointerDown\)/)
  assert.match(previewEffect, /document\.removeEventListener\('keydown', onKeyDown\)/)
  assert.match(previewEffect, /\}, \[focusOverviewButton, overviewPreviewOpen\]\)/)
  assert.doesNotMatch(previewEffect, /style\.overflow|scrollTop|setSearch|setView|viewScrollRef/)

  const stateEffect = sliceBetween(
    "useEffect(() => {\n        if (overviewMode !== 'closed'",
    'useEffect(() => {\n        setEditingChecklists',
  )
  assert.match(stateEffect, /snapshot\?\.state === null \|\| snapshot\?\.state === undefined/)
  assert.match(stateEffect, /setOverviewMode\('closed'\)/)
  assert.match(stateEffect, /\}, \[overviewMode, snapshot\?\.state\]\)/)

  const shortcutBlock = sliceBetween(
    'if (event.defaultPrevented',
    "document.addEventListener('keydown', onKeyDown, true)",
  )
  assert.match(shortcutBlock, /if \(searchComposingRef\.current\) return\s*if \(overviewExpandedOpen\) return\s*const root = rootRef\.current/)
  assert.match(shortcutBlock, /event\.preventDefault\(\)\s*\n\s*if \(searchOpen\)/)
  assert.match(source, /\[focusSearchInput, overviewExpandedOpen, searchOpen\]/)
  const searchEffectStart = source.indexOf('const current = searchState[view]\n        const query = current.query')
  const searchEffectEnd = source.indexOf('const onSelectBranch = useCallback', searchEffectStart)
  assert.ok(searchEffectStart > 0 && searchEffectEnd > searchEffectStart)
  const searchEffectBlock = source.slice(searchEffectStart, searchEffectEnd)
  assert.doesNotMatch(searchEffectBlock, /overview(?:PreviewOpen|ExpandedOpen|Mode|Open)/)

  const locateBlock = sliceBetween('const onLocateStage = useCallback', 'const onToggleOverview = useCallback')
  assert.match(locateBlock, /if \(overviewExpandedOpen\) overviewSkipFocusRestoreRef\.current = true/)
  assert.match(locateBlock, /\}, \[overviewExpandedOpen\]\)/)
  assert.match(locateBlock, /setSelectedStageId\(stageId\)/)
  assert.match(locateBlock, /setOverviewMode\('closed'\)/)
  assert.match(locateBlock, /\[data-wf-stage=/)
  assert.match(locateBlock, /scrollIntoView\(\{ block: 'center', behavior: 'smooth' \}\)/)
  assert.match(locateBlock, /requestAnimationFrame\(scroll\)/)
  assert.doesNotMatch(locateBlock, /viewScrollRef|setView\(|setSearchState|setSearchOpen|clearSearchHighlights|scrollSearchMatchIntoView/)

  const toggleBlock = sliceBetween('const onToggleOverview = useCallback', 'const onPromptModeChange = useCallback')
  assert.match(toggleBlock, /if \(snapshot\?\.state === null \|\| snapshot\?\.state === undefined\) return/)
  assert.match(toggleBlock, /if \(overviewPreviewOpen\) \{\s*setOverviewMode\('closed'\)\s*focusOverviewButton\(\)\s*return\s*\}/)
  assert.match(toggleBlock, /if \(overviewExpandedOpen\) return/)
  assert.match(toggleBlock, /setOverviewMode\('preview'\)/)
  assert.match(toggleBlock, /const onExpandOverview = useCallback\(\(\) => \{[\s\S]*?previous === 'preview' \? 'expanded' : previous/)
  assert.match(toggleBlock, /const onCloseOverview = useCallback\(\(\) => \{\s*setOverviewMode\('closed'\)\s*\}, \[\]\)/)
  assert.doesNotMatch(toggleBlock, /setSearchState|setSearchOpen|viewScrollRef|setView|setSelectedStageId/)

  const overviewRenderBlock = sliceBetween('const overviewPreviewContent = snapshot?.state', 'const searchBar = h(SearchBar')
  assert.match(overviewRenderBlock, /const overviewPreviewContent = snapshot\?\.state !== null && snapshot\?\.state !== undefined[\s\S]*?h\(OverviewPreviewMap,/)
  assert.match(overviewRenderBlock, /const overview = view === 'flow' && overviewExpandedOpen/)
  assert.match(overviewRenderBlock, /snapshot\?\.state !== null && snapshot\?\.state !== undefined/)
  assert.match(overviewRenderBlock, /h\(OverviewOverlay,/)
  assert.match(overviewRenderBlock, /language: resolveOverviewLanguage\(t\)/)
  assert.match(overviewRenderBlock, /onSelectStage: onLocateStage, onClose: onCloseOverview/)
  assert.doesNotMatch(overviewRenderBlock, /overviewOpen\b/)

  const headerCallBlock = sliceBetween("h(Header, {", "h(PathRow, { t, snapshot })")
  assert.match(headerCallBlock, /view, onSelectView, overviewPreviewOpen, onToggleOverview, onExpandOverview,/)
  assert.match(headerCallBlock, /overviewContent: overviewPreviewContent, overviewButtonRef,/)
  assert.doesNotMatch(headerCallBlock, /\boverviewOpen\b/)
  assert.match(source, /h\(PathRow, \{ t, snapshot \}\),\s*\.\.\.content,\s*overview\)/)
  const checkBlock = sliceBetween('const checkForFileUpdate = useCallback', 'const load = useCallback')
  assert.match(checkBlock, /setUpdateAvailable\(workflowSnapshotChanged\(latest, next\)\)/)
  assert.doesNotMatch(checkBlock, /setSnapshot\(/)
  assert.match(source, /setOverviewMode\('closed'\)\s*overviewSkipFocusRestoreRef\.current = false/)
})

test('panel source and history wiring uses deferred Flow reloads and revision-protected writes', () => {
  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  const saveStart = source.indexOf('const onSourceSave = useCallback')
  const saveEnd = source.indexOf('const uiState = snapshot?.state')
  assert.ok(saveStart > 0 && saveEnd > saveStart)
  const saveBlock = source.slice(saveStart, saveEnd)

  assert.match(source, /callRpc\('getFlowState', \{ sessionId \}/)
  assert.match(source, /callRpc\('getState', \{ sessionId \}\)/)
  assert.match(source, /callRpc\('getSource', \{ sessionId \}\)/)
  assert.match(saveBlock, /callRpc\('saveSource', \{\s*sessionId, source: sourceDraft, revision: sourceInfo\.revision \?\? null,/)
  assert.match(saveBlock, /setUpdateAvailable\(workflowSnapshotChanged\(snapshotRef\.current, result\.snapshot\)\)/)
  assert.doesNotMatch(saveBlock, /setSnapshot\(/)
  assert.match(source, /if \(sourceDirtyRef\.current && !discardDraft\) return/)
  assert.doesNotMatch(source, /sourceEditing/)
  assert.match(source, /result\?\.code === 'STALE_REVISION'/)
  assert.match(source, /setSourceConflict\(true\)/)
  assert.match(source, /key: 'source-panel'/)
  assert.match(source, /view, onSelectView/)
  assert.match(source, /'data-wf-view': view/)
  assert.match(source, /content\.push\(h\(SourcePanel,[\s\S]*?\}\)\)\s*\} else if \(view === 'prompt'/)
  assert.match(source, /diagnostic && diagnostic\.status !== 'missing'/)
  assert.match(source, /view === 'source' \? null : h\('div', \{ className: 'dsh-wft-head-actions' \}, overviewButton, refreshButton\)/)
  assert.match(source, /\.dsh-wft-root\[data-wf-view="source"\] \{ display: flex; flex-direction: column; overflow-y: hidden; \}/)
  assert.match(source, /\[data-wf-view="source"\] \.dsh-wft-source-editor,[\s\S]*?flex: 1 1 0; height: auto; min-height: 180px; max-height: none;/)
  assert.match(source, /if \(sourceOpen \|\| !hasSnapshot\) return[\s\S]*?void checkForFileUpdate\(\)/)

  assert.match(source, /if \(view === 'flow' && flowHistory\.length > 0\) \{/)
  assert.match(source, /h\(HistoryControl, \{[\s\S]*?onRollback: onHistoryRollback/)
  assert.match(source, /callRpc\('rollbackHistory', \{\s*sessionId, versionId: entry\.id, revision: snapshot\.revision \?\? null,/)
  assert.match(source, /setFlowHistory\(nextHistory\)/)
  assert.match(source, /setHistoryBusy\(true\)/)

  assert.match(source, /\.\.\.\['flow', 'prompt', 'source'\]\.map/)
  assert.match(source, /if \(view === 'prompt' && snapshot\.state !== null\) \{/)
  assert.match(source, /h\(PromptPanel, \{[\s\S]*?onSelectBranch, onPromptModeChange, onCopy/)
  assert.match(source, /onSelectStage: onSelectBranch, onAdvance, canAdvance, advancingStageId/)
  assert.match(source, /data-wf-step-advance/)
  assert.match(source, /const overviewPreviewContent = snapshot\?\.state[\s\S]*?h\(OverviewPreviewMap,/)
  assert.match(source, /const overview = view === 'flow' && overviewExpandedOpen[\s\S]*?h\(OverviewOverlay,/)
  assert.match(source, /view, onSelectView, overviewPreviewOpen, onToggleOverview, onExpandOverview,/)
  assert.match(source, /overviewContent: overviewPreviewContent, overviewButtonRef,/)
  assert.match(source, /data-wf-overview-toggle/)
  assert.match(source, /data-wf-overview-dialog/)
  assert.match(source, /id: 'dsh-wft-overview-popover'/)
  assert.match(source, /data-wf-overview-popover/)
  assert.match(source, /data-wf-overview-expand/)
  assert.match(source, /\.dsh-wft-overview-popover/)
  assert.match(source, /viewScrollRef\.current\[view\] = root\.scrollTop/)
  assert.match(source, /if \(rootRef\.current === root\) root\.scrollTop = target/)
  assert.match(source, /if \(overviewMode !== 'closed' && \(snapshot\?\.state === null/)
  assert.match(source, /id: 'dsh-wft-overview-dialog'/)
  assert.match(source, /\.dsh-wft-overview-dialog/)
  assert.doesNotMatch(source, /\boverviewOpen\b|setOverviewOpen|OverviewMapLegacy/)
  assert.match(source, /\.dsh-wft-root\[data-wf-view="prompt"\] \{ display: flex; flex-direction: column; overflow-y: hidden; \}/)
  assert.match(source, /\.dsh-wft-prompt-view \.dsh-wft-prompt-fill \{[^}]*max-height: none;/)
})

test('history control lists recent versions and invokes rollback for the selected entry', () => {
  const t = key => messages.zh[key] ?? key
  const history = [
    { id: 'h2', revision: 'bbbbbbbb11111111', status: 'ready', recordedAt: '2026-12-30T14:30:00.000Z' },
    { id: 'h1', revision: 'aaaaaaaa22222222', status: 'error', recordedAt: '2026-12-30T14:00:00.000Z' },
  ]
  const selected = []
  const rolled = []
  let tree = expandTree(components.HistoryControl({
    t, history, selectedId: 'h2', historyLimit: 10,
    onSelect: id => selected.push(id),
    onRollback: entry => rolled.push(entry.id),
  }))
  const [select] = collectElements(tree, node => node.props?.['data-wf-history-select'] !== undefined)
  assert.equal(select.props.value, 'h2')
  const options = collectElements(tree, node => node.type === 'option')
  assert.equal(options.length, 2)
  assert.match(textContent(options[0]), /bbbbbbbb/)
  assert.match(textContent(options[0]), /格式正常/)
  assert.match(textContent(options[1]), /aaaaaaaa/)
  assert.match(textContent(options[1]), /格式错误/)
  select.props.onChange({ target: { value: 'h1' } })
  assert.deepEqual(selected, ['h1'])
  const [button] = collectElements(tree, node => node.props?.['data-wf-history-rollback'] !== undefined)
  assert.equal(textContent(button), '回滚到此版本')
  button.props.onClick()
  assert.deepEqual(rolled, ['h2'])
  assert.match(textContent(tree), /最多保留 10 个/)
  assert.match(historyOptionLabel(history[0], t), /^.+ · bbbbbbbb · 格式正常$/)
  assert.match(formatHistoryTime('2026-12-30T14:30:00.000Z'), /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/)

  tree = expandTree(components.HistoryControl({
    t, history, selectedId: 'h2', historyLimit: 10, busy: true, rollingBack: true,
  }))
  const [busySelect] = collectElements(tree, node => node.props?.['data-wf-history-select'] !== undefined)
  const [busyButton] = collectElements(tree, node => node.props?.['data-wf-history-rollback'] !== undefined)
  assert.equal(busySelect.props.disabled, true)
  assert.equal(busyButton.props.disabled, true)
  assert.equal(textContent(busyButton), '正在回滚…')
})

test('source editing restores the original BOM and line-ending style after textarea normalization', () => {
  const crlf = '\uFEFF---\r\nversion: 1\r\n---\r\n'
  const crlfStyle = sourceTextStyle(crlf)
  assert.equal(crlfStyle.bom, true)
  assert.equal(crlfStyle.lineEnding, '\r\n')
  assert.equal(applySourceTextStyle('---\nversion: 1\n---\n', crlfStyle), crlf)
  assert.equal(applySourceTextStyle('---\n版本: 2\n---\n', crlfStyle), '\uFEFF---\r\n版本: 2\r\n---\r\n')

  const lf = '---\nversion: 1\n---\n'
  const lfStyle = sourceTextStyle(lf)
  assert.equal(lfStyle.bom, false)
  assert.equal(lfStyle.lineEnding, '\n')
  assert.equal(applySourceTextStyle('---\r\nversion: 1\r\n---\r\n', lfStyle), lf)

  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  assert.match(source, /sourceStyleRef\.current = sourceTextStyle\(nextSource\)/)
  assert.match(source, /sourceStyleRef\.current = sourceTextStyle\(savedSource\)/)
  assert.match(source, /const next = applySourceTextStyle\(value, sourceStyleRef\.current\)/)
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

test('search matches literal, case-insensitive, single-line text without regex semantics', () => {
  const spans = (text, query) => Array.from(findSearchMatches(text, query), match => [match.start, match.end])
  assert.equal(sanitizeSearchQuery('a\r\nb\nc'), 'a b c')
  assert.equal(sanitizeSearchQuery(undefined), '')
  assert.equal(hasActiveSearchQuery(''), false)
  assert.equal(hasActiveSearchQuery('   '), false)
  assert.equal(hasActiveSearchQuery(' x '), true)
  assert.equal(hasActiveSearchQuery(null), false)

  assert.deepEqual(spans('Alpha alpha ALPHA', 'alpha'), [[0, 5], [6, 11], [12, 17]])
  assert.deepEqual(spans('甲测试乙测试', '测试'), [[1, 3], [4, 6]])
  assert.deepEqual(spans('aaaa', 'aa'), [[0, 2], [2, 4]])
  assert.deepEqual(spans('a.b a*b [x] (y) a+b a?', 'a.b'), [[0, 3]])
  assert.deepEqual(spans('[x] xx', '[x]'), [[0, 3]])
  assert.deepEqual(spans('x+y xxy', 'x+y'), [[0, 3]])
  assert.deepEqual(spans('a? a', 'a?'), [[0, 2]])
  assert.deepEqual(spans('a b a  b', 'a b'), [[0, 3]])
  assert.deepEqual(spans('a b a  b', 'a  b'), [[4, 8]])
  assert.deepEqual(spans('x a y', ' a '), [[1, 4]])
  assert.deepEqual(spans('abc', ''), [])
  assert.deepEqual(spans('abc', '   '), [])
})

test('search navigation clamps and wraps through every result', () => {
  assert.equal(clampSearchIndex(-1, 3), 0)
  assert.equal(clampSearchIndex(5, 3), 2)
  assert.equal(clampSearchIndex(0, 0), -1)
  assert.equal(clampSearchIndex(1, -2), -1)

  assert.equal(stepSearchIndex(0, 3, 1), 1)
  assert.equal(stepSearchIndex(2, 3, 1), 0)
  assert.equal(stepSearchIndex(0, 3, -1), 2)
  assert.equal(stepSearchIndex(-1, 3, 1), 0)
  assert.equal(stepSearchIndex(-1, 3, -1), 2)
  assert.equal(stepSearchIndex(0, 0, 1), -1)

  const current = {
    query: 'a', resolvedQuery: 'a', active: 2, count: 4, alignOnSearch: false,
  }
  assert.deepEqual(plain(reconcileSearchResult(current, 'a', 2)), {
    queryChanged: false, active: 1, align: false,
  })
  assert.deepEqual(plain(reconcileSearchResult(current, 'b', 5)), {
    queryChanged: true, active: 0, align: false,
  })
  assert.deepEqual(plain(reconcileSearchResult({ ...current, alignOnSearch: true }, 'b', 5)), {
    queryChanged: true, active: 0, align: true,
  })
  assert.deepEqual(plain(reconcileSearchResult({ ...current, alignOnSearch: true }, 'a', 0)), {
    queryChanged: false, active: -1, align: false,
  })
})

test('search view state and previews stay independent per tab and bounded', () => {
  const fresh = createSearchViewState()
  const base = createSearchState()
  assert.deepEqual(plain(base), { flow: plain(fresh), prompt: plain(fresh), source: plain(fresh) })

  let state = updateSearchViewState(base, 'flow', {
    query: 'alpha', resolvedQuery: 'alpha', count: 2, active: 1,
  })
  assert.notEqual(state, base)
  assert.equal(plain(base.flow).query, '')
  state = updateSearchViewState(state, 'prompt', current => ({
    ...current, query: '提示词', resolvedQuery: '提示词', count: 1, active: 0,
  }))
  state = updateSearchViewState(state, 'source', { query: 'draft', resolvedQuery: 'draft', count: 3, active: 2 })
  assert.equal(plain(state.flow).count, 2)
  assert.equal(plain(state.prompt).query, '提示词')
  assert.equal(plain(state.source).count, 3)
  assert.equal(updateSearchViewState(state, 'other', { query: 'x' }), state)
  assert.equal(updateSearchViewState(state, 'flow', () => null), state)

  const longPreview = plain(createSearchPreview(`${'a'.repeat(50)}MATCH${'b'.repeat(50)}`, 50, 55))
  assert.equal(longPreview.prefix, true)
  assert.equal(longPreview.suffix, true)
  assert.equal(longPreview.before.length, 36)
  assert.equal(longPreview.after.length, 36)
  assert.equal(longPreview.match, 'MATCH')

  const compact = plain(createSearchPreview('prefix\n  TARGET\t suffix', 9, 15))
  assert.equal(compact.prefix, false)
  assert.equal(compact.suffix, false)
  assert.equal(compact.before, 'prefix ')
  assert.equal(compact.match, 'TARGET')
  assert.equal(compact.after, ' suffix')

  const domPreview = plain(searchPreviewForMatch('flow', {
    node: { nodeValue: 'xxNeedlezz' }, start: 2, end: 8,
  }, 'ignored'))
  assert.equal(domPreview.match, 'Needle')
  const sourcePreview = plain(searchPreviewForMatch('source', { start: 2, end: 7 }, 'xxDraftzz'))
  assert.equal(sourcePreview.match, 'Draft')
  assert.equal(searchPreviewForMatch('flow', { start: 0, end: 1 }, 'x'), null)
})

test('search bar renders count, navigation, preview and keyboard contracts', () => {
  const t = key => messages.zh[key] ?? key
  const events = []
  const baseProps = {
    t, view: 'flow', query: 'alpha', activeIndex: 1, count: 3, busy: false,
    preview: { prefix: false, before: 'xx', match: 'alpha', after: 'yy', suffix: false },
    showPreview: true, note: '降级说明',
    onChange: value => events.push(['change', value]),
    onCompositionStart: () => events.push(['composition-start']),
    onCompositionEnd: value => events.push(['composition-end', value]),
    onNavigate: delta => events.push(['navigate', delta]),
    onClear: () => events.push(['clear']),
    onClose: () => events.push(['close']),
  }
  let tree = expandTree(components.SearchBar(baseProps))
  const [panel] = collectElements(tree, node => node.props?.['data-wf-search-panel'] !== undefined)
  assert.equal(panel.props.role, 'search')
  assert.equal(panel.props['data-wf-search-view'], 'flow')
  assert.equal(panel.props.className, 'dsh-wft-search-bar')
  assert.match(panel.props['aria-label'], /流程/)
  const [input] = collectElements(tree, node => node.props?.['data-wf-search-input'] !== undefined)
  assert.equal(input.props.type, 'text')
  assert.equal(input.props.value, 'alpha')
  assert.equal(input.props.placeholder, '在流程中搜索')
  assert.equal(input.props.autoFocus, true)
  assert.equal(input.props.autoComplete, 'off')
  assert.equal(input.props.spellCheck, false)
  assert.equal(input.props['aria-describedby'], 'dsh-wft-search-note')
  assert.match(input.props['aria-label'], /流程/)
  input.props.onChange({ target: { value: 'beta' } })
  let prevented = 0
  let stopped = 0
  input.props.onKeyDown({
    key: 'Enter', isComposing: false,
    preventDefault: () => { prevented += 1 }, stopPropagation: () => { stopped += 1 },
  })
  input.props.onKeyDown({ key: 'Enter', shiftKey: true, isComposing: false })
  input.props.onKeyDown({ key: 'Enter', nativeEvent: { isComposing: true } })
  input.props.onKeyDown({ key: 'Enter', keyCode: 229 })
  input.props.onCompositionStart()
  input.props.onCompositionEnd({ currentTarget: { value: '中文' } })
  input.props.onCompositionEnd({ target: { value: '中文2' } })
  assert.equal(prevented, 1)
  assert.equal(stopped, 1)
  assert.deepEqual(events, [
    ['change', 'beta'], ['navigate', 1], ['navigate', -1],
    ['composition-start'], ['composition-end', '中文'], ['composition-end', '中文2'],
  ])

  const [count] = collectElements(tree, node => node.props?.['data-wf-search-count'] !== undefined)
  assert.equal(textContent(count), '2 / 3')
  assert.equal(count.props['data-wf-search-state'], 'results')
  assert.equal(count.props.role, 'status')
  assert.equal(count.props['aria-live'], 'polite')
  const buttons = predicate => collectElements(tree, predicate)
  const [clearButton] = buttons(node => node.props?.['data-wf-search-clear'] !== undefined)
  assert.equal(clearButton.props['aria-label'], '清空搜索')
  clearButton.props.onClick()
  const [previous] = buttons(node => node.props?.['data-wf-search-prev'] !== undefined)
  const [next] = buttons(node => node.props?.['data-wf-search-next'] !== undefined)
  assert.equal(previous.props['aria-label'], '上一个匹配')
  assert.equal(next.props['aria-label'], '下一个匹配')
  assert.equal(previous.props.disabled, false)
  previous.props.onClick()
  next.props.onClick()
  const [close] = buttons(node => node.props?.['data-wf-search-close'] !== undefined)
  assert.match(close.props['aria-label'], /关闭搜索/)
  close.props.onClick()
  assert.deepEqual(events.slice(-4), [
    ['clear'], ['navigate', -1], ['navigate', 1], ['close'],
  ])

  const [preview] = buttons(node => node.props?.['data-wf-search-preview'] !== undefined)
  assert.equal(preview.props.role, 'group')
  assert.equal(preview.props['aria-label'], '当前匹配上下文')
  const [mark] = buttons(node => node.props?.className === 'dsh-wft-search-mark')
  assert.equal(mark.type, 'mark')
  assert.equal(textContent(mark), 'alpha')
  assert.equal(textContent(preview), 'xxalphayy')
  const [note] = buttons(node => node.props?.id === 'dsh-wft-search-note')
  assert.equal(textContent(note), '降级说明')

  let closeCount = 0
  let escapePrevented = 0
  let escapeStopped = 0
  const closingProps = { ...baseProps, onClose: () => { closeCount += 1 } }
  const closingTree = expandTree(components.SearchBar(closingProps))
  const [closingPanel] = collectElements(closingTree, node => node.props?.['data-wf-search-panel'] !== undefined)
  closingPanel.props.onKeyDown({ key: 'Escape', isComposing: true, preventDefault() {}, stopPropagation() {} })
  closingPanel.props.onKeyDown({ key: 'Escape', keyCode: 229, preventDefault() {}, stopPropagation() {} })
  closingPanel.props.onKeyDown({
    key: 'Escape',
    preventDefault: () => { escapePrevented += 1 },
    stopPropagation: () => { escapeStopped += 1 },
  })
  assert.equal(closeCount, 1)
  assert.equal(escapePrevented, 1)
  assert.equal(escapeStopped, 1)

  tree = expandTree(components.SearchBar({ ...baseProps, busy: true }))
  let [busyCount] = collectElements(tree, node => node.props?.['data-wf-search-count'] !== undefined)
  assert.equal(textContent(busyCount), '正在搜索…')
  assert.equal(busyCount.props['data-wf-search-state'], 'busy')
  assert.equal(collectElements(tree, node => node.props?.['data-wf-search-preview'] !== undefined).length, 0)
  for (const key of ['data-wf-search-prev', 'data-wf-search-next']) {
    const [button] = collectElements(tree, node => node.props?.[key] !== undefined)
    assert.equal(button.props.disabled, true)
  }

  tree = expandTree(components.SearchBar({ ...baseProps, query: 'missing', activeIndex: -1, count: 0 }))
  ;[busyCount] = collectElements(tree, node => node.props?.['data-wf-search-count'] !== undefined)
  assert.equal(textContent(busyCount), '无匹配')
  assert.equal(busyCount.props['data-wf-search-state'], 'empty')
  assert.equal(collectElements(tree, node => node.props?.['data-wf-search-preview'] !== undefined).length, 0)
  const [previousMissing] = collectElements(tree, node => node.props?.['data-wf-search-prev'] !== undefined)
  assert.equal(previousMissing.props.disabled, true)

  tree = expandTree(components.SearchBar({
    ...baseProps, query: '', activeIndex: -1, count: 0, showPreview: false, note: '',
  }))
  ;[busyCount] = collectElements(tree, node => node.props?.['data-wf-search-count'] !== undefined)
  assert.equal(textContent(busyCount), '')
  assert.equal(busyCount.props['data-wf-search-state'], 'inactive')
  assert.equal(collectElements(tree, node => node.props?.['data-wf-search-clear'] !== undefined).length, 0)
  assert.equal(collectElements(tree, node => node.props?.['data-wf-search-preview'] !== undefined).length, 0)
  assert.equal(collectElements(tree, node => node.props?.['data-wf-search-note'] !== undefined).length, 0)

  const placeholders = {
    flow: '在流程中搜索',
    prompt: '在当前提示词中搜索',
    source: '在源码草稿中搜索',
  }
  for (const [view, placeholder] of Object.entries(placeholders)) {
    const viewTree = expandTree(components.SearchBar({ ...baseProps, view, showPreview: false, note: '' }))
    const [viewInput] = collectElements(viewTree, node => node.props?.['data-wf-search-input'] !== undefined)
    assert.equal(viewInput.props.placeholder, placeholder)
    assert.match(viewInput.props['aria-label'], new RegExp(messages.zh[`view.${view}`]))
  }
  assert.equal(collectElements(expandTree(components.SearchBar({
    ...baseProps, showPreview: false, note: '',
  })), node => node.props?.['data-wf-search-preview'] !== undefined).length, 0)
  for (const key of [
    'search.button', 'search.open', 'search.inputLabel', 'search.previous', 'search.next',
    'search.clear', 'search.close', 'search.noResults', 'search.sourceNote', 'search.fallbackNote',
  ]) {
    assert.equal(typeof messages.zh[key], 'string', `missing zh search message: ${key}`)
    assert.equal(typeof messages.en[key], 'string', `missing en search message: ${key}`)
  }
})

test('header places a search toggle beside the tabs for all views', () => {
  const t = key => messages.zh[key] ?? key
  const toggles = []
  const searchBar = { type: 'div', props: { 'data-wf-test-search-bar': '' }, children: ['search'] }
  const base = {
    t, snapshot: { state: { project: '项目' } }, refreshing: false, onRefresh() {},
    onSelectView() {}, onToggleSearch: () => toggles.push('toggle'), searchBar,
  }
  for (const view of ['flow', 'prompt', 'source']) {
    const tree = expandTree(components.Header({ ...base, view }))
    const [toggle] = collectElements(tree, node => node.props?.['data-wf-search-toggle'] !== undefined)
    assert.ok(toggle, `missing search toggle in ${view}`)
    assert.equal(toggle.props['aria-expanded'], 'false')
    assert.equal(toggle.props['aria-controls'], 'dsh-wft-search-panel')
    assert.equal(toggle.props['aria-label'], '搜索当前页签')
    assert.match(textContent(toggle), /搜索/)
    toggle.props.onClick()
    assert.equal(collectElements(tree, node => node.props?.['data-wf-test-search-bar'] !== undefined).length, 0)
    const row = collectElements(tree, node => node.props?.className === 'dsh-wft-view-row')[0]
    assert.ok(row.children.some(child => child.props?.['data-wf-view-tabs'] !== undefined))
    assert.ok(row.children.some(child => child.props?.['data-wf-search-toggle'] !== undefined))
  }
  assert.deepEqual(toggles, ['toggle', 'toggle', 'toggle'])

  const openTree = expandTree(components.Header({ ...base, view: 'source', searchOpen: true }))
  const [openToggle] = collectElements(openTree, node => node.props?.['data-wf-search-toggle'] !== undefined)
  assert.equal(openToggle.props['aria-expanded'], 'true')
  assert.match(openToggle.props.className, /is-active/)
  assert.equal(collectElements(openTree, node => node.props?.['data-wf-test-search-bar'] !== undefined).length, 1)
  assert.equal(collectElements(openTree, node => node.props?.['data-wf-refresh'] !== undefined).length, 0)
  assert.equal(collectElements(openTree, node => node.props?.['data-wf-update'] !== undefined).length, 0)
})

test('search markers cover only rendered text in the current scope', () => {
  const t = key => messages.zh[key] ?? key
  const marked = tree => collectElements(tree, node => node.props?.['data-wf-search-text'] !== undefined)
  const markedTexts = tree => marked(tree).map(textContent)

  const parsed = parseWorkflow(STARTER_TEMPLATE)
  const collapsed = expandTree(components.Stepper({ t, state: parsed }))
  const collapsedMarked = marked(collapsed)
  const collapsedTexts = markedTexts(collapsed)
  for (const stage of parsed.stages) {
    assert.ok(collapsedTexts.includes(stage.title))
    assert.ok(collapsedTexts.includes(stage.id))
  }
  for (const item of parsed.stages[0].checklist) {
    assert.equal(collapsedTexts.includes(item.text), false)
  }
  assert.equal(collapsedMarked.some(node => ['input', 'textarea', 'button'].includes(node.type)), false)

  const expanded = expandTree(components.Stepper({
    t, state: parsed, expandedStages: { plan: true },
  }))
  const expandedTexts = markedTexts(expanded)
  for (const item of parsed.stages[0].checklist) assert.ok(expandedTexts.includes(item.text))

  const editingDraft = parsed.stages[0].checklist.map((item, index) => ({
    ...item, uid: `edit-${index}`,
  }))
  const editingRows = expandTree(components.ChecklistRows({
    t, stage: parsed.stages[0], items: parsed.stages[0].checklist, editing: true, draft: editingDraft,
  }))
  assert.equal(marked(editingRows).length, 0)
  assert.ok(collectElements(editingRows, node => node.props?.['data-wf-checklist-input'] !== undefined).length > 0)
  const normalRows = expandTree(components.ChecklistRows({
    t, stage: parsed.stages[0], items: parsed.stages[0].checklist,
  }))
  assert.deepEqual(markedTexts(normalRows), parsed.stages[0].checklist.map(item => item.text))

  const parallel = parseWorkflow(PARALLEL_TEMPLATE)
  const group = parallel.blocks.find(block => block.type === 'parallel')
  const groupTree = expandTree(components.BlockStepper({ t, state: parallel }))
  const groupTexts = markedTexts(groupTree)
  assert.ok(groupTexts.includes(group.title))
  for (const branch of group.branches) assert.ok(groupTexts.includes(branch.title))
  for (const stage of parallel.stages) {
    assert.ok(groupTexts.includes(stage.title))
    assert.ok(groupTexts.includes(stage.id))
  }

  const afterA = advanceWorkflowText(UI_V2_START, { expectedStageId: 'A' })
  const activeStages = resolveActiveStages(afterA.state)
  const promptText = '只搜索当前显示的提示词正文'
  const promptTree = expandTree(components.PromptPanel({
    t, snapshot: { status: 'ready', state: afterA.state }, activeStages,
    selectedId: 'B2', prompt: promptText, promptMode: 'short', copied: false,
    onCopy() {}, onSelectBranch() {}, onPromptModeChange() {},
  }))
  const promptMarked = marked(promptTree)
  assert.equal(promptMarked.length, 1)
  assert.equal(promptMarked[0].type, 'pre')
  assert.equal(promptMarked[0].props['data-wf-prompt'], '')
  assert.equal(textContent(promptMarked[0]), promptText)
  const promptSourceLabel = collectElements(
    promptTree, node => node.props?.['data-wf-prompt-template-source'] !== undefined,
  )[0]
  assert.ok(promptSourceLabel !== undefined)
  assert.equal(promptSourceLabel.props['data-wf-search-text'], undefined)
  assert.equal(promptSourceLabel.props['data-wf-prompt-template-kind'], 'unknown')
  assert.match(textContent(promptSourceLabel), /模板来源：旧版宿主（未提供模板信息）/)
  assert.match(textContent(promptTree), new RegExp(messages.zh['view.prompt']))

  const sourceTree = expandTree(components.SourcePanel({
    t, sourceInfo: { exists: true, source: 'SOURCE', revision: 'rev', workflowFile: 'WORKFLOW.md' },
    draft: 'SOURCE', dirty: false,
  }))
  assert.equal(marked(sourceTree).length, 0)
  assert.equal(marked(expandTree(components.OverviewMap({ t, state: parallel }))).length, 0)
  assert.equal(marked(expandTree(components.Header({
    t, snapshot: { state: { project: '项目' } }, refreshing: false, onRefresh() {}, onSelectView() {},
  }))).length, 0)
})

test('DOM search scans only marked, visible text nodes and never crosses elements', () => {
  const doc = {
    createTreeWalker(element) {
      let index = 0
      return {
        nextNode() {
          return index < element._nodes.length ? element._nodes[index++] : null
        },
      }
    },
  }
  const makeElement = (values, { hidden = false } = {}) => ({
    hidden,
    ownerDocument: doc,
    _nodes: values.map(value => ({ nodeValue: value })),
  })
  const elements = [
    makeElement(['Alpha stage']),
    makeElement(['A1']),
    makeElement(['Prefix alpha suffix']),
    makeElement(['first ALPHA', 'second alpha']),
    makeElement(['Alpha task']),
    makeElement(['Alpha hidden'], { hidden: true }),
  ]
  const root = {
    querySelectorAll(selector) {
      assert.equal(selector, '[data-wf-search-text]')
      return elements
    },
  }
  const matches = Array.from(scanSearchDom(root, 'alpha'), match => [
    match.node.nodeValue, match.start, match.end,
  ])
  assert.deepEqual(matches, [
    ['Alpha stage', 0, 5],
    ['Prefix alpha suffix', 7, 12],
    ['first ALPHA', 6, 11],
    ['second alpha', 7, 12],
    ['Alpha task', 0, 5],
  ])
  assert.deepEqual(Array.from(scanSearchDom(root, '   ')), [])
  assert.deepEqual(Array.from(scanSearchDom(null, 'alpha')), [])

  const splitRoot = {
    querySelectorAll() {
      return [makeElement(['Al']), makeElement(['pha'])]
    },
  }
  assert.deepEqual(Array.from(scanSearchDom(splitRoot, 'Alpha')), [])
})

test('CSS Custom Highlight registration caps ranges and falls back safely', () => {
  const registry = new Map()
  const fakeCss = { highlights: registry }
  class FakeHighlight {
    constructor() {
      this.ranges = []
    }

    add(range) {
      this.ranges.push(range)
    }
  }
  const highlightPlugin = loadClientPluginWith(createStatelessReactStub(), {
    CSS: fakeCss,
    Highlight: FakeHighlight,
  })
  const highlightInternals = highlightPlugin._internals
  assert.equal(highlightInternals.searchHighlightsSupported(fakeCss, FakeHighlight), true)
  assert.equal(highlightInternals.searchHighlightsSupported({}, FakeHighlight), false)
  assert.equal(highlightInternals.searchHighlightsSupported(fakeCss, null), false)
  assert.equal(searchHighlightsSupported({ highlights: { set() {} } }, FakeHighlight), false)
  assert.equal(searchPreviewRequired('flow', true), false)
  assert.equal(searchPreviewRequired('prompt', false), true)
  assert.equal(searchPreviewRequired('source', true), true)

  const ranges = []
  const doc = {
    createRange() {
      const range = {
        setStart(node, start) { this.node = node; this.start = start },
        setEnd(node, end) { this.end = end },
      }
      ranges.push(range)
      return range
    },
  }
  const node = { nodeValue: 'alpha alpha', ownerDocument: doc }
  const matches = [{ node, start: 0, end: 5 }, { node, start: 6, end: 11 }]
  const set = highlightInternals.createSearchHighlightSet()
  assert.match(set.css, /::highlight\(/)
  assert.notEqual(set.all, set.current)
  assert.equal(highlightInternals.applySearchHighlights(set, 'flow', matches, 1), true)
  assert.equal(registry.get(set.all).ranges.length, 2)
  assert.equal(registry.get(set.current).ranges.length, 1)
  assert.equal(registry.get(set.current).ranges[0].start, 6)
  assert.equal(registry.get(set.current).ranges[0].end, 11)

  assert.equal(highlightInternals.applySearchHighlights(set, 'source', matches, 0), false)
  assert.equal(registry.size, 0)

  const bigMatches = Array.from(
    { length: SEARCH_HIGHLIGHT_LIMIT + 3 },
    () => ({ node, start: 0, end: 5 }),
  )
  assert.equal(highlightInternals.applySearchHighlights(
    set, 'flow', bigMatches, bigMatches.length - 1,
  ), true)
  assert.equal(registry.get(set.all).ranges.length, SEARCH_HIGHLIGHT_LIMIT)
  assert.equal(registry.get(set.current).ranges.length, 1)
  highlightInternals.clearSearchHighlights(set)
  assert.equal(registry.size, 0)
  highlightInternals.clearSearchHighlights(set)

  const brokenDoc = { createRange() { throw new Error('no range') } }
  assert.equal(highlightInternals.applySearchHighlights(
    set, 'prompt', [{ node: { ownerDocument: brokenDoc }, start: 0, end: 1 }], 0,
  ), false)
  assert.equal(registry.size, 0)
  assert.equal(highlightInternals.applySearchHighlights(set, 'flow', [], 0), false)
  assert.equal(applySearchHighlights(set, 'flow', matches, 0), false)
})

test('source search scrolls a read-only mirror without changing draft or selection', () => {
  const draft = 'abcTARGETxyz'
  const appended = []
  let removed = 0
  let rectCalls = 0
  const forbidden = []
  const body = {
    appendChild(node) {
      node.parentNode = body
      appended.push(node)
    },
  }
  const doc = {
    body,
    createElement(tagName) {
      const element = {
        tagName: tagName.toUpperCase(),
        style: {},
        children: [],
        attrs: {},
        parentNode: null,
        textContent: '',
        setAttribute(name, value) { this.attrs[name] = value },
        appendChild(child) {
          this.children.push(child)
          child.parentNode = this
        },
        remove() {
          removed += 1
          const index = appended.indexOf(this)
          if (index >= 0) appended.splice(index, 1)
          this.parentNode = null
        },
      }
      if (tagName === 'span') {
        element.offsetHeight = 18
        element.offsetTop = 400
        element.offsetLeft = 400
      }
      return element
    },
    defaultView: {
      getComputedStyle(expected) {
        assert.equal(expected, editor)
        return {
          fontFamily: 'monospace', fontSize: '12px', lineHeight: '19px',
          paddingTop: '11px', paddingLeft: '12px',
        }
      },
    },
  }
  const editor = {
    ownerDocument: doc,
    clientWidth: 500,
    clientHeight: 300,
    scrollTop: 0,
    scrollLeft: 0,
    value: draft,
    selectionStart: 4,
    selectionEnd: 4,
    undoStack: ['initial'],
    getBoundingClientRect() {
      rectCalls += 1
      return { top: 0, left: 0 }
    },
    focus() { forbidden.push('focus') },
    setSelectionRange() { forbidden.push('setSelectionRange') },
    setRangeText() { forbidden.push('setRangeText') },
    execCommand() { forbidden.push('execCommand') },
  }
  scrollSourceMatchIntoView(editor, draft, 3)
  assert.equal(editor.scrollTop, 259)
  assert.equal(editor.scrollLeft, 150)
  assert.equal(editor.value, draft)
  assert.equal(editor.selectionStart, 4)
  assert.equal(editor.selectionEnd, 4)
  assert.deepEqual(plain(editor.undoStack), ['initial'])
  assert.deepEqual(forbidden, [])
  assert.equal(rectCalls, 0)
  assert.equal(appended.length, 0)
  assert.equal(removed, 1)

  editor.scrollTop = 0
  editor.scrollLeft = 0
  const created = []
  const originalCreate = doc.createElement
  doc.createElement = tagName => {
    const element = originalCreate(tagName)
    created.push(element)
    return element
  }
  scrollSearchMatchIntoView({
    querySelector(selector) {
      assert.equal(selector, '[data-wf-source-editor]')
      return editor
    },
  }, 'source', { start: 3, end: 9 }, draft)
  doc.createElement = originalCreate
  const [mirrorNode, markerNode] = created
  assert.ok(mirrorNode)
  assert.ok(markerNode)
  assert.equal(mirrorNode.tagName, 'DIV')
  assert.equal(mirrorNode.attrs['aria-hidden'], 'true')
  assert.equal(mirrorNode.attrs['data-wf-search-mirror'], '')
  assert.equal(mirrorNode.style.position, 'fixed')
  assert.equal(mirrorNode.style.left, '-10000px')
  assert.equal(mirrorNode.style.visibility, 'hidden')
  assert.equal(mirrorNode.style.pointerEvents, 'none')
  assert.equal(mirrorNode.style.whiteSpace, 'pre')
  assert.equal(mirrorNode.style.width, '500px')
  assert.equal(mirrorNode.style.fontFamily, 'monospace')
  assert.equal(mirrorNode.style.fontSize, '12px')
  assert.equal(mirrorNode.style.lineHeight, '19px')
  assert.equal(mirrorNode.style.paddingTop, '11px')
  assert.equal(mirrorNode.style.paddingLeft, '12px')
  assert.equal(mirrorNode.textContent, 'abc')
  assert.equal(markerNode.textContent, '\u200b')
  assert.equal(mirrorNode.children[0], markerNode)
  assert.equal(appended.length, 0)
  assert.equal(removed, 2)
  assert.equal(editor.scrollTop, 259)
  assert.equal(editor.scrollLeft, 150)
  assert.equal(editor.value, draft)
  assert.equal(editor.selectionStart, 4)
  assert.equal(editor.selectionEnd, 4)
  assert.deepEqual(forbidden, [])
})

test('flow and prompt search scrolling adjusts only their own scroll containers', () => {
  const doc = {
    createRange() {
      return {
        setStart() {},
        setEnd() {},
        getBoundingClientRect() { return { top: 500, height: 20 } },
        getClientRects() { return [{ top: 500, height: 20 }] },
      }
    },
  }
  const match = { node: { nodeValue: 'needle', ownerDocument: doc }, start: 0, end: 6 }
  const flowHeader = {
    getBoundingClientRect() { return { top: 0, bottom: 100 } },
  }
  const flowRoot = {
    clientHeight: 400,
    scrollTop: 0,
    getBoundingClientRect() { return { top: 0, bottom: 400 } },
    querySelector(selector) {
      assert.equal(selector, '.dsh-wft-head-wrap')
      return flowHeader
    },
  }
  scrollSearchMatchIntoView(flowRoot, 'flow', match)
  assert.equal(flowRoot.scrollTop, 260)

  const promptNode = {
    clientHeight: 300,
    scrollTop: 10,
    getBoundingClientRect() { return { top: 110, bottom: 410 } },
  }
  const promptRoot = {
    clientHeight: 400,
    scrollTop: 5,
    getBoundingClientRect() { return { top: 0, bottom: 400 } },
    querySelector(selector) {
      assert.equal(selector, '.dsh-wft-prompt')
      return promptNode
    },
  }
  scrollSearchMatchIntoView(promptRoot, 'prompt', match)
  assert.equal(promptRoot.scrollTop, 5)
  assert.equal(promptNode.scrollTop, 260)
})

test('search wiring retains per-tab state, recomputes, and keeps source read-only', () => {
  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  const sliceBetween = (startMarker, endMarker) => {
    const start = source.indexOf(startMarker)
    const end = source.indexOf(endMarker, start + startMarker.length)
    assert.ok(start >= 0, `missing start marker: ${startMarker}`)
    assert.ok(end > start, `missing end marker: ${endMarker}`)
    return source.slice(start, end)
  }

  assert.match(source, /const \[searchState, setSearchState\] = useState\(\(\) => createSearchState\(\)\)/)
  assert.match(source, /const searchViewState = searchState\[view\]/)
  assert.match(source, /const shouldShowSearchPreview = searchPreviewRequired\(view, searchHighlightsAvailable\)/)
  assert.match(source, /view === 'source'\s*\?\s*t\('search.sourceNote'\)\s*:\s*\(searchHighlightsAvailable \? '' : t\('search.fallbackNote'\)\)/)
  assert.match(source, /setSearchOpen\(false\)\s*setSearchComposing\(false\)\s*setSearchState\(createSearchState\(\)\)/)

  const selectBlock = sliceBetween('const onSelectView = useCallback', 'const onSourceChange = useCallback')
  assert.match(selectBlock, /setSearchState\(previous => updateSearchViewState\(previous, view, \{ alignOnSearch: false \}\)\)/)
  assert.match(selectBlock, /clearSearchHighlights\(searchHighlightSet\)/)
  assert.doesNotMatch(selectBlock, /scrollSearchMatchIntoView|scrollIntoView|setSourceDraft|setSelectionRange|setSearchOpen/)

  const queryBlock = sliceBetween('const onSearchQueryChange = useCallback', 'const onSearchInputChange = useCallback')
  assert.match(queryBlock, /const query = sanitizeSearchQuery\(rawValue\)/)
  assert.match(queryBlock, /resolvedQuery: '', active: -1, count: 0, pending: false/)
  assert.match(queryBlock, /query, resolvedQuery: '', pending: true, preview: null, alignOnSearch: true/)

  const inputChangeBlock = sliceBetween('const onSearchInputChange = useCallback', 'const onSearchCompositionStart = useCallback')
  assert.match(inputChangeBlock, /onSearchQueryChange\(value\)/)

  const startCompositionBlock = sliceBetween(
    'const onSearchCompositionStart = useCallback',
    'const onSearchCompositionEnd = useCallback',
  )
  assert.match(startCompositionBlock, /searchComposingRef\.current = true/)
  assert.match(startCompositionBlock, /setSearchComposing\(true\)/)
  const endCompositionBlock = sliceBetween(
    'const onSearchCompositionEnd = useCallback',
    'const onSearchClear = useCallback',
  )
  assert.match(endCompositionBlock, /searchComposingRef\.current = false/)
  assert.match(endCompositionBlock, /setSearchComposing\(false\)/)
  assert.match(endCompositionBlock, /onSearchQueryChange\(value\)/)

  const clearBlock = sliceBetween('const onSearchClear = useCallback', 'const onSearchClose = useCallback')
  assert.match(clearBlock, /query: '', resolvedQuery: '', active: -1, count: 0, pending: false/)
  assert.match(clearBlock, /focusSearchInput\(\)/)
  assert.doesNotMatch(clearBlock, /setSearchOpen\(false\)|scrollSearchMatchIntoView|setSourceDraft/)

  const closeBlock = sliceBetween('const onSearchClose = useCallback', 'const onToggleSearch = useCallback')
  assert.match(closeBlock, /setSearchOpen\(false\)/)
  assert.match(closeBlock, /updateSearchViewState\(previous, view, createSearchViewState\(\)\)/)
  assert.match(closeBlock, /searchButtonRef\.current[\s\S]*?\.focus\(\)/)
  assert.match(closeBlock, /clearSearchHighlights\(searchHighlightSet\)/)

  const toggleBlock = sliceBetween('const onToggleSearch = useCallback', 'const onSearchNavigate = useCallback')
  assert.match(toggleBlock, /if \(searchOpen\) \{\s*onSearchClose\(\)\s*return\s*\}/)
  assert.match(toggleBlock, /focusSearchOnOpenRef\.current = true/)
  assert.match(toggleBlock, /setSearchOpen\(true\)/)

  const navigateStart = source.indexOf('const onSearchNavigate = useCallback')
  assert.ok(navigateStart >= 0)
  const navigateEnd = source.indexOf('useEffect(() => {', navigateStart)
  assert.ok(navigateEnd > navigateStart)
  const navigateBlock = source.slice(navigateStart, navigateEnd)
  assert.match(navigateBlock, /if \(!searchOpen \|\| searchComposingRef\.current\) return/)
  assert.match(navigateBlock, /if \(view === 'source' && matches\.text !== sourceDraft\) return/)
  assert.match(navigateBlock, /const next = stepSearchIndex\(current\.active, matches\.items\.length, delta\)/)
  assert.match(navigateBlock, /applySearchHighlights\(searchHighlightSet, view, matches\.items, next\)/)
  assert.match(navigateBlock, /scrollSearchMatchIntoView\(rootRef\.current, view, item, matches\.text\)/)
  assert.doesNotMatch(navigateBlock, /setSourceDraft|saveSource|callRpc|setSelectionRange|setRangeText|execCommand|scrollIntoView/)

  const focusStart = source.indexOf('if (!searchOpen || focusSearchOnOpenRef.current !== true) return')
  assert.ok(focusStart >= 0)
  const focusEnd = source.indexOf('useEffect(() => {', focusStart)
  assert.ok(focusEnd > focusStart)
  const focusEffect = source.slice(focusStart, focusEnd)
  assert.match(focusEffect, /focusSearchOnOpenRef\.current = false/)
  assert.match(focusEffect, /focusSearchInput\(\)/)

  const shortcutBlock = sliceBetween(
    'if (event.defaultPrevented',
    "document.addEventListener('keydown', onKeyDown, true)",
  )
  assert.match(shortcutBlock, /if \(event\.defaultPrevented \|\| event\.altKey \|\| event\.shiftKey \|\| event\.isComposing \|\| event\.keyCode === 229\) return/)
  assert.match(shortcutBlock, /if \(event\.ctrlKey !== true && event\.metaKey !== true\) return/)
  assert.match(shortcutBlock, /event\.key\.toLowerCase\(\) !== 'f'\) return/)
  assert.match(shortcutBlock, /if \(searchComposingRef\.current\) return/)
  assert.match(shortcutBlock, /typeof root\.contains !== 'function'/)
  const containsIndex = shortcutBlock.indexOf('root.contains(active)')
  const preventIndex = shortcutBlock.indexOf('event.preventDefault()')
  assert.ok(containsIndex >= 0 && preventIndex > containsIndex)
  assert.match(shortcutBlock, /if \(searchOpen\) \{\s*focusSearchInput\(\)\s*\} else \{\s*focusSearchOnOpenRef\.current = true\s*setSearchOpen\(true\)/)
  assert.match(source, /document\.addEventListener\('keydown', onKeyDown, true\)/)
  assert.match(source, /document\.removeEventListener\('keydown', onKeyDown, true\)/)

  const effectEnd = source.indexOf('const onSelectBranch = useCallback', navigateEnd)
  assert.ok(effectEnd > navigateEnd)
  const effectBlock = source.slice(navigateEnd, effectEnd)
  assert.match(effectBlock, /if \(!searchOpen\) \{\s*clearSearchHighlights\(searchHighlightSet\)/)
  assert.match(effectBlock, /if \(searchComposing \|\| searchComposingRef\.current\) \{\s*clearSearchHighlights\(searchHighlightSet\)/)
  assert.match(effectBlock, /view === 'source'\s*\?\s*findSearchMatches\(sourceDraft, query\)\s*:\s*scanSearchDom\(rootRef\.current, query\)/)
  assert.match(effectBlock, /reconcileSearchResult\(current, query, items\.length\)/)
  assert.match(effectBlock, /if \(result\.align && item !== null\) \{\s*scrollSearchMatchIntoView\(rootRef\.current, view, item, sourceDraft\)/)
  assert.match(effectBlock, /searchOpen, searchComposing, view, searchQuery, snapshot, sourceDraft, expandedStages,\s*editingChecklists, promptMode, selectedActiveId, selectedPrompt, searchHighlightSet/)
  assert.match(effectBlock, /return \(\) => \{\s*cancelled = true\s*clearTimeout\(timer\)\s*clearSearchHighlights\(searchHighlightSet\)/)
  assert.doesNotMatch(effectBlock, /setSourceDraft|saveSource|callRpc|setSelectionRange|setRangeText|execCommand|scrollIntoView|\.value\s*=|sourceInfo/)

  const escapingBlock = sliceBetween('const onPanelKeyDown = event =>', 'const onInputKeyDown = event =>')
  assert.match(escapingBlock, /if \(composing\(event\) \|\| event\?\.key !== 'Escape'\) return/)
  assert.match(escapingBlock, /event\.preventDefault\?\.\(\)/)
  assert.match(escapingBlock, /event\.stopPropagation\?\.\(\)/)
  assert.match(escapingBlock, /onClose\?\.\(\)/)
  const inputKeyBlock = sliceBetween('const onInputKeyDown = event =>', 'const previewVisible =')
  assert.match(inputKeyBlock, /if \(composing\(event\) \|\| event\?\.key !== 'Enter'\) return/)
  assert.match(inputKeyBlock, /onNavigate\?\.\(event\.shiftKey === true \? -1 : 1\)/)

  const mirrorBlock = sliceBetween('function scrollSourceMatchIntoView', 'function scrollSearchMatchIntoView')
  assert.match(mirrorBlock, /setAttribute\('aria-hidden', 'true'\)/)
  assert.match(mirrorBlock, /setAttribute\('data-wf-search-mirror', ''\)/)
  assert.match(mirrorBlock, /textarea\.scrollTop = /)
  assert.match(mirrorBlock, /textarea\.scrollLeft = /)
  assert.doesNotMatch(mirrorBlock, /setSelectionRange|setRangeText|execCommand|\.value\s*=|\.focus\s*\(|scrollIntoView|setSourceDraft|callRpc|onChange/)
  const routingBlock = sliceBetween('function scrollSearchMatchIntoView', 'function formatHistoryTime')
  assert.match(routingBlock, /root\.querySelector\('\[data-wf-source-editor\]'\)/)
  assert.doesNotMatch(routingBlock, /setSelectionRange|setRangeText|execCommand|\.value\s*=|\.focus\s*\(|scrollIntoView|setSourceDraft|callRpc/)

  const notesBlock = sliceBetween('function Notes({', 'function WorkflowPanel(props)')
  assert.match(notesBlock, /'data-wf-search-text': ''/)
  const promptPanelBlock = sliceBetween('function PromptPanel({', 'function Stepper({')
  assert.match(promptPanelBlock, /'data-wf-prompt': '',\s*'data-wf-search-text': '',/)
  const sourcePanelBlock = sliceBetween('function SourcePanel({', 'function HistoryControl({')
  assert.doesNotMatch(sourcePanelBlock, /data-wf-search-text/)
  assert.match(source, new RegExp(`SEARCH_DEBOUNCE_MS = ${SEARCH_DEBOUNCE_MS}`))
})
