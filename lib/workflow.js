/**
 * Pure WORKFLOW.md contract logic. This module has no DSH dependency so the
 * parser, prompt builder, and surgical status writer can be tested with Node.
 */
import { createHash } from 'node:crypto'
import yaml from '../vendor/yaml/dist/index.js'

const { isMap, isScalar, isSeq, parseDocument } = yaml

export const STATUSES = Object.freeze(['pending', 'active', 'done'])
export const MAX_WORKFLOW_BYTES = 1024 * 1024
export const STAGE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/

const FIELD_ALIASES = {
  goal: ['目标', '阶段目标', 'goal', 'objective'],
  boundary: ['边界', '职责边界', '范围边界', '边界范围', 'boundary', 'scope'],
  outputs: ['产出', '输出', '必须产出', '交付物', '输出要求', 'outputs', 'output', 'deliverables'],
  acceptance: ['验收标准', '验收', '完成标准', '接受标准', 'acceptance', 'acceptancecriteria', 'definitionofdone'],
}

const REQUIRED_DETAIL_FIELDS = ['goal', 'boundary', 'outputs', 'acceptance']
const STATUS_LABELS_ZH = { pending: '未开始', active: '进行中', done: '已完成' }

/** An expected, user-presentable workflow failure. */
export class WorkflowError extends Error {
  /**
   * @param {string} code stable machine code
   * @param {string} message concise Chinese diagnostic
   * @param {Record<string, unknown>} [details] optional structured context
   */
  constructor(code, message, details = {}) {
    super(message)
    this.name = 'WorkflowError'
    this.code = code
    this.details = details
  }
}

/** @param {string} source text to fingerprint */
export function revisionOf(source) {
  return createHash('sha256').update(source, 'utf8').digest('hex')
}

/**
 * Locate the YAML frontmatter without normalizing any source text.
 * @param {string} source complete Markdown source
 */
export function splitFrontmatter(source) {
  if (typeof source !== 'string') throw new WorkflowError('INVALID_SOURCE', 'WORKFLOW.md 的内容不是文本。')
  let offset = 0
  if (source.charCodeAt(0) === 0xfeff) offset = 1
  const opening = /^---[ \t]*(?:\r?\n|$)/.exec(source.slice(offset))
  if (opening === null || opening[0] === '---') {
    throw new WorkflowError('MISSING_FRONTMATTER', 'WORKFLOW.md 必须从 --- 包围的 YAML frontmatter 开始。')
  }
  const frontmatterStart = offset + opening[0].length
  const closing = /^(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/gm
  closing.lastIndex = frontmatterStart
  const match = closing.exec(source)
  if (match === null) {
    throw new WorkflowError('UNCLOSED_FRONTMATTER', 'WORKFLOW.md 的 YAML frontmatter 缺少结束分隔线 ---。')
  }
  return {
    bomOffset: offset,
    openingEnd: frontmatterStart,
    frontmatterStart,
    frontmatterEnd: match.index,
    frontmatter: source.slice(frontmatterStart, match.index),
    closingStart: match.index,
    closingEnd: match.index + match[0].length,
    body: source.slice(match.index + match[0].length),
  }
}

/** @param {unknown} value */
function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** @param {string} heading */
function normalizeHeading(heading) {
  return heading
    .replace(/[*_`~]/g, '')
    .replace(/[：:]/g, '')
    .replace(/^\s*\d+\s*[.、)]\s*/, '')
    .replace(/\s+/g, '')
    .toLowerCase()
}

/** @param {string} heading */
function fieldForHeading(heading) {
  const normalized = normalizeHeading(heading)
  for (const field of REQUIRED_DETAIL_FIELDS) {
    if (FIELD_ALIASES[field].some(alias => normalized === alias || normalized.startsWith(alias + '（') || normalized.startsWith(alias + '('))) {
      return field
    }
  }
  return undefined
}

/**
 * Find unindented ATX headings outside fenced code blocks. Each heading owns
 * the lines after it until the next heading of the same or a higher level.
 * @param {string} body
 */
function scanHeadings(body) {
  const lines = body.match(/[^\n]*(?:\n|$)/g) ?? []
  if (lines.at(-1) === '') lines.pop()
  /** @type {{level:number,text:string,start:number,lineEnd:number,end:number}[]} */
  const result = []
  let offset = 0
  let fence
  for (const rawLine of lines) {
    const line = rawLine.replace(/\r?\n$/, '')
    const fenceMatch = /^[ ]{0,3}(`{3,}|~{3,})/.exec(line)
    if (fence !== undefined) {
      if (fenceMatch !== null && fenceMatch[1][0] === fence[0] && fenceMatch[1].length >= fence.length
        && line.slice(fenceMatch[0].length).trim() === '') fence = undefined
    } else if (fenceMatch !== null) {
      fence = fenceMatch[1]
    } else {
      const heading = /^(#{1,6})[ \t]+(.+?)[ \t]*#*[ \t]*$/.exec(line)
      if (heading !== null) {
        result.push({
          level: heading[1].length,
          text: heading[2].trim(),
          start: offset,
          lineEnd: offset + rawLine.length,
          end: body.length,
        })
      }
    }
    offset += rawLine.length
  }
  for (let index = 0; index < result.length; index += 1) {
    for (let later = index + 1; later < result.length; later += 1) {
      if (result[later].level <= result[index].level) {
        result[index].end = result[later].start
        break
      }
    }
  }
  return result
}

/** @param {string} value */
function trimBlankLines(value) {
  return value.replace(/^(?:[ \t]*\r?\n)+/, '').replace(/(?:\r?\n[ \t]*)+$/, '').trimEnd()
}

/**
 * Read structured stage details from H2 sections identified by stage id (or,
 * when no id heading exists, by exact title). Details use H3 headings.
 * @param {string} body
 * @param {{id:string,title:string}[]} stages
 */
function extractDetails(body, stages) {
  const headings = scanHeadings(body)
  const h2 = headings.filter(heading => heading.level === 2)
  const used = new Set()
  const detailsById = new Map()
  for (const stage of stages) {
    const idPattern = new RegExp(`^${stage.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:\\s*(?:[:：—–-]|\\s).*)?$`)
    let section = h2.find(heading => idPattern.test(heading.text.trim()))
    if (section === undefined) section = h2.find(heading => heading.text.trim() === stage.title)
    if (section === undefined || used.has(section)) {
      detailsById.set(stage.id, {})
      continue
    }
    used.add(section)
    const sectionText = body.slice(section.lineEnd, section.end)
    const inner = headings.filter(heading => heading.level === 3 && heading.start >= section.lineEnd && heading.start < section.end)
    /** @type {Record<string,string>} */
    const fields = {}
    for (const heading of inner) {
      const field = fieldForHeading(heading.text)
      if (field === undefined) continue
      const value = trimBlankLines(body.slice(heading.lineEnd, heading.end))
      if (value === '') continue
      fields[field] = fields[field] === undefined ? value : `${fields[field]}\n\n${value}`
    }
    if (inner.length === 0) {
      const whole = trimBlankLines(sectionText)
      if (whole !== '') fields.goal = whole
    } else if (Object.keys(fields).length === 0) {
      const intro = trimBlankLines(body.slice(section.lineEnd, inner[0].start))
      if (intro !== '') fields.goal = intro
    }
    detailsById.set(stage.id, fields)
  }
  return detailsById
}

/** @param {string} code @param {string} message @param {Record<string, unknown>} [details] */
function fail(code, message, details = {}) {
  throw new WorkflowError(code, message, details)
}

/**
 * Parse and validate the frontmatter plus human-readable stage sections.
 * Unknown top-level keys are preserved and ignored.
 * @param {string} source WORKFLOW.md source
 */
export function parseWorkflow(source) {
  const split = splitFrontmatter(source)
  const document = parseDocument(split.frontmatter, {
    prettyErrors: false,
    uniqueKeys: true,
    strict: true,
    maxAliasCount: 100,
  })
  if (document.errors.length > 0) {
    const first = document.errors[0]
    fail('YAML_PARSE_ERROR', `YAML frontmatter 解析失败：${first.message}`, {
      line: first.linePos?.[0]?.line,
      column: first.linePos?.[0]?.col,
    })
  }
  let data
  try {
    data = document.toJS({ maxAliasCount: 100 })
  } catch (error) {
    fail('YAML_PARSE_ERROR', `YAML frontmatter 解析失败：${error instanceof Error ? error.message : String(error)}`)
  }
  if (!isRecord(data)) fail('INVALID_FRONTMATTER', 'YAML frontmatter 顶层必须是键值映射。')
  if (data.version !== 1) {
    fail('UNSUPPORTED_VERSION', `仅支持 version: 1 的 WORKFLOW.md，当前值为 ${JSON.stringify(data.version)}。`)
  }
  if (typeof data.workflow !== 'string' || data.workflow.trim() === '') {
    fail('INVALID_WORKFLOW', 'frontmatter 缺少非空字符串 workflow。')
  }
  if (typeof data.project !== 'string' || data.project.trim() === '') {
    fail('INVALID_PROJECT', 'frontmatter 缺少非空字符串 project。')
  }
  const notes = data.notes ?? []
  if (!Array.isArray(notes) || notes.some(note => typeof note !== 'string')) {
    fail('INVALID_NOTES', 'frontmatter 的 notes 必须是字符串列表。')
  }
  if (!Array.isArray(data.stages) || data.stages.length === 0) {
    fail('INVALID_STAGES', 'frontmatter 的 stages 必须是非空列表。')
  }
  const ids = new Set()
  const stages = data.stages.map((raw, index) => {
    if (!isRecord(raw)) fail('INVALID_STAGE', `stages[${index}] 必须是映射。`)
    if (typeof raw.id !== 'string' || !STAGE_ID_PATTERN.test(raw.id)) {
      fail('INVALID_STAGE_ID', `stages[${index}].id 必须匹配 ${STAGE_ID_PATTERN}。`)
    }
    if (ids.has(raw.id)) fail('DUPLICATE_STAGE_ID', `stages 中存在重复的 id：${raw.id}。`)
    ids.add(raw.id)
    if (typeof raw.title !== 'string' || raw.title.trim() === '') {
      fail('INVALID_STAGE_TITLE', `阶段 ${raw.id} 缺少非空字符串 title。`)
    }
    if (!STATUSES.includes(raw.status)) {
      fail('INVALID_STAGE_STATUS', `阶段 ${raw.id} 的 status 必须是 pending、active 或 done，当前值为 ${JSON.stringify(raw.status)}。`)
    }
    return { id: raw.id, title: raw.title.trim(), status: raw.status }
  })
  const activeStages = stages.filter(stage => stage.status === 'active')
  if (activeStages.length > 1) {
    fail('MULTIPLE_ACTIVE_STAGES', `WORKFLOW.md 同时有 ${activeStages.length} 个 active 阶段；请只保留一个进行中阶段。`)
  }
  const details = extractDetails(split.body, stages)
  const warnings = []
  const enriched = stages.map((stage, index) => {
    const detail = details.get(stage.id) ?? {}
    const missingFields = REQUIRED_DETAIL_FIELDS.filter(field => typeof detail[field] !== 'string' || detail[field].trim() === '')
    if (missingFields.length > 0) {
      warnings.push({
        code: 'DETAILS_INCOMPLETE',
        stageId: stage.id,
        fields: missingFields,
        message: `阶段「${stage.title}」的正文缺少：${missingFields.join('、')}；生成提示词时将使用通用兜底。`,
      })
    }
    return {
      ...stage,
      index,
      ...Object.fromEntries(REQUIRED_DETAIL_FIELDS.map(field => [field, typeof detail[field] === 'string' ? detail[field].trim() : ''])),
      missingFields,
    }
  })
  const activeIndex = enriched.findIndex(stage => stage.status === 'active')
  const state = {
    workflow: data.workflow.trim(),
    version: data.version,
    project: data.project.trim(),
    notes: notes.map(note => note.trim()).filter(Boolean),
    stages: enriched,
    activeIndex,
    activeStageId: activeIndex === -1 ? null : enriched[activeIndex].id,
    counts: {
      total: enriched.length,
      done: enriched.filter(stage => stage.status === 'done').length,
      active: activeIndex === -1 ? 0 : 1,
      pending: enriched.filter(stage => stage.status === 'pending').length,
    },
    warnings,
  }
  return state
}

/**
 * Read-only recovery for a damaged frontmatter. HTML comments carry JSON stage
 * records in the Markdown body; the fallback never writes the file.
 * @param {string} source
 * @param {{fallbackProject?:string}} [options]
 */
export function parseBodyMarkerFallback(source, options = {}) {
  const pattern = /<!--\s*workflow-stage\s+(\{[\s\S]*?\})\s*-->/g
  const markers = [...source.matchAll(pattern)]
  if (markers.length === 0) return undefined
  const rawStages = markers.map((match, index) => {
    let value
    try { value = JSON.parse(match[1]) } catch {
      fail('BODY_MARKER_ERROR', `正文 workflow-stage 标记 #${index + 1} 不是合法 JSON。`)
    }
    if (!isRecord(value)) fail('BODY_MARKER_ERROR', `正文 workflow-stage 标记 #${index + 1} 必须是 JSON 对象。`)
    if (typeof value.id !== 'string' || !STAGE_ID_PATTERN.test(value.id)) fail('BODY_MARKER_ERROR', `正文标记 #${index + 1} 的 id 无效。`)
    if (typeof value.title !== 'string' || value.title.trim() === '') fail('BODY_MARKER_ERROR', `正文标记 #${index + 1} 的 title 无效。`)
    if (!STATUSES.includes(value.status)) fail('BODY_MARKER_ERROR', `正文标记 #${index + 1} 的 status 无效。`)
    return value
  })
  if (new Set(rawStages.map(stage => stage.id)).size !== rawStages.length) fail('BODY_MARKER_ERROR', '正文 workflow-stage 标记包含重复 id。')
  if (rawStages.filter(stage => stage.status === 'active').length > 1) fail('BODY_MARKER_ERROR', '正文 workflow-stage 标记包含多个 active 阶段。')
  const details = extractDetails(source, rawStages)
  const warnings = [{
    code: 'BODY_MARKER_FALLBACK',
    message: 'YAML frontmatter 无法使用，当前仅从正文 workflow-stage 标记以只读方式恢复。修复 frontmatter 后才能推进阶段。',
  }]
  const stages = rawStages.map((stage, index) => {
    const detail = details.get(stage.id) ?? {}
    const fields = {}
    for (const field of REQUIRED_DETAIL_FIELDS) {
      const dataValue = typeof stage[field] === 'string' && stage[field].trim() !== '' ? stage[field].trim() : undefined
      const detailValue = typeof detail[field] === 'string' && detail[field].trim() !== '' ? detail[field].trim() : undefined
      fields[field] = detailValue ?? dataValue ?? ''
    }
    const missingFields = REQUIRED_DETAIL_FIELDS.filter(field => fields[field] === '')
    if (missingFields.length > 0) warnings.push({ code: 'DETAILS_INCOMPLETE', stageId: stage.id, fields: missingFields })
    return { id: stage.id, title: stage.title.trim(), status: stage.status, index, ...fields, missingFields }
  })
  const activeIndex = stages.findIndex(stage => stage.status === 'active')
  const notes = Array.isArray(rawStages[0].notes) && rawStages[0].notes.every(note => typeof note === 'string')
    ? rawStages[0].notes
    : []
  return {
    workflow: typeof rawStages[0].workflow === 'string' ? rawStages[0].workflow : 'recovered-from-body-markers',
    version: 1,
    project: typeof rawStages[0].project === 'string' && rawStages[0].project.trim() !== ''
      ? rawStages[0].project.trim()
      : (options.fallbackProject ?? '未命名项目'),
    notes,
    stages,
    activeIndex,
    activeStageId: activeIndex === -1 ? null : stages[activeIndex].id,
    counts: {
      total: stages.length,
      done: stages.filter(stage => stage.status === 'done').length,
      active: activeIndex === -1 ? 0 : 1,
      pending: stages.filter(stage => stage.status === 'pending').length,
    },
    warnings,
  }
}

/**
 * Parse normally; on failure try the body-marker recovery. This is the shape
 * consumed by the Host service and UI.
 * @param {string} source
 * @param {{fallbackProject?:string, fileLabel?:string}} [options]
 */
export function inspectWorkflowSource(source, options = {}) {
  try {
    const state = parseWorkflow(source)
    const prompt = state.activeIndex === -1 ? null : generateStagePrompt(state, { workflowFile: options.fileLabel ?? 'WORKFLOW.md' })
    return { status: 'ready', state, prompt, error: null, warnings: state.warnings, revision: revisionOf(source) }
  } catch (error) {
    if (!(error instanceof WorkflowError)) throw error
    let fallback
    try {
      fallback = parseBodyMarkerFallback(source, options)
    } catch (fallbackError) {
      if (!(fallbackError instanceof WorkflowError)) throw fallbackError
      return { status: 'error', state: null, prompt: null, error: toPublicError(fallbackError), warnings: [] }
    }
    if (fallback === undefined) {
      return { status: 'error', state: null, prompt: null, error: toPublicError(error), warnings: [] }
    }
    let prompt = null
    try {
      prompt = fallback.activeIndex === -1 ? null : generateStagePrompt(fallback, { workflowFile: options.fileLabel ?? 'WORKFLOW.md' })
    } catch { /* details are completed with prompt fallbacks */ }
    return {
      status: 'fallback',
      state: fallback,
      prompt,
      error: toPublicError(error),
      warnings: fallback.warnings,
      revision: revisionOf(source),
    }
  }
}

/** @param {unknown} error */
function toPublicError(error) {
  if (error instanceof WorkflowError) return { code: error.code, message: error.message, details: error.details }
  return { code: 'INTERNAL_ERROR', message: error instanceof Error ? error.message : String(error), details: {} }
}

/** @param {string} value */
function orFallback(value, fallback) {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : fallback
}

/**
 * Build a self-contained task prompt for the active stage. It intentionally
 * mentions no DSH tools or conversation history and makes no external AI call.
 * @param {ReturnType<typeof parseWorkflow>} state
 * @param {{workflowFile?:string}} [options]
 */
export function generateStagePrompt(state, options = {}) {
  if (!isRecord(state) || !Array.isArray(state.stages)) throw new WorkflowError('INVALID_STATE', '无法从无效状态生成提示词。')
  const index = state.stages.findIndex(stage => stage.status === 'active')
  if (index === -1) return null
  const stage = state.stages[index]
  const previous = index > 0 ? state.stages[index - 1] : undefined
  const workflowFile = options.workflowFile ?? 'WORKFLOW.md'
  let precondition
  if (previous === undefined) precondition = '这是工作流的首个阶段，没有前置阶段。'
  else if (previous.status === 'done') precondition = `前置阶段「${previous.title}」（${previous.id}）已完成（status: done）。前置阶段已完成，可以开始本阶段。`
  else precondition = `前置阶段「${previous.title}」（${previous.id}）尚未完成，当前状态为 ${previous.status}。请先完成前置阶段并取得用户确认；在它标记为 done 前，不要开始本阶段。`
  const goal = orFallback(stage.goal, `完成「${stage.title}」阶段的目标，并使成果能够由用户评审。`)
  const boundary = orFallback(stage.boundary, '只做本阶段职责范围内的工作；不要提前进入后续阶段，不要修改 WORKFLOW.md 中的阶段状态。')
  const outputs = orFallback(stage.outputs, `形成「${stage.title}」阶段可评审、可复核的交付物，并列出新增或修改的文件。`)
  const acceptance = orFallback(stage.acceptance, '逐项对照本阶段目标与边界自检；交付物完整、结果可复核，并明确报告验证方式和尚未确认的事项。')
  const notes = state.notes.length === 0
    ? '- 项目未声明额外注意事项。'
    : state.notes.map((note, noteIndex) => `${noteIndex + 1}. ${note}`).join('\n')
  return [
    `# 软件开发任务：${state.project} — ${stage.title}`,
    '',
    '你正在协助推进一个软件项目的开发工作流。请把下面内容当作独立任务说明执行；它不依赖任何特定对话历史、插件、会话记忆或专用工具。',
    '',
    '## 项目上下文',
    `- 项目：${state.project}`,
    `- 工作流：${state.workflow}（version ${state.version}）`,
    `- 工作流文件：${workflowFile}`,
    `- 当前阶段：第 ${index + 1}/${state.stages.length} 阶段，${stage.title}（${stage.id}）`,
    '',
    '### 项目注意事项',
    notes,
    '',
    '## 当前阶段的目标与边界',
    `### 目标`,
    goal,
    '',
    `### 边界`,
    boundary,
    '',
    '## 前置条件检查',
    `- ${precondition}`,
    `- 当前阶段在 WORKFLOW.md 中的状态为 active。开始工作前先核对项目现状；如果实际状态或前置条件与此不符，请先指出阻塞并请求用户确认，不要自行假设。`,
    '',
    '## 输出要求与验收标准',
    `### 必须产出`,
    outputs,
    '',
    `### 验收标准`,
    acceptance,
    '',
    '## 执行约定',
    '- 先阅读与当前阶段相关的现有代码、文档和配置，沿用项目已有约定；不要虚构不存在的文件、接口或历史结论。',
    '- 只完成当前阶段。遇到规范歧义、越界改动或需要用户决策的事项时，明确列出并请求确认。',
    '- 完成前逐项对照验收标准自检。最终报告请列出：产出文件、执行过的验证及结果、未验证或待用户确认的事项。',
    '- 不要修改 WORKFLOW.md 的阶段状态。外部工作完成后，由用户回到 Workflow 面板手动标记本阶段完成并推进。',
    '',
  ].join('\n')
}

/** @param {string} source @param {string} id */
function statusNodesFor(source, id) {
  const split = splitFrontmatter(source)
  const doc = parseDocument(split.frontmatter, { prettyErrors: false, uniqueKeys: true, strict: true, maxAliasCount: 100 })
  if (doc.errors.length > 0) fail('YAML_PARSE_ERROR', `YAML frontmatter 解析失败：${doc.errors[0].message}`)
  const root = doc.contents
  if (!isMap(root)) fail('INVALID_FRONTMATTER', 'YAML frontmatter 顶层必须是键值映射。')
  const stagesPair = root.items.find(pair => isScalar(pair.key) && pair.key.value === 'stages')
  if (stagesPair === undefined || !isSeq(stagesPair.value)) fail('INVALID_STAGES', 'frontmatter 的 stages 必须是非空列表。')
  /** @type {Map<string,{node:import('yaml').Scalar,raw:string}>} */
  const result = new Map()
  for (const item of stagesPair.value.items) {
    if (!isMap(item)) fail('INVALID_STAGE', 'stages 的每一项必须是映射。')
    const idPair = item.items.find(pair => isScalar(pair.key) && pair.key.value === 'id')
    const statusPair = item.items.find(pair => isScalar(pair.key) && pair.key.value === 'status')
    if (idPair === undefined || !isScalar(idPair.value) || typeof idPair.value.value !== 'string') fail('INVALID_STAGE_ID', '阶段缺少合法 id。')
    if (statusPair === undefined || !isScalar(statusPair.value)) fail('INVALID_STAGE_STATUS', `阶段 ${idPair.value.value} 缺少标量 status。`)
    const node = statusPair.value
    if (!Array.isArray(node.range) || node.type !== 'PLAIN') {
      fail('UNSUPPORTED_STATUS_STYLE', `阶段 ${idPair.value.value} 的 status 必须写成不带引号的 pending、active 或 done。`)
    }
    const raw = split.frontmatter.slice(node.range[0], node.range[1])
    if (raw !== node.value) fail('STATUS_RANGE_ERROR', `无法定位阶段 ${idPair.value.value} 的原始 status 文本，未写入文件。`)
    result.set(idPair.value.value, { node, raw })
  }
  return { split, result }
}

/**
 * Mark the active stage done and activate the next pending stage in order.
 * Only the text spans of those frontmatter `status` scalars are replaced.
 * @param {string} source original WORKFLOW.md
 * @param {{expectedStageId?:string, expectedRevision?:string, fallbackProject?:string, fileLabel?:string}} [options]
 */
export function advanceWorkflowText(source, options = {}) {
  const state = parseWorkflow(source)
  const revision = revisionOf(source)
  if (options.expectedRevision !== undefined && options.expectedRevision !== revision) {
    fail('STALE_REVISION', 'WORKFLOW.md 已被其他操作或工具修改，请刷新后重试。', { currentRevision: revision })
  }
  const current = state.activeIndex === -1 ? undefined : state.stages[state.activeIndex]
  if (current === undefined) fail('NO_ACTIVE_STAGE', '当前没有 active 阶段，无法推进。请先在 WORKFLOW.md 中设置一个 active 阶段。')
  if (options.expectedStageId !== undefined && options.expectedStageId !== current.id) {
    fail('STALE_STAGE', `当前 active 阶段已是「${current.title}」，请刷新后重试。`, { activeStageId: current.id })
  }
  const next = state.stages.slice(state.activeIndex + 1).find(stage => stage.status === 'pending')
  const { split, result } = statusNodesFor(source, current.id)
  const edits = []
  for (const [id, status] of [[current.id, 'done'], ...(next === undefined ? [] : [[next.id, 'active']])]) {
    const target = result.get(id)
    if (target === undefined) fail('STATUS_RANGE_ERROR', `无法定位阶段 ${id} 的 status，未写入文件。`)
    edits.push({ start: split.frontmatterStart + target.node.range[0], end: split.frontmatterStart + target.node.range[1], expect: target.raw, value: status })
  }
  let updated = source
  for (const edit of edits.sort((left, right) => right.start - left.start)) {
    if (updated.slice(edit.start, edit.end) !== edit.expect) fail('STATUS_RANGE_ERROR', 'status 文本范围与预期不符，未写入文件。')
    updated = updated.slice(0, edit.start) + edit.value + updated.slice(edit.end)
  }
  const reparsed = parseWorkflow(updated)
  const doneStage = reparsed.stages.find(stage => stage.id === current.id)
  if (doneStage?.status !== 'done') fail('VERIFY_WRITE_FAILED', '更新后的阶段状态校验失败，未写入文件。')
  if (next !== undefined && reparsed.stages.find(stage => stage.id === next.id)?.status !== 'active') {
    fail('VERIFY_WRITE_FAILED', '更新后的下一阶段状态校验失败，未写入文件。')
  }
  // The body and every other frontmatter byte must remain identical.
  const before = splitFrontmatter(source)
  const after = splitFrontmatter(updated)
  if (before.body !== after.body) fail('VERIFY_WRITE_FAILED', '正文完整性校验失败，未写入文件。')
  return {
    source: updated,
    state: reparsed,
    revision: revisionOf(updated),
    transition: {
      completed: { id: current.id, title: current.title },
      current: next === undefined ? null : { id: next.id, title: next.title },
    },
    edits: edits.map(edit => ({ start: edit.start, end: edit.end, from: edit.expect, to: edit.value })),
  }
}

export { STATUS_LABELS_ZH, REQUIRED_DETAIL_FIELDS }
