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
export const CHECKLIST_MAX_ITEMS = 500
export const CHECKLIST_TEXT_MAX_LENGTH = 4000

const FIELD_ALIASES = {
  goal: ['目标', '阶段目标', 'goal', 'objective'],
  boundary: ['边界', '职责边界', '范围边界', '边界范围', 'boundary', 'scope'],
  outputs: ['产出', '输出', '必须产出', '交付物', '输出要求', 'outputs', 'output', 'deliverables'],
  acceptance: ['验收标准', '验收', '完成标准', '接受标准', 'acceptance', 'acceptancecriteria', 'definitionofdone'],
}

const REQUIRED_DETAIL_FIELDS = ['goal', 'boundary', 'outputs', 'acceptance']
const STATUS_LABELS_ZH = { pending: '未开始', active: '进行中', done: '已完成' }
const CHECKLIST_HEADINGS = [
  '执行清单', '小步骤', '子步骤', '任务清单', '子任务', '检查清单', '核对清单',
  'checklist', 'substeps', 'subtasks',
]
const TASK_LINE_PATTERN = /^([ \t]*[-*+][ \t]+\[)([ xX])(\][ \t]+)(.*?)([ \t]*)$/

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

/**
 * Best-effort extraction of optional prompt-template paths from frontmatter.
 * Missing/unparseable frontmatter yields "not present" for both fields so the
 * host can continue with profile config, project convention or built-ins.
 * `present` distinguishes an explicitly configured (possibly empty/invalid)
 * value from an omitted field.
 * @param {string} source complete WORKFLOW.md source
 */
export function extractPromptTemplateFields(source) {
  const absent = () => ({ full: { present: false, value: undefined }, short: { present: false, value: undefined } })
  try {
    const split = splitFrontmatter(source)
    const doc = parseDocument(split.frontmatter, {
      prettyErrors: false,
      uniqueKeys: true,
      strict: true,
      maxAliasCount: 100,
    })
    if (doc.errors.length > 0) return absent()
    const data = doc.toJS()
    if (!isRecord(data)) return absent()
    const field = key => Object.hasOwn(data, key)
      ? { present: true, value: data[key] }
      : { present: false, value: undefined }
    return {
      full: field('promptTemplateFile'),
      short: field('shortPromptTemplateFile'),
    }
  } catch {
    return absent()
  }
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
 * Locate each stage's H2 section and its H3 headings. The first H2 beginning
 * with the stage id wins; an exact title match is the fallback.
 * @param {string} body
 * @param {{id:string,title:string}[]} stages
 */
function locateStageSections(body, stages) {
  const headings = scanHeadings(body)
  const h2 = headings.filter(heading => heading.level === 2)
  const used = new Set()
  const sections = new Map()
  for (const stage of stages) {
    const idPattern = new RegExp(`^${stage.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:\\s*(?:[:：—–-]|\\s).*)?$`)
    let section = h2.find(heading => idPattern.test(heading.text.trim()))
    if (section === undefined) section = h2.find(heading => heading.text.trim() === stage.title)
    if (section === undefined || used.has(section)) {
      sections.set(stage.id, undefined)
      continue
    }
    used.add(section)
    const inner = headings.filter(heading => heading.level === 3 && heading.start >= section.lineEnd && heading.start < section.end)
    sections.set(stage.id, { section, inner })
  }
  return { headings, sections }
}

/** @param {string} heading */
function isChecklistHeading(heading) {
  const normalized = normalizeHeading(heading)
  return CHECKLIST_HEADINGS.some(alias => normalized === alias
    || normalized.startsWith(alias + '（')
    || normalized.startsWith(alias + '('))
}

/**
 * Find Markdown task-list items in a text range while ignoring fenced code
 * blocks. The returned offsets are absolute positions in the complete source.
 * @param {string} body
 * @param {number} start
 * @param {number} end
 */
function collectTaskLines(body, start, end) {
  const content = body.slice(start, end)
  const lines = content.match(/[^\n]*(?:\n|$)/g) ?? []
  /** @type {{ text:string, checked:boolean, lineStart:number, lineEnd:number, lineWithEolEnd:number, hasEol:boolean, prefix:string, mark:string, afterMark:string, rawText:string, suffix:string }[]} */
  const result = []
  let offset = start
  let fence
  for (const rawLine of lines) {
    if (rawLine === '') break
    const newlineLength = rawLine.endsWith('\r\n') ? 2 : rawLine.endsWith('\n') ? 1 : 0
    const line = rawLine.slice(0, rawLine.length - newlineLength)
    const fenceMatch = /^[ ]{0,3}(`{3,}|~{3,})/.exec(line)
    if (fence !== undefined) {
      if (fenceMatch !== null && fenceMatch[1][0] === fence[0] && fenceMatch[1].length >= fence.length
        && line.slice(fenceMatch[0].length).trim() === '') fence = undefined
    } else if (fenceMatch !== null) {
      fence = fenceMatch[1]
    } else {
      const match = TASK_LINE_PATTERN.exec(line)
      if (match !== null && match[4].trim() !== '') {
        result.push({
          text: match[4].trim(),
          checked: match[2].toLowerCase() === 'x',
          lineStart: offset,
          lineEnd: offset + line.length,
          lineWithEolEnd: offset + rawLine.length,
          hasEol: newlineLength > 0,
          prefix: match[1],
          mark: match[2],
          afterMark: match[3],
          rawText: match[4],
          suffix: match[5],
        })
      }
    }
    offset += rawLine.length
    if (newlineLength === 0) break
  }
  return result
}

/**
 * Read internal checklist records (with source offsets) from all dedicated
 * checklist H3 sections of each stage. Unrelated prose inside those sections
 * is ignored by the parser and preserved by the writer.
 * @param {string} body
 * @param {{id:string,title:string}[]} stages
 */
function collectChecklistRecords(body, stages) {
  const { sections } = locateStageSections(body, stages)
  const recordsByStage = new Map()
  for (const stage of stages) {
    const located = sections.get(stage.id)
    const records = []
    if (located !== undefined) {
      for (const heading of located.inner) {
        if (!isChecklistHeading(heading.text)) continue
        records.push(...collectTaskLines(body, heading.lineEnd, heading.end))
      }
    }
    recordsByStage.set(stage.id, records)
  }
  return recordsByStage
}

/** @param {{text:string,checked:boolean}[]} records */
function publicChecklist(records) {
  return records.map(record => ({ text: record.text, checked: record.checked }))
}

/**
 * Read structured stage details from H2 sections identified by stage id (or,
 * when no id heading exists, by exact title). Details use H3 headings.
 * @param {string} body
 * @param {{id:string,title:string}[]} stages
 */
function extractDetails(body, stages) {
  const { sections } = locateStageSections(body, stages)
  const detailsById = new Map()
  for (const stage of stages) {
    const located = sections.get(stage.id)
    if (located === undefined) {
      detailsById.set(stage.id, {})
      continue
    }
    const { section, inner } = located
    const sectionText = body.slice(section.lineEnd, section.end)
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

/** @param {unknown} raw @param {string} label @param {Set<string>} stageIds @param {Set<string>} groupIds @param {boolean} strict */
function parseStageEntry(raw, label, stageIds, groupIds, strict) {
  if (!isRecord(raw)) fail('INVALID_STAGE', `${label} 必须是映射。`)
  if (strict) {
    if (raw.type === 'parallel' || raw.branches !== undefined) {
      fail('UNSUPPORTED_NESTED_PARALLEL', `${label} 不能是嵌套并行组；版本 2 只支持一层并行分支组。`)
    }
    if (raw.type !== undefined && raw.type !== 'stage') {
      fail('INVALID_BLOCK_TYPE', `${label}.type 只能是 stage 或 parallel。`)
    }
  }
  if (typeof raw.id !== 'string' || !STAGE_ID_PATTERN.test(raw.id)) {
    fail('INVALID_STAGE_ID', `${label}.id 必须匹配 ${STAGE_ID_PATTERN}。`)
  }
  if (groupIds.has(raw.id)) fail('DUPLICATE_BLOCK_ID', `${label}.id 与并行组 id 重复：${raw.id}。`)
  if (stageIds.has(raw.id)) fail('DUPLICATE_STAGE_ID', `stages 中存在重复的 id：${raw.id}。`)
  stageIds.add(raw.id)
  if (typeof raw.title !== 'string' || raw.title.trim() === '') {
    fail('INVALID_STAGE_TITLE', `阶段 ${raw.id} 缺少非空字符串 title。`)
  }
  if (!STATUSES.includes(raw.status)) {
    fail('INVALID_STAGE_STATUS', `阶段 ${raw.id} 的 status 必须是 pending、active 或 done，当前值为 ${JSON.stringify(raw.status)}。`)
  }
  return { id: raw.id, title: raw.title.trim(), status: raw.status }
}

/** @param {unknown} raw @param {string} label @param {Set<string>} stageIds @param {Set<string>} groupIds */
function reserveBlockId(raw, label, stageIds, groupIds) {
  if (typeof raw.id !== 'string' || !STAGE_ID_PATTERN.test(raw.id)) {
    fail('INVALID_BLOCK_ID', `${label}.id 必须匹配 ${STAGE_ID_PATTERN}。`)
  }
  if (stageIds.has(raw.id) || groupIds.has(raw.id)) {
    fail('DUPLICATE_BLOCK_ID', `${label}.id 与现有阶段或并行组 id 重复：${raw.id}。`)
  }
  groupIds.add(raw.id)
  return raw.id
}

/** @param {unknown[]} rawStages @param {Set<string>} stageIds @param {Set<string>} groupIds */
function parseVersion2Blocks(rawStages, stageIds, groupIds) {
  return rawStages.map((raw, blockIndex) => {
    const label = `stages[${blockIndex}]`
    if (!isRecord(raw)) fail('INVALID_BLOCK', `${label} 必须是映射。`)
    if (raw.type === 'parallel') {
      const id = reserveBlockId(raw, label, stageIds, groupIds)
      if (raw.status !== undefined) {
        fail('INVALID_PARALLEL_BLOCK', `${label} 是并行组，不能直接包含 status；状态属于各分支中的阶段。`)
      }
      if (typeof raw.title !== 'string' || raw.title.trim() === '') {
        fail('INVALID_BLOCK_TITLE', `并行组 ${id} 缺少非空字符串 title。`)
      }
      if (!Array.isArray(raw.branches) || raw.branches.length === 0) {
        fail('INVALID_PARALLEL_BLOCK', `并行组 ${id} 缺少非空 branches 列表。`)
      }
      const branchIds = new Set()
      const branches = raw.branches.map((branch, branchIndex) => {
        const branchLabel = `${label}.branches[${branchIndex}]`
        if (!isRecord(branch)) fail('INVALID_BRANCH', `${branchLabel} 必须是映射。`)
        if (typeof branch.id !== 'string' || !STAGE_ID_PATTERN.test(branch.id)) {
          fail('INVALID_BRANCH_ID', `${branchLabel}.id 必须匹配 ${STAGE_ID_PATTERN}。`)
        }
        if (branchIds.has(branch.id)) fail('DUPLICATE_BRANCH_ID', `并行组 ${id} 中存在重复的 branch id：${branch.id}。`)
        branchIds.add(branch.id)
        if (typeof branch.title !== 'string' || branch.title.trim() === '') {
          fail('INVALID_BRANCH_TITLE', `并行组 ${id} 的分支 ${branch.id} 缺少非空字符串 title。`)
        }
        if (!Array.isArray(branch.stages) || branch.stages.length === 0) {
          fail('INVALID_BRANCH_STAGES', `并行组 ${id} 的分支 ${branch.id} 缺少非空 stages 列表。`)
        }
        const stages = branch.stages.map((rawStage, stageIndex) => parseStageEntry(
          rawStage,
          `${branchLabel}.stages[${stageIndex}]`,
          stageIds,
          groupIds,
          true,
        ))
        return { id: branch.id, title: branch.title.trim(), stages }
      })
      return { type: 'parallel', id, title: raw.title.trim(), branches }
    }
    if (raw.type !== undefined && raw.type !== 'stage') {
      fail('INVALID_BLOCK_TYPE', `${label}.type 只能是 stage 或 parallel。`)
    }
    if (raw.branches !== undefined) {
      fail('INVALID_PARALLEL_BLOCK', `${label} 含有 branches，必须声明 type: parallel。`)
    }
    const stage = parseStageEntry(raw, label, stageIds, groupIds, true)
    return { type: 'stage', id: stage.id, title: stage.title, stages: [stage] }
  })
}

/** @param {object[]} blocks @returns {object[]} */
function stagesInBlocks(blocks) {
  return blocks.flatMap(block => block.type === 'stage'
    ? [block.stage ?? block.stages[0]]
    : block.branches.flatMap(branch => branch.stages))
}

/** @param {object[]} stages */
function countStatuses(stages) {
  return {
    total: stages.length,
    done: stages.filter(stage => stage.status === 'done').length,
    active: stages.filter(stage => stage.status === 'active').length,
    pending: stages.filter(stage => stage.status === 'pending').length,
  }
}

/** @param {object[]} blocks */
function validateVersion2Flow(blocks) {
  let currentBlockIndex = -1
  for (let blockIndex = 0; blockIndex < blocks.length; blockIndex += 1) {
    const block = blocks[blockIndex]
    const stages = stagesInBlocks([block])
    const allDone = stages.every(stage => stage.status === 'done')
    const allPending = stages.every(stage => stage.status === 'pending')
    if (allDone) {
      if (currentBlockIndex !== -1) {
        fail('INVALID_BLOCK_SEQUENCE', `流程块「${block.title}」在更早的流程块尚未完成时已经完成。`)
      }
      continue
    }
    if (currentBlockIndex !== -1) {
      if (!allPending) {
        fail('INVALID_BLOCK_SEQUENCE', `流程块「${block.title}」在之前的流程块尚未完成时已经开始。`)
      }
      continue
    }
    if (allPending) {
      fail('INVALID_BLOCK_SEQUENCE', `流程块「${block.title}」尚未开始，但流程中没有进行中的阶段。请把当前阶段或并行组首阶段设为 active。`)
    }
    currentBlockIndex = blockIndex
    if (block.type === 'parallel') {
      for (const branch of block.branches) {
        if (branch.stages.every(stage => stage.status === 'done')) continue
        let phase = 'done'
        let activeCount = 0
        for (const stage of branch.stages) {
          if (stage.status === 'done') {
            if (phase !== 'done') {
              fail('INVALID_BRANCH_STATE', `并行组「${block.title}」的分支「${branch.title}」中，已完成的阶段出现在 active/pending 阶段之后。`)
            }
          } else if (stage.status === 'active') {
            if (phase !== 'done' || activeCount > 0) {
              fail('INVALID_BRANCH_STATE', `并行组「${block.title}」的分支「${branch.title}」必须按顺序推进，且最多一个 active。`)
            }
            phase = 'active'
            activeCount += 1
          } else {
            phase = 'pending'
          }
        }
        if (activeCount !== 1) {
          fail('INVALID_BRANCH_STATE', `并行组「${block.title}」的分支「${branch.title}」尚未完成，但必须恰好有一个 active 阶段（当前 ${activeCount} 个）。`)
        }
      }
    }
  }
}

/** @param {object[]} blocks */
function summarizeVersion2Blocks(blocks) {
  const statusOf = (counts) => counts.done === counts.total ? 'done' : counts.active === 0 && counts.pending === counts.total ? 'pending' : 'active'
  return blocks.map((block, index) => {
    const stages = stagesInBlocks([block])
    const counts = countStatuses(stages)
    const activeStageIds = stages.filter(stage => stage.status === 'active').map(stage => stage.id)
    if (block.type === 'stage') {
      return {
        type: 'stage',
        id: block.id,
        title: block.title,
        index,
        status: block.stage.status,
        stageId: block.stage.id,
        stageIds: [block.stage.id],
        activeStageIds,
        counts,
      }
    }
    return {
      type: 'parallel',
      id: block.id,
      title: block.title,
      index,
      status: statusOf(counts),
      stageIds: block.stageIds,
      activeStageIds,
      counts,
      branches: block.branches.map((branch, branchIndex) => {
        const branchCounts = countStatuses(branch.stages)
        return {
          id: branch.id,
          title: branch.title,
          index: branchIndex,
          status: statusOf(branchCounts),
          stageIds: branch.stageIds,
          activeStageIds: branch.stages.filter(stage => stage.status === 'active').map(stage => stage.id),
          counts: branchCounts,
        }
      }),
    }
  })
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
  if (data.version !== 1 && data.version !== 2) {
    fail('UNSUPPORTED_VERSION', `仅支持 version: 1 或 2 的 WORKFLOW.md，当前值为 ${JSON.stringify(data.version)}。`)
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
  const stageIds = new Set()
  const groupIds = new Set()
  const blockDefs = data.version === 1
    ? data.stages.map((raw, index) => {
      const stage = parseStageEntry(raw, `stages[${index}]`, stageIds, groupIds, false)
      return { type: 'stage', id: stage.id, title: stage.title, stages: [stage] }
    })
    : parseVersion2Blocks(data.stages, stageIds, groupIds)
  if (data.version === 1) {
    const activeCount = stagesInBlocks(blockDefs).filter(stage => stage.status === 'active').length
    if (activeCount > 1) {
      fail('MULTIPLE_ACTIVE_STAGES', `WORKFLOW.md 同时有 ${activeCount} 个 active 阶段；请只保留一个进行中阶段。`)
    }
  }
  const stageDefs = stagesInBlocks(blockDefs)
  const details = extractDetails(split.body, stageDefs)
  const checklistRecords = collectChecklistRecords(split.body, stageDefs)
  const warnings = []
  let flatIndex = 0
  const enrichStage = (stage, metadata) => {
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
    const enriched = {
      ...stage,
      index: flatIndex,
      ...Object.fromEntries(REQUIRED_DETAIL_FIELDS.map(field => [field, typeof detail[field] === 'string' ? detail[field].trim() : ''])),
      checklist: publicChecklist(checklistRecords.get(stage.id) ?? []),
      missingFields,
    }
    flatIndex += 1
    if (data.version === 2) Object.assign(enriched, metadata)
    return enriched
  }
  const blocks = blockDefs.map((block, blockIndex) => {
    if (block.type === 'stage') {
      const stage = enrichStage(block.stages[0], {
        blockIndex,
        blockId: block.id,
        blockTitle: block.title,
        blockType: 'stage',
        branchId: null,
        branchTitle: null,
        branchIndex: null,
        branchStageIndex: null,
        branchStageCount: null,
      })
      return { type: 'stage', id: block.id, title: block.title, stage, stageIds: [stage.id] }
    }
    const branches = block.branches.map((branch, branchIndex) => {
      const branchStageCount = branch.stages.length
      const branchStages = branch.stages.map((stage, branchStageIndex) => enrichStage(stage, {
        blockIndex,
        blockId: block.id,
        blockTitle: block.title,
        blockType: 'parallel',
        branchId: branch.id,
        branchTitle: branch.title,
        branchIndex,
        branchStageIndex,
        branchStageCount,
      }))
      return { id: branch.id, title: branch.title, stages: branchStages, stageIds: branchStages.map(stage => stage.id) }
    })
    return { type: 'parallel', id: block.id, title: block.title, branches, stageIds: branches.flatMap(branch => branch.stageIds) }
  })
  if (data.version === 2) validateVersion2Flow(blocks)
  const enriched = stagesInBlocks(blocks)
  const activeStages = enriched.filter(stage => stage.status === 'active')
  const activeIndex = activeStages.length === 0 ? -1 : activeStages[0].index
  const state = {
    workflow: data.workflow.trim(),
    version: data.version,
    project: data.project.trim(),
    notes: notes.map(note => note.trim()).filter(Boolean),
    stages: enriched,
    activeIndex,
    activeStageId: activeStages.length === 0 ? null : activeStages[0].id,
    activeStageIds: activeStages.map(stage => stage.id),
    counts: countStatuses(enriched),
    warnings,
  }
  if (data.version === 2) state.blocks = summarizeVersion2Blocks(blocks)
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
  const checklistRecords = collectChecklistRecords(source, rawStages)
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
    return {
      id: stage.id,
      title: stage.title.trim(),
      status: stage.status,
      index,
      ...fields,
      checklist: publicChecklist(checklistRecords.get(stage.id) ?? []),
      missingFields,
    }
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
    activeStageIds: activeIndex === -1 ? [] : [stages[activeIndex].id],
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
  const promptOptions = { workflowFile: options.fileLabel ?? 'WORKFLOW.md' }
  const fullTemplate = typeof options.fullTemplate === 'string' && options.fullTemplate.trim() !== '' ? options.fullTemplate : undefined
  const shortTemplate = typeof options.shortTemplate === 'string' && options.shortTemplate.trim() !== '' ? options.shortTemplate : undefined
  const promptsFor = (state, generate, template) => {
    const prompts = {}
    const ids = Array.isArray(state.activeStageIds) && state.activeStageIds.length > 0
      ? state.activeStageIds
      : (state.activeStageId === null || state.activeStageId === undefined ? [] : [state.activeStageId])
    for (const id of ids) {
      const stageOptions = { ...promptOptions, stageId: id }
      if (template !== undefined) stageOptions.template = template
      prompts[id] = generate(state, stageOptions)
    }
    return prompts
  }
  try {
    const state = parseWorkflow(source)
    const prompts = promptsFor(state, generateStagePrompt, fullTemplate)
    const shortPrompts = promptsFor(state, generateShortStagePrompt, shortTemplate)
    const firstActiveId = Array.isArray(state.activeStageIds) ? state.activeStageIds[0] : state.activeStageId
    const prompt = firstActiveId === undefined || firstActiveId === null ? null : prompts[firstActiveId]
    const shortPrompt = firstActiveId === undefined || firstActiveId === null ? null : shortPrompts[firstActiveId]
    return {
      status: 'ready',
      state,
      prompt,
      prompts,
      shortPrompt,
      shortPrompts,
      error: null,
      warnings: state.warnings,
      revision: revisionOf(source),
    }
  } catch (error) {
    if (!(error instanceof WorkflowError)) throw error
    let fallback
    try {
      fallback = parseBodyMarkerFallback(source, options)
    } catch (fallbackError) {
      if (!(fallbackError instanceof WorkflowError)) throw fallbackError
      return {
        status: 'error',
        state: null,
        prompt: null,
        prompts: {},
        shortPrompt: null,
        shortPrompts: {},
        error: toPublicError(fallbackError),
        warnings: [],
        revision: revisionOf(source),
      }
    }
    if (fallback === undefined) {
      return {
        status: 'error',
        state: null,
        prompt: null,
        prompts: {},
        shortPrompt: null,
        shortPrompts: {},
        error: toPublicError(error),
        warnings: [],
        revision: revisionOf(source),
      }
    }
    let prompt = null
    let prompts = {}
    let shortPrompt = null
    let shortPrompts = {}
    try {
      prompts = promptsFor(fallback, generateStagePrompt, fullTemplate)
      prompt = fallback.activeStageId === null ? null : prompts[fallback.activeStageId]
      shortPrompts = promptsFor(fallback, generateShortStagePrompt, shortTemplate)
      shortPrompt = fallback.activeStageId === null ? null : shortPrompts[fallback.activeStageId]
    } catch { /* details are completed with prompt fallbacks */ }
    return {
      status: 'fallback',
      state: fallback,
      prompt,
      prompts,
      shortPrompt,
      shortPrompts,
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
 * Resolve the active stage a prompt is requested for. Parallel branches can
 * have several active stages, so the requested stage id must be explicit when
 * needed. The full and short prompt builders share the same selection rules.
 * @param {ReturnType<typeof parseWorkflow>} state
 * @param {{stageId?:string}} [options]
 */
function resolveActiveStage(state, options = {}) {
  const activeStages = state.stages.filter(stage => stage.status === 'active')
  if (options.stageId !== undefined) {
    const stage = activeStages.find(candidate => candidate.id === options.stageId)
    if (stage === undefined) throw new WorkflowError('STAGE_NOT_ACTIVE', `阶段 ${String(options.stageId)} 当前不是 active，无法生成提示词。`)
    return stage
  }
  return activeStages[0]
}

/**
 * Render simple `{{name}}` placeholders without escaping or recursion.
 * Unknown placeholders stay untouched so template typos remain visible.
 * @param {string} template
 * @param {Record<string, unknown>} values
 */
export function renderPromptTemplate(template, values = {}) {
  if (typeof template !== 'string') return ''
  const source = isRecord(values) ? values : {}
  return template.replace(/\{\{([^{}]*)\}\}/g, (match, rawName) => {
    const name = rawName.trim()
    if (name === '' || !Object.hasOwn(source, name)) return match
    const value = source[name]
    return value === null || value === undefined ? '' : String(value)
  })
}

/**
 * Collect all placeholder values and shared prompt data for one active stage.
 * @param {ReturnType<typeof parseWorkflow>} state
 * @param {object} stage
 * @param {{workflowFile?:string}} [options]
 */
function buildPromptContext(state, stage, options = {}) {
  const index = state.stages.findIndex(candidate => candidate.id === stage.id)
  const workflowFile = options.workflowFile ?? 'WORKFLOW.md'
  const stageById = new Map(state.stages.map(candidate => [candidate.id, candidate]))
  const isVersion2 = state.version === 2 && Array.isArray(state.blocks)
  let stageLocation
  let precondition
  let statusCheck = '当前阶段在 WORKFLOW.md 中的状态为 active。开始工作前先核对项目现状；如果实际状态或前置条件与此不符，请先指出阻塞并请求用户确认，不要自行假设。'
  const parallelBoundaryLines = []
  let branchTitle = ''
  let parallelGroup = ''
  if (isVersion2 && stage.blockType === 'parallel') {
    const block = state.blocks[stage.blockIndex]
    const branch = block.branches[stage.branchIndex]
    branchTitle = branch.title
    parallelGroup = block.title
    const previousBranchStage = stage.branchStageIndex > 0
      ? stageById.get(branch.stageIds[stage.branchStageIndex - 1])
      : undefined
    if (previousBranchStage !== undefined) {
      precondition = previousBranchStage.status === 'done'
        ? `同一并行分支「${branch.title}」的前置阶段「${previousBranchStage.title}」（${previousBranchStage.id}）已完成（status: done）。`
        : `同一并行分支「${branch.title}」的前置阶段「${previousBranchStage.title}」（${previousBranchStage.id}）尚未完成。请先完成本分支前置阶段并取得用户确认；在它标记为 done 前，不要开始本阶段。`
    } else {
      const previousBlock = stage.blockIndex > 0 ? state.blocks[stage.blockIndex - 1] : undefined
      if (previousBlock === undefined) {
        precondition = `这是并行组「${block.title}」分支「${branch.title}」的起始阶段，没有前置阶段。`
      } else if (previousBlock.type === 'parallel') {
        precondition = `前置并行组「${previousBlock.title}」的全部分支已完成（${previousBlock.counts.done}/${previousBlock.counts.total} 个阶段），并行组「${block.title}」已开启。本阶段是分支「${branch.title}」的起点。`
      } else {
        const previousStage = stageById.get(previousBlock.stageId)
        precondition = previousStage?.status === 'done'
          ? `前置阶段「${previousStage.title}」（${previousStage.id}）已完成（status: done），并行组「${block.title}」已开启。本阶段是分支「${branch.title}」的起点。`
          : `并行组「${block.title}」的开启前置尚未完成。请先完成并行组之前的阶段，再开始本分支。`
      }
    }
    stageLocation = `并行组「${block.title}」的分支「${branch.title}」，本分支第 ${stage.branchStageIndex + 1}/${branch.counts.total} 个阶段，${stage.title}（${stage.id}）`
    statusCheck = '当前分支阶段在 WORKFLOW.md 中的状态为 active；同一并行组的其它分支也可以同时为 active。开始工作前先核对项目现状；如果实际状态或前置条件与此不符，请先指出阻塞并请求用户确认，不要自行假设。'
    parallelBoundaryLines.push(
      '## 并行组协作边界',
      '- 其它并行分支可能同时进行；除非用户明确要求，不要修改其它分支的内容或提示词，也不要把其它分支的未完成当作本阶段的前置条件。',
      '- 本分支完成后仍需等待并行组的所有分支全部完成，插件才会解锁并行组之后的阶段。',
    )
  } else if (isVersion2) {
    const previousBlock = stage.blockIndex > 0 ? state.blocks[stage.blockIndex - 1] : undefined
    if (previousBlock === undefined) precondition = '这是工作流的首个阶段，没有前置阶段。'
    else if (previousBlock.type === 'parallel') {
      precondition = `前置并行组「${previousBlock.title}」的全部分支已完成（${previousBlock.counts.done}/${previousBlock.counts.total} 个阶段）。前置并行组已完成，可以开始本阶段。`
    } else {
      const previousStage = stageById.get(previousBlock.stageId)
      precondition = previousStage?.status === 'done'
        ? `前置阶段「${previousStage.title}」（${previousStage.id}）已完成（status: done）。前置阶段已完成，可以开始本阶段。`
        : `前置阶段「${previousStage?.title ?? previousBlock.title}」尚未完成，当前状态为 ${previousStage?.status ?? 'pending'}。请先完成前置阶段并取得用户确认；在它标记为 done 前，不要开始本阶段。`
    }
    stageLocation = `第 ${stage.blockIndex + 1}/${state.blocks.length} 个流程块，${stage.title}（${stage.id}）`
  } else {
    const previous = index > 0 ? state.stages[index - 1] : undefined
    if (previous === undefined) precondition = '这是工作流的首个阶段，没有前置阶段。'
    else if (previous.status === 'done') precondition = `前置阶段「${previous.title}」（${previous.id}）已完成（status: done）。前置阶段已完成，可以开始本阶段。`
    else precondition = `前置阶段「${previous.title}」（${previous.id}）尚未完成，当前状态为 ${previous.status}。请先完成前置阶段并取得用户确认；在它标记为 done 前，不要开始本阶段。`
    stageLocation = `第 ${index + 1}/${state.stages.length} 阶段，${stage.title}（${stage.id}）`
  }
  const goal = orFallback(stage.goal, `完成「${stage.title}」阶段的目标，并使成果能够由用户评审。`)
  const boundary = orFallback(stage.boundary, '只做本阶段职责范围内的工作。')
  const outputs = orFallback(stage.outputs, `形成「${stage.title}」阶段可评审、可复核的交付物，并列出新增或修改的文件。`)
  const acceptance = orFallback(stage.acceptance, '逐项对照本阶段目标与边界自检；交付物完整、结果可复核，并明确报告验证方式和尚未确认的事项。')
  const notes = state.notes.length === 0
    ? '- 项目未声明额外注意事项。'
    : state.notes.map((note, noteIndex) => `${noteIndex + 1}. ${note}`).join('\n')
  const checklist = Array.isArray(stage.checklist) ? stage.checklist : []
  const checklistLines = checklist.length === 0
    ? '- 当前阶段尚未列出小步骤。若本阶段需要拆解，可在 WORKFLOW.md 当前阶段的 `### 执行清单` 中用 Markdown 任务列表补充。'
    : checklist.map(item => `- [${item.checked ? 'x' : ' '}] ${item.text}`).join('\n')
  const doneCount = checklist.filter(item => item.checked).length
  const nextItem = checklist.find(item => !item.checked)
  let nextStep
  if (checklist.length === 0) {
    nextStep = '当前阶段尚未列出小步骤，请先在 WORKFLOW.md 当前阶段的 `### 执行清单` 中用 `- [ ]` 补充小步骤，再从第一项开始推进。'
  } else if (nextItem === undefined) {
    nextStep = '当前执行清单已全部勾选，等待用户在 Workflow 面板确认大阶段或补充新的小步骤。'
  } else {
    nextStep = nextItem.text
  }
  const statusLine = `${statusCheck} 不要修改 WORKFLOW.md 中任何阶段的 \`status\`；大阶段完成后由用户在 Workflow 面板确认并推进。`
  return {
    values: {
      project: state.project,
      workflow: state.workflow,
      version: String(state.version),
      workflowFile,
      stageTitle: stage.title,
      stageId: stage.id,
      stageLocation,
      goal,
      boundary,
      outputs,
      acceptance,
      notes,
      checklist: checklistLines,
      checklistProgress: `${doneCount} / ${checklist.length}`,
      nextStep,
      precondition,
      statusLine,
      parallelBoundary: parallelBoundaryLines.join('\n'),
      branchTitle,
      parallelGroup,
    },
    statusCheck,
  }
}

/** @param {{values: Record<string,string>, statusCheck: string}} context */
function renderBuiltInFullPrompt(context) {
  const { values, statusCheck } = context
  const parts = [
    `# 软件开发任务：${values.project} — ${values.stageTitle}`,
    '',
    '你正在协助推进一个软件项目的开发工作流。请把下面内容当作独立任务说明执行；它不依赖任何特定对话历史、插件、会话记忆或专用工具。',
    '',
    '## 项目上下文',
    `- 项目：${values.project}`,
    `- 工作流：${values.workflow}（version ${values.version}）`,
    `- 工作流文件：${values.workflowFile}`,
    `- 当前阶段：${values.stageLocation}`,
    '',
    '### 项目注意事项',
    values.notes,
    '',
    '## 当前阶段的目标与边界',
    '### 目标',
    values.goal,
    '',
    '### 边界',
    values.boundary,
    '',
  ]
  if (values.parallelBoundary !== '') parts.push(values.parallelBoundary, '')
  parts.push(
    '## 当前阶段执行清单',
    values.checklist,
    '',
    '## 前置条件检查',
    `- ${values.precondition}`,
    `- ${statusCheck}`,
    '',
    '## 输出要求与验收标准',
    '### 必须产出',
    values.outputs,
    '',
    '### 验收标准',
    values.acceptance,
    '',
    '## 执行约定',
    '- 先阅读与当前阶段相关的现有代码、文档和配置，沿用项目已有约定；不要虚构不存在的文件、接口或历史结论。',
    '- 只推进当前阶段；遇到规范歧义、越界改动或需要用户决策的事项时，明确列出并请求确认。',
    '- 当前阶段的 `### 执行清单` 是轻量子步骤记录：可以补充、修改或勾选当前阶段的小步骤，完成后将对应项改为 `- [x]`；小步骤全部勾选也不会完成大阶段。',
    '- 不要修改 WORKFLOW.md 的阶段状态（frontmatter 中的 status，含当前阶段）；大阶段完成后由用户在 Workflow 面板确认并推进。完成前逐项对照验收标准自检，最终报告列出产出文件、验证结果和未验证/待确认事项。',
    '',
  )
  return parts.join('\n')
}

/** @param {{values: Record<string,string>}} context */
function renderBuiltInShortPrompt(context) {
  const { values } = context
  return [
    `# ${values.project} · ${values.stageTitle}`,
    '',
    `- 当前阶段：${values.stageLocation}`,
    `- 小步骤进度：${values.checklistProgress}`,
    `- 下一步：${values.nextStep}`,
    '',
    '## 必要规则',
    '- 只处理上面的下一步或等待事项；不要提前执行后续步骤或阶段。',
    '- 小步骤只记录阶段内进度，不修改任何阶段 `status`；阶段完成由用户在 Workflow 面板确认。',
    `- 需要完整目标、边界、产出和验收标准时，读取 \`${values.workflowFile}\` 中当前阶段对应小节。`,
    '',
  ].join('\n')
}

/**
 * Build a self-contained task prompt for the active stage. It intentionally
 * mentions no DSH tools or conversation history and makes no external AI call.
 * @param {ReturnType<typeof parseWorkflow>} state
 * @param {{workflowFile?:string, stageId?:string, template?:string}} [options]
 */
export function generateStagePrompt(state, options = {}) {
  if (!isRecord(state) || !Array.isArray(state.stages)) throw new WorkflowError('INVALID_STATE', '无法从无效状态生成提示词。')
  const stage = resolveActiveStage(state, options)
  if (stage === undefined) return null
  const context = buildPromptContext(state, stage, options)
  const template = typeof options.template === 'string' && options.template.trim() !== '' ? options.template : null
  return template === null ? renderBuiltInFullPrompt(context) : renderPromptTemplate(template, context.values)
}

/**
 * Build a compact next-step prompt. It assumes project preconditions and the
 * full stage description are already known, so the built-in output only gives
 * the current position, checklist progress, the next action and essential
 * rules. Custom templates can still use every placeholder value.
 * @param {ReturnType<typeof parseWorkflow>} state
 * @param {{workflowFile?:string, stageId?:string, template?:string}} [options]
 */
export function generateShortStagePrompt(state, options = {}) {
  if (!isRecord(state) || !Array.isArray(state.stages)) throw new WorkflowError('INVALID_STATE', '无法从无效状态生成提示词。')
  const stage = resolveActiveStage(state, options)
  if (stage === undefined) return null
  const context = buildPromptContext(state, stage, options)
  const template = typeof options.template === 'string' && options.template.trim() !== '' ? options.template : null
  return template === null ? renderBuiltInShortPrompt(context) : renderPromptTemplate(template, context.values)
}

/** @param {string} source */
function statusNodesFor(source) {
  const split = splitFrontmatter(source)
  const doc = parseDocument(split.frontmatter, { prettyErrors: false, uniqueKeys: true, strict: true, maxAliasCount: 100 })
  if (doc.errors.length > 0) fail('YAML_PARSE_ERROR', `YAML frontmatter 解析失败：${doc.errors[0].message}`)
  const root = doc.contents
  if (!isMap(root)) fail('INVALID_FRONTMATTER', 'YAML frontmatter 顶层必须是键值映射。')
  const stagesPair = root.items.find(pair => isScalar(pair.key) && pair.key.value === 'stages')
  if (stagesPair === undefined || !isSeq(stagesPair.value)) fail('INVALID_STAGES', 'frontmatter 的 stages 必须是非空列表。')
  /** @type {Map<string,{node:import('yaml').Scalar,raw:string}>} */
  const result = new Map()
  const addStageNode = (item) => {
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
  for (const item of stagesPair.value.items) {
    if (!isMap(item)) fail('INVALID_STAGE', 'stages 的每一项必须是映射。')
    const branchesPair = item.items.find(pair => isScalar(pair.key) && pair.key.value === 'branches')
    if (branchesPair === undefined) {
      addStageNode(item)
      continue
    }
    if (!isSeq(branchesPair.value)) fail('INVALID_PARALLEL_BLOCK', '并行组的 branches 必须是列表。')
    for (const branch of branchesPair.value.items) {
      if (!isMap(branch)) fail('INVALID_BRANCH', '并行组的分支必须是映射。')
      const branchStagesPair = branch.items.find(pair => isScalar(pair.key) && pair.key.value === 'stages')
      if (branchStagesPair === undefined || !isSeq(branchStagesPair.value)) fail('INVALID_BRANCH_STAGES', '并行分支缺少 stages 列表。')
      for (const stage of branchStagesPair.value.items) addStageNode(stage)
    }
  }
  return { split, result }
}

/**
 * Apply a set of status scalar changes with the same byte-preserving writer
 * used by both advancing and rolling back. Every other stage must keep its
 * current status, and the Markdown body must remain identical.
 * @param {string} source
 * @param {ReturnType<typeof parseWorkflow>} state
 * @param {Map<string, string>} changes
 */
function applyStatusChanges(source, state, changes) {
  const { split, result } = statusNodesFor(source)
  const edits = []
  for (const [id, status] of changes) {
    const target = result.get(id)
    if (target === undefined) fail('STATUS_RANGE_ERROR', `无法定位阶段 ${id} 的 status，未写入文件。`)
    edits.push({
      start: split.frontmatterStart + target.node.range[0],
      end: split.frontmatterStart + target.node.range[1],
      expect: target.raw,
      value: status,
    })
  }
  let updated = source
  for (const edit of edits.sort((left, right) => right.start - left.start)) {
    if (updated.slice(edit.start, edit.end) !== edit.expect) fail('STATUS_RANGE_ERROR', 'status 文本范围与预期不符，未写入文件。')
    updated = updated.slice(0, edit.start) + edit.value + updated.slice(edit.end)
  }
  const reparsed = parseWorkflow(updated)
  const expectedStatus = new Map(state.stages.map(stage => [stage.id, stage.status]))
  for (const [id, status] of changes) expectedStatus.set(id, status)
  for (const [id, status] of expectedStatus) {
    if (reparsed.stages.find(stage => stage.id === id)?.status !== status) {
      fail('VERIFY_WRITE_FAILED', `更新后的阶段 ${id} 状态校验失败，未写入文件。`)
    }
  }
  // The body and every other frontmatter byte must remain identical.
  const before = splitFrontmatter(source)
  const after = splitFrontmatter(updated)
  if (before.body !== after.body) fail('VERIFY_WRITE_FAILED', '正文完整性校验失败，未写入文件。')
  return { updated, reparsed, edits }
}

/** @param {unknown[]} items */
function normalizeChecklistItems(items) {
  if (!Array.isArray(items)) fail('INVALID_CHECKLIST', '执行清单 items 必须是数组。')
  if (items.length > CHECKLIST_MAX_ITEMS) {
    fail('CHECKLIST_TOO_LARGE', `执行清单最多允许 ${CHECKLIST_MAX_ITEMS} 项。`)
  }
  return items.map((item, index) => {
    if (!isRecord(item) || typeof item.text !== 'string' || typeof item.checked !== 'boolean') {
      fail('INVALID_CHECKLIST', `执行清单第 ${index + 1} 项必须是 { text: 字符串, checked: 布尔值 }。`)
    }
    const text = item.text.trim()
    if (text === '') fail('INVALID_CHECKLIST', `执行清单第 ${index + 1} 项的内容不能为空。`)
    if (/[\r\n]/.test(text)) fail('INVALID_CHECKLIST', `执行清单第 ${index + 1} 项不能包含换行；请拆成多个小步骤。`)
    if (text.length > CHECKLIST_TEXT_MAX_LENGTH) {
      fail('CHECKLIST_TOO_LARGE', `执行清单第 ${index + 1} 项超过 ${CHECKLIST_TEXT_MAX_LENGTH} 字符。`)
    }
    return { text, checked: item.checked }
  })
}

/** @param {{text:string,checked:boolean}[]} left @param {{text:string,checked:boolean}[]} right */
function sameChecklist(left, right) {
  return left.length === right.length
    && left.every((item, index) => item.text === right[index].text && item.checked === right[index].checked)
}

/**
 * Replace, add, remove, reorder, or toggle one stage's checklist items while
 * leaving frontmatter, stage statuses, other stages, and unrelated prose
 * untouched. Existing task lines are patched surgically; only changed lines or
 * gaps receive replacements. A missing checklist H3 is appended to the stage
 * body with the document's own newline style.
 * @param {string} source original WORKFLOW.md
 * @param {{stageId:string, items:{text:string,checked:boolean}[], expectedRevision?:string}} options
 */
export function setStageChecklist(source, options = {}) {
  const state = parseWorkflow(source)
  const revision = revisionOf(source)
  if (options.expectedRevision !== undefined && options.expectedRevision !== revision) {
    fail('STALE_REVISION', 'WORKFLOW.md 已被其他操作或工具修改，请刷新后重试。', { currentRevision: revision })
  }
  if (typeof options.stageId !== 'string' || options.stageId === '') {
    fail('INVALID_CHECKLIST_TARGET', '缺少要更新执行清单的阶段 id。')
  }
  const target = state.stages.find(stage => stage.id === options.stageId)
  if (target === undefined) fail('STAGE_NOT_FOUND', `WORKFLOW.md 中不存在阶段 ${options.stageId}。`)
  const items = normalizeChecklistItems(options.items)
  const split = splitFrontmatter(source)
  const bodyOffset = split.closingEnd
  const located = locateStageSections(split.body, [target]).sections.get(target.id)
  if (located === undefined) {
    fail('STAGE_SECTION_NOT_FOUND', `阶段「${target.title}」缺少可匹配的正文 H2 小节，无法写入执行清单。`)
  }
  const checklistHeadings = located.inner
    .filter(heading => isChecklistHeading(heading.text))
    .map(heading => ({
      ...heading,
      start: heading.start + bodyOffset,
      lineEnd: heading.lineEnd + bodyOffset,
      end: heading.end + bodyOffset,
    }))
  const records = []
  for (const heading of checklistHeadings) {
    records.push(...collectTaskLines(source, heading.lineEnd, heading.end))
  }
  const existing = publicChecklist(records)
  if (sameChecklist(existing, items)) {
    return { source, state, revision, checklist: existing, edits: [] }
  }
  const eol = /\r\n/.test(source) ? '\r\n' : '\n'
  /** @type {{start:number,end:number,expect:string,value:string}[]} */
  const edits = []
  const common = Math.min(records.length, items.length)
  for (let index = 0; index < common; index += 1) {
    const record = records[index]
    const item = items[index]
    if (record.checked !== item.checked) {
      const position = record.lineStart + record.prefix.length
      edits.push({ start: position, end: position + 1, expect: record.mark, value: item.checked ? 'x' : ' ' })
    }
    if (record.text !== item.text) {
      const textStart = record.lineStart + record.prefix.length + 1 + record.afterMark.length
      edits.push({ start: textStart, end: textStart + record.rawText.length, expect: record.rawText, value: item.text })
    }
  }
  if (items.length < records.length) {
    for (let index = items.length; index < records.length; index += 1) {
      const record = records[index]
      edits.push({
        start: record.lineStart,
        end: record.lineWithEolEnd,
        expect: source.slice(record.lineStart, record.lineWithEolEnd),
        value: '',
      })
    }
  } else if (items.length > records.length) {
    const extra = items.slice(records.length)
    const mark = item => (item.checked ? 'x' : ' ')
    if (records.length > 0) {
      const last = records[records.length - 1]
      const lines = extra.map(item => `${last.prefix}${mark(item)}${last.afterMark}${item.text}`)
      edits.push({
        start: last.lineWithEolEnd,
        end: last.lineWithEolEnd,
        expect: '',
        value: (last.hasEol ? '' : eol) + lines.join(eol) + eol,
      })
    } else if (checklistHeadings.length > 0) {
      const heading = checklistHeadings[checklistHeadings.length - 1]
      const lines = extra.map(item => `- [${mark(item)}] ${item.text}`)
      const hasNewline = heading.lineEnd > 0 && source[heading.lineEnd - 1] === '\n'
      edits.push({
        start: heading.lineEnd,
        end: heading.lineEnd,
        expect: '',
        value: (hasNewline ? '' : eol) + lines.join(eol) + eol + eol,
      })
    } else {
      const section = {
        ...located.section,
        start: located.section.start + bodyOffset,
        lineEnd: located.section.lineEnd + bodyOffset,
        end: located.section.end + bodyOffset,
      }
      const stageText = source.slice(section.lineEnd, section.end)
      const trailingMatch = /(?:\r?\n[ \t]*)+$/.exec(stageText)
      const trailing = trailingMatch === null ? '' : trailingMatch[0]
      const content = stageText.slice(0, stageText.length - trailing.length)
      const lines = extra.map(item => `- [${mark(item)}] ${item.text}`)
      const block = ['### 执行清单', ...lines].join(eol)
      let insertAt
      let addition
      const needsTrailingEol = section.lineEnd + content.length < source.length
        && !['\n', '\r'].includes(source[section.lineEnd + content.length])
      if (content.trim() !== '') {
        insertAt = section.lineEnd + content.length
        addition = eol + eol + block + (needsTrailingEol ? eol : '')
      } else {
        insertAt = section.lineEnd
        const before = source.slice(0, insertAt)
        const beforeEol = before.length > 0 && !before.endsWith('\n') ? eol : ''
        addition = beforeEol + block + (needsTrailingEol ? eol : '')
      }
      edits.push({ start: insertAt, end: insertAt, expect: '', value: addition })
    }
  }
  let updated = source
  for (const edit of edits.sort((left, right) => right.start - left.start)) {
    if (updated.slice(edit.start, edit.end) !== edit.expect) {
      fail('CHECKLIST_RANGE_ERROR', '执行清单的原始文本范围与预期不符，未写入文件。')
    }
    updated = updated.slice(0, edit.start) + edit.value + updated.slice(edit.end)
  }
  if (Buffer.byteLength(updated, 'utf8') > MAX_WORKFLOW_BYTES) {
    fail('WORKFLOW_TOO_LARGE', `更新后的 WORKFLOW.md 超过 1 MiB 上限，未写入文件。`)
  }
  const reparsed = parseWorkflow(updated)
  const updatedTarget = reparsed.stages.find(stage => stage.id === target.id)
  if (updatedTarget === undefined || !sameChecklist(updatedTarget.checklist, items)) {
    fail('VERIFY_WRITE_FAILED', `更新后的阶段 ${target.id} 执行清单校验失败，未写入文件。`)
  }
  if (splitFrontmatter(source).frontmatter !== splitFrontmatter(updated).frontmatter) {
    fail('VERIFY_WRITE_FAILED', '执行清单写入不应改变 frontmatter，未写入文件。')
  }
  return {
    source: updated,
    state: reparsed,
    revision: revisionOf(updated),
    checklist: updatedTarget.checklist,
    edits: edits.map(edit => ({ start: edit.start, end: edit.end, from: edit.expect, to: edit.value })),
  }
}

/**
 * Mark the requested active stage done and activate whatever the workflow
 * contract allows next (one linear successor in version 1; the branch successor
 * or the next block after a parallel join in version 2). Only the text spans
 * of the affected frontmatter `status` scalars are replaced.
 * @param {string} source original WORKFLOW.md
 * @param {{expectedStageId?:string, expectedRevision?:string, fallbackProject?:string, fileLabel?:string}} [options]
 */
export function advanceWorkflowText(source, options = {}) {
  const state = parseWorkflow(source)
  const revision = revisionOf(source)
  if (options.expectedRevision !== undefined && options.expectedRevision !== revision) {
    fail('STALE_REVISION', 'WORKFLOW.md 已被其他操作或工具修改，请刷新后重试。', { currentRevision: revision })
  }
  const activeStages = state.activeStageIds.map(id => state.stages.find(stage => stage.id === id)).filter(Boolean)
  let current
  if (state.version === 2) {
    if (options.expectedStageId !== undefined) {
      current = activeStages.find(stage => stage.id === options.expectedStageId)
      if (current === undefined) {
        fail('STALE_STAGE', '所选阶段已不是 active，请刷新后重试。', {
          activeStageId: activeStages.length === 0 ? null : activeStages[0].id,
          activeStageIds: state.activeStageIds,
        })
      }
    } else if (activeStages.length === 0) {
      fail('NO_ACTIVE_STAGE', '当前没有 active 阶段，无法推进。请先在 WORKFLOW.md 中设置一个 active 阶段。')
    } else if (activeStages.length > 1) {
      fail('AMBIGUOUS_ACTIVE_STAGE', '当前有多个 active 阶段（来自并行分支），请指定要完成哪一阶段。', {
        activeStageIds: state.activeStageIds,
      })
    } else {
      current = activeStages[0]
    }
  } else {
    current = state.activeIndex === -1 ? undefined : state.stages[state.activeIndex]
    if (current === undefined) fail('NO_ACTIVE_STAGE', '当前没有 active 阶段，无法推进。请先在 WORKFLOW.md 中设置一个 active 阶段。')
    if (options.expectedStageId !== undefined && options.expectedStageId !== current.id) {
      fail('STALE_STAGE', `当前 active 阶段已是「${current.title}」，请刷新后重试。`, { activeStageId: current.id })
    }
  }
  let next
  let activatedStageIds = []
  let branch = null
  let branchCompleted = false
  let groupCompleted = false
  if (state.version === 2) {
    const stageById = new Map(state.stages.map(stage => [stage.id, stage]))
    const firstStageIdsOfBlock = (block) => {
      if (block === undefined) return []
      if (block.type === 'stage') return [block.stageId]
      return block.branches.map(candidate => candidate.stageIds[0])
    }
    const currentBlock = state.blocks[current.blockIndex]
    if (current.blockType === 'parallel') {
      branch = {
        id: current.branchId,
        title: current.branchTitle,
        groupId: currentBlock.id,
        groupTitle: currentBlock.title,
      }
      if (current.branchStageIndex + 1 < current.branchStageCount) {
        activatedStageIds = [currentBlock.branches[current.branchIndex].stageIds[current.branchStageIndex + 1]]
      } else {
        branchCompleted = true
        const allBranchesDone = currentBlock.branches.every(candidate => candidate.stageIds.every(id => {
          const stage = stageById.get(id)
          return id === current.id || stage?.status === 'done'
        }))
        if (allBranchesDone) {
          groupCompleted = true
          activatedStageIds = firstStageIdsOfBlock(state.blocks[current.blockIndex + 1])
        }
      }
    } else {
      activatedStageIds = firstStageIdsOfBlock(state.blocks[current.blockIndex + 1])
    }
    next = activatedStageIds.length === 0
      ? undefined
      : { id: activatedStageIds[0], title: stageById.get(activatedStageIds[0]).title }
  } else {
    next = state.stages.slice(state.activeIndex + 1).find(stage => stage.status === 'pending')
    activatedStageIds = next === undefined ? [] : [next.id]
  }
  const changes = new Map([[current.id, 'done']])
  for (const id of activatedStageIds) changes.set(id, 'active')
  const { updated, reparsed, edits } = applyStatusChanges(source, state, changes)
  const transition = {
    completed: { id: current.id, title: current.title },
    current: next === undefined ? null : { id: next.id, title: next.title },
  }
  if (state.version === 2) {
    Object.assign(transition, {
      activated: activatedStageIds.map(id => ({ id, title: reparsed.stages.find(stage => stage.id === id).title })),
      branch,
      branchCompleted,
      groupCompleted,
    })
  }
  return {
    source: updated,
    state: reparsed,
    revision: revisionOf(updated),
    transition,
    edits: edits.map(edit => ({ start: edit.start, end: edit.end, from: edit.expect, to: edit.value })),
  }
}

/**
 * Roll back a completed stage. The stage being rolled back becomes active, or
 * stays pending when version 1 has an earlier active stage (a jump-ahead state).
 * Every stage that depends on it is reset to pending:
 * - version 1: all later stages;
 * - version 2: later stages in the same branch and every stage in later blocks.
 * Stages in other branches of the same parallel group are independent and stay
 * as they are. Only the affected frontmatter `status` spans are replaced.
 * @param {string} source original WORKFLOW.md
 * @param {{stageId:string, expectedRevision?:string, fallbackProject?:string, fileLabel?:string}} options
 */
export function rollbackWorkflowText(source, options = {}) {
  const state = parseWorkflow(source)
  const revision = revisionOf(source)
  if (options.expectedRevision !== undefined && options.expectedRevision !== revision) {
    fail('STALE_REVISION', 'WORKFLOW.md 已被其他操作或工具修改，请刷新后重试。', { currentRevision: revision })
  }
  if (typeof options.stageId !== 'string' || options.stageId === '') {
    fail('INVALID_ROLLBACK_TARGET', '缺少要回撤的阶段 id。')
  }
  const stageById = new Map(state.stages.map(stage => [stage.id, stage]))
  const target = stageById.get(options.stageId)
  if (target === undefined) {
    fail('STAGE_NOT_FOUND', `WORKFLOW.md 中不存在阶段 ${options.stageId}。`)
  }
  if (target.status !== 'done') {
    fail('STAGE_NOT_DONE', `阶段「${target.title}」当前不是已完成状态，无法回撤。`, {
      stageId: target.id,
      status: target.status,
    })
  }
  const dependentIds = new Set()
  if (state.version === 2) {
    const targetBlock = state.blocks[target.blockIndex]
    if (target.blockType === 'parallel') {
      const branch = targetBlock.branches[target.branchIndex]
      for (const id of branch.stageIds.slice(target.branchStageIndex + 1)) dependentIds.add(id)
    }
    for (const laterBlock of state.blocks.slice(target.blockIndex + 1)) {
      for (const id of laterBlock.stageIds) dependentIds.add(id)
    }
  } else {
    for (const laterStage of state.stages.slice(target.index + 1)) dependentIds.add(laterStage.id)
  }
  let targetStatus = 'active'
  if (state.version === 1 && state.stages.slice(0, target.index).some(candidate => candidate.status === 'active')) {
    targetStatus = 'pending'
  }
  const dependents = [...dependentIds]
    .map(id => stageById.get(id))
    .filter(candidate => candidate !== undefined && candidate.status !== 'pending')
  const changes = new Map([[target.id, targetStatus]])
  for (const dependent of dependents) changes.set(dependent.id, 'pending')
  const { updated, reparsed, edits } = applyStatusChanges(source, state, changes)
  let currentStage
  if (targetStatus === 'active') {
    currentStage = reparsed.stages.find(stage => stage.id === target.id)
  } else {
    const firstActiveId = reparsed.activeStageIds[0]
    currentStage = firstActiveId === undefined ? undefined : reparsed.stages.find(stage => stage.id === firstActiveId)
  }
  let branch = null
  if (target.blockType === 'parallel') {
    const targetBlock = state.blocks[target.blockIndex]
    branch = {
      id: target.branchId,
      title: target.branchTitle,
      groupId: targetBlock.id,
      groupTitle: targetBlock.title,
    }
  }
  return {
    source: updated,
    state: reparsed,
    revision: revisionOf(updated),
    rollback: {
      stage: { id: target.id, title: target.title },
      status: targetStatus,
      dependents: dependents.map(dependent => ({ id: dependent.id, title: dependent.title })),
      current: currentStage === undefined ? null : { id: currentStage.id, title: currentStage.title },
      branch,
    },
    edits: edits.map(edit => ({ start: edit.start, end: edit.end, from: edit.expect, to: edit.value })),
  }
}

export { STATUS_LABELS_ZH, REQUIRED_DETAIL_FIELDS }
