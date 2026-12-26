import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'
import { parseWorkflow } from '../lib/workflow.js'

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
    createElement() { return null },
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
}

const en = {
  'notice.completed': 'Completed: ',
  'notice.next': ' → Current stage: ',
  'notice.allDone': ' · Every stage is complete',
  'notice.noNext': ' · No later pending stage exists. Pending stages remain, so set the next active stage manually.',
}

const plugin = loadClientPlugin()
const { advanceActionKey, transitionNotice, isCompleteState, STARTER_TEMPLATE, messages } = plugin._internals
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
