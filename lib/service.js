/**
 * Host half: file I/O and the Typert Remote service used by the Workflow tab.
 * The project directory comes from the live DSH session, never from the browser.
 */
import { readFile, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import {
  advanceWorkflowText,
  extractPromptTemplateFields,
  inspectWorkflowSource,
  MAX_WORKFLOW_BYTES,
  revisionOf,
  rollbackWorkflowText,
  setStageChecklist,
  WorkflowError,
} from './workflow.js'

const SERVICE_KEY = 'workflowTracker'
const SERVICE_NAMESPACE = 'workflowTracker'
const DEFAULT_WORKFLOW_FILE = 'WORKFLOW.md'
const DEFAULT_HISTORY_LIMIT = 10
const MAX_HISTORY_LIMIT = 100
const DEFAULT_PROMPT_TEMPLATE_FILE = '.dsh/workflow-prompt.md'
const DEFAULT_SHORT_PROMPT_TEMPLATE_FILE = '.dsh/workflow-short-prompt.md'
const MAX_PROMPT_TEMPLATE_BYTES = 64 * 1024
const REMOTE_METHOD_DESCRIPTOR = '@deepseek-ai/dsh-typert-protocol/remote-methods'

/** Services required before the Host plugin activates. */
export const inject = ['sessions']

/** A failure caused by the caller, session, config, or file state. */
class TrackerError extends Error {
  /**
   * @param {string} code
   * @param {string} message
   * @param {Record<string, unknown>} [details]
   */
  constructor(code, message, details = {}) {
    super(message)
    this.name = 'TrackerError'
    this.code = code
    this.details = details
  }
}

/** @param {unknown} error */
function publicError(error) {
  if (error instanceof WorkflowError || error instanceof TrackerError) {
    return { code: error.code, message: error.message, details: error.details ?? {} }
  }
  return { code: 'INTERNAL_ERROR', message: error instanceof Error ? error.message : String(error), details: {} }
}

/**
 * Validate the configured project-relative Markdown path.
 * @param {unknown} value
 * @returns {string} normalized forward-slash path
 */
export function normalizeWorkflowFile(value = DEFAULT_WORKFLOW_FILE) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new TrackerError('INVALID_CONFIG_PATH', '配置项 workflowFile 必须是非空的项目相对 Markdown 路径。')
  }
  const raw = value.trim().replaceAll('\\', '/')
  if (raw.startsWith('/') || raw.startsWith('//') || /^[A-Za-z]:\//.test(raw)) {
    throw new TrackerError('INVALID_CONFIG_PATH', '配置项 workflowFile 必须是项目根目录内的相对路径，不能是绝对路径。')
  }
  const normalized = path.posix.normalize(raw)
  if (normalized === '.' || normalized === '..' || normalized.startsWith('../')) {
    throw new TrackerError('INVALID_CONFIG_PATH', '配置项 workflowFile 不能通过 .. 离开项目根目录。')
  }
  if (!/\.(?:md|markdown)$/i.test(normalized)) {
    throw new TrackerError('INVALID_CONFIG_PATH', '配置项 workflowFile 必须指向 .md 或 .markdown 文件。')
  }
  return normalized
}

/** @param {unknown} value */
function normalizeHistoryLimit(value) {
  if (value === undefined || value === null) return DEFAULT_HISTORY_LIMIT
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed < 1) return DEFAULT_HISTORY_LIMIT
  return Math.min(parsed, MAX_HISTORY_LIMIT)
}

/**
 * Validate an optional project-relative prompt template path.
 * @param {unknown} value
 * @param {string} optionName
 * @returns {string} normalized forward-slash path
 */
export function normalizePromptTemplateFile(value, optionName = 'promptTemplateFile') {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new TrackerError('INVALID_CONFIG_PATH', `配置项 ${optionName} 必须是非空的项目相对 Markdown 路径。`)
  }
  const raw = value.trim().replaceAll('\\', '/')
  if (raw.startsWith('/') || raw.startsWith('//') || /^[A-Za-z]:/.test(raw)) {
    throw new TrackerError('INVALID_CONFIG_PATH', `配置项 ${optionName} 必须是项目根目录内的相对路径，不能是绝对路径。`)
  }
  const normalized = path.posix.normalize(raw)
  if (normalized === '.' || normalized === '..' || normalized.startsWith('../')) {
    throw new TrackerError('INVALID_CONFIG_PATH', `配置项 ${optionName} 不能通过 .. 离开项目根目录。`)
  }
  if (!/\.(?:md|markdown)$/i.test(normalized)) {
    throw new TrackerError('INVALID_CONFIG_PATH', `配置项 ${optionName} 必须指向 .md 或 .markdown 文件。`)
  }
  return normalized
}

function resolveProjectFile(cwd, relativePath) {
  const target = path.resolve(cwd, ...relativePath.split('/'))
  const relative = path.relative(cwd, target)
  if (relative === '' || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new TrackerError('INVALID_CONFIG_PATH', '模板路径必须位于项目根目录内。')
  }
  return target
}

function promptTemplateMeta(kind = 'builtin', options = {}) {
  return {
    kind,
    path: options.path ?? null,
    attemptedPath: options.attemptedPath ?? null,
    fallbackReason: options.fallbackReason ?? null,
  }
}

function builtinPromptTemplates() {
  return { full: promptTemplateMeta(), short: promptTemplateMeta() }
}

function templateMetadata(bundle) {
  return {
    full: { ...bundle.full.meta },
    short: { ...bundle.short.meta },
  }
}

/** @param {string[]} notes */
function noteArray(notes) {
  return notes.filter(note => typeof note === 'string' && note.trim() !== '').map(note => note.trim())
}

/**
 * @param {object} location
 * @param {string} source
 * @param {string} workflowFile
 */
function readySnapshotFromSource(location, source, workflowFile, readAt, templates = null) {
  const bundle = templates ?? { full: { text: null, meta: promptTemplateMeta() }, short: { text: null, meta: promptTemplateMeta() } }
  const inspected = inspectWorkflowSource(source, {
    fallbackProject: location.rootName,
    fileLabel: workflowFile,
    fullTemplate: bundle.full.text ?? undefined,
    shortTemplate: bundle.short.text ?? undefined,
  })
  if (inspected.state !== null) inspected.state.notes = noteArray(inspected.state.notes)
  return {
    status: inspected.status,
    workflowFile,
    projectRoot: location.cwd,
    projectDirectoryName: location.rootName,
    revision: inspected.revision ?? null,
    state: inspected.state,
    prompt: inspected.prompt,
    prompts: inspected.prompts ?? {},
    shortPrompt: inspected.shortPrompt ?? null,
    shortPrompts: inspected.shortPrompts ?? {},
    promptTemplates: templateMetadata(bundle),
    error: inspected.error,
    warnings: inspected.warnings ?? [],
    readAt,
  }
}

/** @param {unknown} error */
function nodeErrorCode(error) {
  return error !== null && typeof error === 'object' && 'code' in error ? String(error.code) : undefined
}

export class WorkflowTrackerService {
  /**
   * @param {import('@deepseek-ai/cordis').Context} ctx
   * @param {{workflowFile?:string, historyLimit?:number, promptTemplateFile?:unknown, shortPromptTemplateFile?:unknown}} [config]
   */
  constructor(ctx, config = {}) {
    this.ctx = ctx
    this.rawWorkflowFile = config?.workflowFile ?? DEFAULT_WORKFLOW_FILE
    this.historyLimit = normalizeHistoryLimit(config?.historyLimit)
    this.rawPromptTemplateFile = config?.promptTemplateFile
    this.rawShortPromptTemplateFile = config?.shortPromptTemplateFile
    /** @type {Map<string, {baseline: object|null, versions: object[]}>} */
    this.histories = new Map()
    this.historySequence = 0
    /** @type {Map<string, Promise<void>>} */
    this.queues = new Map()
  }

  /**
   * Read and parse the current session project's WORKFLOW.md.
   * @param {string} sessionId DSH Session identity from the right-sidebar slot
   * @returns {Promise<object>} a renderable snapshot, including expected failures
   */
  async getState(sessionId) {
    try {
      const location = this.resolveLocation(sessionId)
      return await this.readSnapshot(location)
    } catch (error) {
      return {
        status: 'error',
        workflowFile: typeof this.rawWorkflowFile === 'string' ? this.rawWorkflowFile : String(this.rawWorkflowFile),
        projectRoot: null,
        projectDirectoryName: null,
        revision: null,
        state: null,
        prompt: null,
        prompts: {},
        shortPrompt: null,
        shortPrompts: {},
        promptTemplates: builtinPromptTemplates(),
        error: publicError(error),
        warnings: [],
        readAt: new Date().toISOString(),
      }
    }
  }

  /**
   * Load the Flow view and record the previous version when the source
   * revision changed. This is the only read path that appends history;
   * polling getState and panel mutations never do.
   * @param {string} sessionId DSH Session identity
   * @returns {Promise<{snapshot:object, history:object[], historyLimit:number}>}
   */
  async getFlowState(sessionId) {
    let location
    try {
      location = this.resolveLocation(sessionId)
    } catch {
      return { snapshot: await this.getState(sessionId), history: [], historyLimit: this.historyLimit }
    }
    return this.enqueue(location.target, async () => {
      const withSource = await this.readSnapshot(location, { includeSource: true })
      const source = typeof withSource.source === 'string' ? withSource.source : null
      const snapshot = { ...withSource }
      delete snapshot.source
      const state = this.recordFlowHistory(location, source, snapshot)
      return { snapshot, history: this.historyMetadata(state), historyLimit: this.historyLimit }
    })
  }

  /**
   * Read the raw source for the source viewer. Parsing is deliberately not
   * required: malformed frontmatter must remain available for repair.
   * @param {string} sessionId DSH Session identity
   * @returns {Promise<object>} raw text plus its revision, or a public failure
   */
  async getSource(sessionId) {
    let location
    try {
      location = this.resolveLocation(sessionId)
    } catch (error) {
      return { ok: false, ...publicError(error) }
    }
    const readAt = new Date().toISOString()
    try {
      const info = await stat(location.target)
      if (!info.isFile()) {
        return { ok: false, code: 'WORKFLOW_NOT_FILE', message: `${location.workflowFile} 不是普通文件。`, details: {} }
      }
      if (info.size > MAX_WORKFLOW_BYTES) {
        return { ok: false, code: 'WORKFLOW_TOO_LARGE', message: `${location.workflowFile} 超过 1 MiB 上限，无法安全编辑。`, details: {} }
      }
      const source = await readFile(location.target, 'utf8')
      const snapshot = await this.snapshotFromSource(location, source, readAt)
      return {
        ok: true,
        exists: true,
        workflowFile: location.workflowFile,
        projectRoot: location.cwd,
        revision: revisionOf(source),
        source,
        snapshot,
        readAt,
      }
    } catch (error) {
      if (nodeErrorCode(error) === 'ENOENT') {
        return {
          ok: true,
          exists: false,
          workflowFile: location.workflowFile,
          projectRoot: location.cwd,
          revision: null,
          source: '',
          snapshot: await this.readSnapshot(location),
          readAt,
        }
      }
      return {
        ok: false,
        code: 'READ_FAILED',
        message: `读取 ${location.workflowFile} 源码失败：${error instanceof Error ? error.message : String(error)}`,
        details: {},
      }
    }
  }

  /**
   * Persist the editor's complete raw source. The client supplies no path;
   * only the configured project-relative Markdown file can be written. The
   * revision check uses the full current file text and runs before write.
   * @param {string} sessionId DSH Session identity
   * @param {string} source complete replacement source
   * @param {string|null} revision revision shown when editing started; null creates a missing file
   * @returns {Promise<{ok:boolean, code?:string, message?:string, snapshot?:object, source?:string, revision?:string}>}
   */
  async saveSource(sessionId, source, revision) {
    let location
    try {
      location = this.resolveLocation(sessionId)
      if (typeof source !== 'string') throw new TrackerError('INVALID_REQUEST', 'WORKFLOW.md 源码必须是文本。')
      if (Buffer.byteLength(source, 'utf8') > MAX_WORKFLOW_BYTES) {
        throw new TrackerError('WORKFLOW_TOO_LARGE', `${location.workflowFile} 的源码超过 1 MiB 上限，未写入。`)
      }
      if (revision !== null && (typeof revision !== 'string' || revision === '')) {
        throw new TrackerError('INVALID_REQUEST', '缺少 WORKFLOW.md 源码的版本指纹，请重新载入源码后再保存。')
      }
    } catch (error) {
      return { ok: false, ...publicError(error), snapshot: await this.getState(sessionId) }
    }
    return this.enqueue(location.target, async () => {
      let current = null
      try {
        const info = await stat(location.target)
        if (!info.isFile()) {
          return {
            ok: false,
            code: 'WORKFLOW_NOT_FILE',
            message: `${location.workflowFile} 不是普通文件。`,
            details: {},
            snapshot: await this.readSnapshot(location),
          }
        }
        if (info.size > MAX_WORKFLOW_BYTES) {
          return {
            ok: false,
            code: 'WORKFLOW_TOO_LARGE',
            message: `${location.workflowFile} 超过 1 MiB 上限，无法安全编辑。`,
            details: {},
            snapshot: await this.readSnapshot(location),
          }
        }
        current = await readFile(location.target, 'utf8')
      } catch (error) {
        if (nodeErrorCode(error) !== 'ENOENT') {
          return {
            ok: false,
            code: 'READ_FAILED',
            message: `读取 ${location.workflowFile} 失败：${error instanceof Error ? error.message : String(error)}`,
            details: {},
            snapshot: await this.readSnapshot(location),
          }
        }
      }
      const currentRevision = current === null ? null : revisionOf(current)
      if (currentRevision !== revision) {
        return {
          ok: false,
          code: 'STALE_REVISION',
          message: current === null
            ? `${location.workflowFile} 的创建目标已变化，请重新载入源码后再保存；当前草稿未被覆盖。`
            : `${location.workflowFile} 在打开源码后已被修改，请重新载入源码后再保存；当前草稿未被覆盖。`,
          details: { currentRevision },
          snapshot: await this.readSnapshot(location),
        }
      }
      try {
        await writeFile(location.target, source, 'utf8')
      } catch (error) {
        return {
          ok: false,
          code: 'WRITE_FAILED',
          message: `写入 ${location.workflowFile} 失败：${error instanceof Error ? error.message : String(error)}`,
          details: {},
          snapshot: await this.readSnapshot(location),
        }
      }
      let persisted
      try {
        persisted = await readFile(location.target, 'utf8')
      } catch (error) {
        return {
          ok: false,
          code: 'VERIFY_READ_FAILED',
          message: `源码已写入但回读失败：${error instanceof Error ? error.message : String(error)}`,
          details: {},
          snapshot: await this.readSnapshot(location),
        }
      }
      if (persisted !== source) {
        return {
          ok: false,
          code: 'VERIFY_WRITE_FAILED',
          message: '源码写入后的回读内容与提交内容不一致，请重新读取文件后核对。',
          details: {},
          snapshot: await this.snapshotFromSource(location, persisted, new Date().toISOString()),
        }
      }
      return {
        ok: true,
        snapshot: await this.snapshotFromSource(location, persisted, new Date().toISOString()),
        workflowFile: location.workflowFile,
        source: persisted,
        revision: revisionOf(persisted),
      }
    })
  }

  /** @param {{baseline: object|null, versions: object[]}|undefined} state */
  historyMetadata(state) {
    return (state?.versions ?? []).map(entry => ({
      id: entry.id,
      revision: entry.revision,
      status: entry.status,
      readAt: entry.readAt,
      recordedAt: entry.recordedAt,
    }))
  }

  /**
   * Keep one previous Flow-view version, deduplicated by source revision.
   * @param {{baseline: object|null, versions: object[]}} state
   * @param {unknown} source
   * @param {{status?:string,readAt?:string}} snapshot
   * @param {string} recordedAt
   */
  archiveHistoryVersion(state, source, snapshot, recordedAt) {
    if (typeof source !== 'string') return
    const revision = revisionOf(source)
    const entry = {
      id: `history-${++this.historySequence}`,
      revision,
      source,
      status: snapshot?.status ?? 'unknown',
      readAt: snapshot?.readAt ?? null,
      recordedAt,
    }
    state.versions = [entry, ...state.versions.filter(item => item.revision !== revision)]
      .slice(0, this.historyLimit)
  }

  /**
   * Record a Flow-view load. A changed source appends the previous baseline;
   * an unchanged source only refreshes metadata.
   * @param {{target:string}} location
   * @param {string|null} source
   * @param {object} snapshot
   */
  recordFlowHistory(location, source, snapshot) {
    let state = this.histories.get(location.target)
    if (state === undefined) {
      state = { baseline: null, versions: [] }
      this.histories.set(location.target, state)
    }
    const revision = typeof source === 'string' ? revisionOf(source) : null
    if (state.baseline !== null && state.baseline.revision !== revision) {
      this.archiveHistoryVersion(state, state.baseline.source, state.baseline, new Date().toISOString())
    }
    state.baseline = {
      source: typeof source === 'string' ? source : null,
      revision,
      status: snapshot.status,
      readAt: snapshot.readAt,
    }
    return state
  }

  /**
   * Panel mutations update the current Flow baseline without adding history.
   * @param {{target:string}} location
   * @param {string|null} source
   * @param {object} snapshot
   */
  syncFlowBaseline(location, source, snapshot) {
    const state = this.histories.get(location.target)
    if (state === undefined) return
    state.baseline = {
      source: typeof source === 'string' ? source : null,
      revision: typeof source === 'string' ? revisionOf(source) : null,
      status: snapshot.status,
      readAt: snapshot.readAt,
    }
  }

  /**
   * Restore a stored Flow version. The version currently being replaced is
   * archived first, so a rollback itself can be rolled back. The target entry
   * becomes current and is removed from the history list.
   * @param {string} sessionId DSH Session identity
   * @param {string} versionId history entry id returned by getFlowState
   * @param {string|null} revision revision of the displayed current workflow
   * @returns {Promise<{ok:boolean, code?:string, message?:string, snapshot?:object, history?:object[]}>}
   */
  async rollbackHistory(sessionId, versionId, revision) {
    let location
    try {
      location = this.resolveLocation(sessionId)
      if (typeof versionId !== 'string' || versionId === '') {
        throw new TrackerError('INVALID_REQUEST', '缺少要回滚的历史版本。')
      }
      if (revision !== null && (typeof revision !== 'string' || revision === '')) {
        throw new TrackerError('INVALID_REQUEST', '缺少工作流的版本指纹，请重新读取后再回滚。')
      }
    } catch (error) {
      return {
        ok: false, ...publicError(error), snapshot: await this.getState(sessionId),
        history: [], historyLimit: this.historyLimit,
      }
    }
    return this.enqueue(location.target, async () => {
      const state = this.histories.get(location.target)
      const target = state?.versions.find(entry => entry.id === versionId)
      const history = this.historyMetadata(state)
      if (state === undefined || target === undefined) {
        return {
          ok: false, code: 'HISTORY_NOT_FOUND',
          message: '要回滚的历史版本已不存在，请重新读取流程。',
          details: {}, snapshot: await this.readSnapshot(location), history, historyLimit: this.historyLimit,
        }
      }
      const withSource = await this.readSnapshot(location, { includeSource: true })
      const { source: currentSource, ...currentSnapshot } = withSource
      if ((currentSnapshot.revision ?? null) !== revision) {
        return {
          ok: false, code: 'STALE_REVISION',
          message: `${location.workflowFile} 在流程显示后已被修改，请先重新读取流程，再回滚历史版本。`,
          details: { currentRevision: currentSnapshot.revision ?? null },
          snapshot: currentSnapshot, history, historyLimit: this.historyLimit,
        }
      }
      try {
        await writeFile(location.target, target.source, 'utf8')
      } catch (error) {
        return {
          ok: false, code: 'WRITE_FAILED',
          message: `回滚写入 ${location.workflowFile} 失败：${error instanceof Error ? error.message : String(error)}`,
          details: {}, snapshot: await this.readSnapshot(location), history, historyLimit: this.historyLimit,
        }
      }
      let persisted
      try {
        persisted = await readFile(location.target, 'utf8')
      } catch (error) {
        return {
          ok: false, code: 'VERIFY_READ_FAILED',
          message: `回滚已写入但回读失败：${error instanceof Error ? error.message : String(error)}`,
          details: {}, snapshot: await this.readSnapshot(location), history, historyLimit: this.historyLimit,
        }
      }
      if (persisted !== target.source) {
        return {
          ok: false, code: 'VERIFY_WRITE_FAILED',
          message: '回滚写入后的回读内容与历史版本不一致，请重新读取文件后核对。',
          details: {},
          snapshot: await this.snapshotFromSource(location, persisted, new Date().toISOString()),
          history, historyLimit: this.historyLimit,
        }
      }
      const readAt = new Date().toISOString()
      const snapshot = await this.snapshotFromSource(location, persisted, readAt)
      state.versions = state.versions.filter(entry => entry.id !== versionId)
      if (typeof currentSource === 'string' && (currentSnapshot.revision ?? null) !== target.revision) {
        this.archiveHistoryVersion(state, currentSource, currentSnapshot, readAt)
      }
      state.baseline = {
        source: persisted,
        revision: revisionOf(persisted),
        status: snapshot.status,
        readAt,
      }
      return {
        ok: true, snapshot, history: this.historyMetadata(state), historyLimit: this.historyLimit,
      }
    })
  }

  /**
   * Mark the selected active stage done, persist only the affected frontmatter
   * status scalars (linearly or inside a parallel branch group), then return a
   * fresh snapshot and the transition.
   * @param {string} sessionId DSH Session identity
   * @param {string} stageId active stage the user saw and confirmed
   * @param {string} revision source fingerprint from that snapshot
   * @returns {Promise<{ok:boolean, code?:string, message?:string, snapshot:object, transition?:object}>}
   */
  async advanceStage(sessionId, stageId, revision) {
    return this.mutateStage(sessionId, stageId, revision, 'advance')
  }

  /**
   * Roll back a completed stage and every dependent stage, persist only the
   * affected status scalars, then return a fresh snapshot and rollback details.
   * @param {string} sessionId DSH Session identity
   * @param {string} stageId completed stage the user chose to roll back
   * @param {string} revision source fingerprint from that snapshot
   * @returns {Promise<{ok:boolean, code?:string, message?:string, snapshot:object, rollback?:object}>}
   */
  async rollbackStage(sessionId, stageId, revision) {
    return this.mutateStage(sessionId, stageId, revision, 'rollback')
  }

  /**
   * Replace one stage's lightweight checklist items and persist the file.
   * Stage status is never changed; the fresh snapshot regenerates both the
   * full and short prompts from the updated checklist.
   * @param {string} sessionId DSH Session identity
   * @param {string} stageId stage whose checklist is being edited
   * @param {{text:string,checked:boolean}[]} items complete replacement list
   * @param {string} revision source fingerprint from the displayed snapshot
   * @returns {Promise<{ok:boolean, code?:string, message?:string, snapshot:object, checklist?:object[]}>}
   */
  async setStageChecklist(sessionId, stageId, items, revision) {
    let location
    try {
      location = this.resolveLocation(sessionId)
      if (typeof stageId !== 'string' || stageId === '') {
        throw new TrackerError('INVALID_REQUEST', '缺少要更新小步骤的阶段 id。')
      }
      if (!Array.isArray(items)) throw new TrackerError('INVALID_REQUEST', '小步骤列表必须是数组。')
      if (typeof revision !== 'string' || revision === '') {
        throw new TrackerError('INVALID_REQUEST', '缺少 WORKFLOW.md 的版本指纹，请刷新后重试。')
      }
    } catch (error) {
      return { ok: false, ...publicError(error), snapshot: await this.getState(sessionId) }
    }
    return this.enqueue(location.target, async () => {
      let source
      try {
        const info = await stat(location.target)
        if (!info.isFile()) throw new TrackerError('WORKFLOW_NOT_FILE', `${location.workflowFile} 不是普通文件。`)
        if (info.size > MAX_WORKFLOW_BYTES) throw new TrackerError('WORKFLOW_TOO_LARGE', `${location.workflowFile} 超过 1 MiB 上限。`)
        source = await readFile(location.target, 'utf8')
      } catch (error) {
        if (error instanceof TrackerError) return { ok: false, ...publicError(error), snapshot: await this.readSnapshot(location) }
        if (nodeErrorCode(error) === 'ENOENT') {
          return {
            ok: false,
            code: 'WORKFLOW_NOT_FOUND',
            message: `项目根目录中没有 ${location.workflowFile}。`,
            details: {},
            snapshot: await this.readSnapshot(location),
          }
        }
        return {
          ok: false,
          code: 'READ_FAILED',
          message: `读取 ${location.workflowFile} 失败：${error instanceof Error ? error.message : String(error)}`,
          details: {},
          snapshot: await this.readSnapshot(location),
        }
      }
      let next
      try {
        next = setStageChecklist(source, {
          stageId,
          items,
          expectedRevision: revision,
        })
      } catch (error) {
        return { ok: false, ...publicError(error), snapshot: await this.readSnapshot(location) }
      }
      try {
        await writeFile(location.target, next.source, 'utf8')
      } catch (error) {
        return {
          ok: false,
          code: 'WRITE_FAILED',
          message: `写入 ${location.workflowFile} 失败：${error instanceof Error ? error.message : String(error)}`,
          details: {},
          snapshot: await this.readSnapshot(location),
        }
      }
      let persisted
      try {
        persisted = await readFile(location.target, 'utf8')
      } catch (error) {
        return {
          ok: false,
          code: 'VERIFY_READ_FAILED',
          message: `执行清单已写入但回读失败：${error instanceof Error ? error.message : String(error)}`,
          details: {},
          snapshot: await this.readSnapshot(location),
        }
      }
      const snapshot = await this.snapshotFromSource(location, persisted, new Date().toISOString())
      this.syncFlowBaseline(location, persisted, snapshot)
      const persistedChecklist = snapshot.state?.stages?.find(stage => stage.id === stageId)?.checklist
      return {
        ok: true,
        checklist: persistedChecklist ?? next.checklist,
        snapshot,
      }
    })
  }

  /**
   * Run one serialized stage mutation against the session's WORKFLOW.md.
   * @param {string} sessionId
   * @param {string} stageId
   * @param {string} revision
   * @param {'advance'|'rollback'} operation
   */
  async mutateStage(sessionId, stageId, revision, operation) {
    let location
    try {
      location = this.resolveLocation(sessionId)
      if (typeof stageId !== 'string' || stageId === '') {
        throw new TrackerError('INVALID_REQUEST', operation === 'advance' ? '缺少要完成的阶段 id。' : '缺少要回撤的阶段 id。')
      }
      if (typeof revision !== 'string' || revision === '') throw new TrackerError('INVALID_REQUEST', '缺少 WORKFLOW.md 的版本指纹，请刷新后重试。')
    } catch (error) {
      return { ok: false, ...publicError(error), snapshot: await this.getState(sessionId) }
    }
    return this.enqueue(location.target, async () => {
      let source
      try {
        const info = await stat(location.target)
        if (!info.isFile()) throw new TrackerError('WORKFLOW_NOT_FILE', `${location.workflowFile} 不是普通文件。`)
        if (info.size > MAX_WORKFLOW_BYTES) throw new TrackerError('WORKFLOW_TOO_LARGE', `${location.workflowFile} 超过 1 MiB 上限。`)
        source = await readFile(location.target, 'utf8')
      } catch (error) {
        if (error instanceof TrackerError) return { ok: false, ...publicError(error), snapshot: await this.readSnapshot(location) }
        if (nodeErrorCode(error) === 'ENOENT') {
          return {
            ok: false,
            code: 'WORKFLOW_NOT_FOUND',
            message: `项目根目录中没有 ${location.workflowFile}。`,
            details: {},
            snapshot: await this.readSnapshot(location),
          }
        }
        return {
          ok: false,
          code: 'READ_FAILED',
          message: `读取 ${location.workflowFile} 失败：${error instanceof Error ? error.message : String(error)}`,
          details: {},
          snapshot: await this.readSnapshot(location),
        }
      }
      let next
      try {
        next = operation === 'advance'
          ? advanceWorkflowText(source, {
            expectedStageId: stageId,
            expectedRevision: revision,
            fallbackProject: location.rootName,
            fileLabel: location.workflowFile,
          })
          : rollbackWorkflowText(source, {
            stageId,
            expectedRevision: revision,
            fallbackProject: location.rootName,
            fileLabel: location.workflowFile,
          })
      } catch (error) {
        return { ok: false, ...publicError(error), snapshot: await this.readSnapshot(location) }
      }
      try {
        await writeFile(location.target, next.source, 'utf8')
      } catch (error) {
        return {
          ok: false,
          code: 'WRITE_FAILED',
          message: `写入 ${location.workflowFile} 失败：${error instanceof Error ? error.message : String(error)}`,
          details: {},
          snapshot: await this.readSnapshot(location),
        }
      }
      let persisted
      try {
        persisted = await readFile(location.target, 'utf8')
      } catch (error) {
        return {
          ok: false,
          code: 'VERIFY_READ_FAILED',
          message: `状态已写入但回读失败：${error instanceof Error ? error.message : String(error)}`,
          details: {},
          snapshot: await this.readSnapshot(location),
        }
      }
      const snapshot = await this.snapshotFromSource(location, persisted, new Date().toISOString())
      this.syncFlowBaseline(location, persisted, snapshot)
      const result = { ok: true, snapshot }
      if (operation === 'advance') result.transition = next.transition
      else result.rollback = next.rollback
      return result
    })
  }

  /**
   * Resolve the configured file strictly inside the Session working directory.
   * @param {string} sessionId
   */
  resolveLocation(sessionId) {
    if (typeof sessionId !== 'string' || sessionId === '') throw new TrackerError('INVALID_SESSION', '缺少会话标识，无法定位项目目录。')
    const session = this.ctx.sessions.get(sessionId)
    if (session === undefined) throw new TrackerError('SESSION_NOT_FOUND', '当前会话已不在运行，请重新打开会话后重试。')
    const workingDirectory = this.ctx.get('workingDirectory')
    const cwd = workingDirectory?.get(session) ?? session.header.cwd
    if (typeof cwd !== 'string' || cwd === '') throw new TrackerError('NO_WORKSPACE', '当前会话没有项目目录，无法定位 WORKFLOW.md。')
    const resolvedCwd = path.resolve(cwd)
    const workflowFile = normalizeWorkflowFile(this.rawWorkflowFile)
    const target = path.resolve(resolvedCwd, ...workflowFile.split('/'))
    const relative = path.relative(resolvedCwd, target)
    if (relative === '' || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
      throw new TrackerError('INVALID_CONFIG_PATH', '配置项 workflowFile 必须位于项目根目录内。')
    }
    return {
      cwd: resolvedCwd,
      target,
      rootName: path.basename(resolvedCwd) || resolvedCwd,
      workflowFile,
    }
  }

  /** @param {string} target */
  async readPromptTemplateContent(target) {
    return readFile(target, 'utf8')
  }

  /**
   * Read one optional prompt template with precedence:
   * WORKFLOW.md frontmatter > profile config > project convention.
   * Any failure becomes diagnostic metadata and falls back to the built-in
   * template; it never throws to callers.
   * @param {{cwd:string}} location
   * @param {{workflow?:{present:boolean,value:unknown}, configValue:unknown, configKey:string, conventionPath:string}} layers
   */
  async readPromptTemplate(location, layers) {
    const workflow = layers.workflow ?? { present: false, value: undefined }
    const kind = workflow.present === true
      ? 'workflow'
      : layers.configValue !== undefined
        ? 'config'
        : 'project'
    const explicit = kind !== 'project'
    const rawValue = kind === 'workflow'
      ? workflow.value
      : kind === 'config'
        ? layers.configValue
        : layers.conventionPath
    if (explicit && typeof rawValue === 'string' && rawValue.trim() === '') {
      return { text: null, meta: promptTemplateMeta() }
    }
    let attemptedPath = null
    let relative
    if (explicit) {
      attemptedPath = typeof rawValue === 'string' ? rawValue.trim().replaceAll('\\', '/') : null
      try {
        relative = normalizePromptTemplateFile(rawValue, layers.configKey)
      } catch {
        return {
          text: null,
          meta: promptTemplateMeta('builtin', { attemptedPath, fallbackReason: 'invalid_path' }),
        }
      }
    } else {
      relative = layers.conventionPath
      attemptedPath = relative
    }
    let target
    try {
      target = resolveProjectFile(location.cwd, relative)
    } catch {
      return {
        text: null,
        meta: promptTemplateMeta('builtin', { attemptedPath, fallbackReason: 'invalid_path' }),
      }
    }
    let info
    try {
      info = await stat(target)
    } catch (error) {
      if (nodeErrorCode(error) === 'ENOENT') {
        return {
          text: null,
          meta: explicit
            ? promptTemplateMeta('builtin', { attemptedPath: relative, fallbackReason: 'missing' })
            : promptTemplateMeta('builtin', { attemptedPath: layers.conventionPath }),
        }
      }
      return {
        text: null,
        meta: promptTemplateMeta('builtin', { attemptedPath: relative, fallbackReason: 'read_failed' }),
      }
    }
    if (!info.isFile()) {
      return {
        text: null,
        meta: promptTemplateMeta('builtin', { attemptedPath: relative, fallbackReason: 'not_file' }),
      }
    }
    if (info.size > MAX_PROMPT_TEMPLATE_BYTES) {
      return {
        text: null,
        meta: promptTemplateMeta('builtin', { attemptedPath: relative, fallbackReason: 'too_large' }),
      }
    }
    let content
    try {
      content = await this.readPromptTemplateContent(target)
    } catch {
      return {
        text: null,
        meta: promptTemplateMeta('builtin', { attemptedPath: relative, fallbackReason: 'read_failed' }),
      }
    }
    if (content.trim() === '') {
      return {
        text: null,
        meta: promptTemplateMeta('builtin', { attemptedPath: relative, fallbackReason: 'empty' }),
      }
    }
    return {
      text: content,
      meta: promptTemplateMeta(kind, { path: relative, attemptedPath: relative }),
    }
  }

  /**
   * @param {{cwd:string}} location
   * @param {{full?:{present:boolean,value:unknown}, short?:{present:boolean,value:unknown}}|null} frontmatter
   */
  async readPromptTemplates(location, frontmatter = null) {
    const fields = frontmatter ?? {
      full: { present: false, value: undefined },
      short: { present: false, value: undefined },
    }
    const [full, short] = await Promise.all([
      this.readPromptTemplate(location, {
        workflow: fields.full,
        configValue: this.rawPromptTemplateFile,
        configKey: 'promptTemplateFile',
        conventionPath: DEFAULT_PROMPT_TEMPLATE_FILE,
      }),
      this.readPromptTemplate(location, {
        workflow: fields.short,
        configValue: this.rawShortPromptTemplateFile,
        configKey: 'shortPromptTemplateFile',
        conventionPath: DEFAULT_SHORT_PROMPT_TEMPLATE_FILE,
      }),
    ])
    return { full, short }
  }

  async snapshotFromSource(location, source, readAt, templates = null) {
    const bundle = templates ?? await this.readPromptTemplates(location, extractPromptTemplateFields(source))
    return readySnapshotFromSource(location, source, location.workflowFile, readAt, bundle)
  }

  /**
   * @param {{cwd:string,target:string,rootName:string,workflowFile:string}} location
   */
  async readSnapshot(location, options = {}) {
    const withSource = (snapshot, source = null) => (
      options.includeSource === true ? { ...snapshot, source } : snapshot
    )
    const readTemplateMetadata = async () => templateMetadata(await this.readPromptTemplates(location))
    const readAt = new Date().toISOString()
    let info
    try {
      info = await stat(location.target)
    } catch (error) {
      if (nodeErrorCode(error) === 'ENOENT') {
        const promptTemplates = await readTemplateMetadata()
        return withSource({
          status: 'missing',
          workflowFile: location.workflowFile,
          projectRoot: location.cwd,
          projectDirectoryName: location.rootName,
          revision: null,
          state: null,
          prompt: null,
          prompts: {},
          shortPrompt: null,
          shortPrompts: {},
          promptTemplates,
          error: null,
          warnings: [],
          readAt,
        })
      }
      const promptTemplates = await readTemplateMetadata()
      return withSource(this.readErrorSnapshot(
        location, readAt, 'READ_FAILED',
        `无法访问 ${location.workflowFile}：${error instanceof Error ? error.message : String(error)}`,
        promptTemplates,
      ))
    }
    if (!info.isFile()) {
      return withSource(this.readErrorSnapshot(
        location, readAt, 'WORKFLOW_NOT_FILE', `${location.workflowFile} 不是普通文件。`, await readTemplateMetadata(),
      ))
    }
    if (info.size > MAX_WORKFLOW_BYTES) {
      return withSource(this.readErrorSnapshot(
        location, readAt, 'WORKFLOW_TOO_LARGE', `${location.workflowFile} 超过 1 MiB 上限，无法安全解析。`, await readTemplateMetadata(),
      ))
    }
    let source
    try {
      source = await readFile(location.target, 'utf8')
    } catch (error) {
      return withSource(this.readErrorSnapshot(
        location, readAt, 'READ_FAILED',
        `读取 ${location.workflowFile} 失败：${error instanceof Error ? error.message : String(error)}`,
        await readTemplateMetadata(),
      ))
    }
    return withSource(await this.snapshotFromSource(location, source, readAt), source)
  }

  readErrorSnapshot(location, readAt, code, message, promptTemplates = builtinPromptTemplates()) {
    return {
      status: 'error',
      workflowFile: location.workflowFile,
      projectRoot: location.cwd,
      projectDirectoryName: location.rootName,
      revision: null,
      state: null,
      prompt: null,
      prompts: {},
      shortPrompt: null,
      shortPrompts: {},
      promptTemplates,
      error: { code, message, details: {} },
      warnings: [],
      readAt,
    }
  }

  /**
   * Serialize mutations for one file. A failed write never blocks later work.
   * @template T
   * @param {string} key
   * @param {() => Promise<T>} work
   * @returns {Promise<T>}
   */
  enqueue(key, work) {
    const previous = this.queues.get(key) ?? Promise.resolve()
    const run = previous.catch(() => {}).then(work)
    const tail = run.then(() => undefined, () => undefined)
    this.queues.set(key, tail)
    void tail.finally(() => {
      if (this.queues.get(key) === tail) this.queues.delete(key)
    })
    return run
  }
}

/**
 * Typert protocol v1 reads these plain markers from the service prototype.
 * Declaring them directly avoids a build-time decorator transform and keeps
 * this linked package free of a second copy of DSH's protocol module.
 */
Object.defineProperty(WorkflowTrackerService.prototype, REMOTE_METHOD_DESCRIPTOR, {
  configurable: true,
  value: Object.freeze({
    version: 1,
    methods: Object.freeze([
      Object.freeze({ method: 'getState', invocation: Object.freeze({ kind: 'direct' }) }),
      Object.freeze({ method: 'getFlowState', invocation: Object.freeze({ kind: 'direct' }) }),
      Object.freeze({ method: 'getSource', invocation: Object.freeze({ kind: 'direct' }) }),
      Object.freeze({ method: 'saveSource', invocation: Object.freeze({ kind: 'direct' }) }),
      Object.freeze({ method: 'rollbackHistory', invocation: Object.freeze({ kind: 'direct' }) }),
      Object.freeze({ method: 'advanceStage', invocation: Object.freeze({ kind: 'direct' }) }),
      Object.freeze({ method: 'rollbackStage', invocation: Object.freeze({ kind: 'direct' }) }),
      Object.freeze({ method: 'setStageChecklist', invocation: Object.freeze({ kind: 'direct' }) }),
    ]),
  }),
})

/**
 * DSH Host plugin entry. Registers one Cordis service and its Typert Gateway
 * binding; project files are read only when an RPC method is invoked.
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {{workflowFile?:string, historyLimit?:number}} [config]
 */
export function apply(ctx, config = {}) {
  const service = new WorkflowTrackerService(ctx, config)
  Object.defineProperty(service, 'typertRemote', {
    enumerable: true,
    value: Object.freeze({ service, serviceKey: SERVICE_KEY, namespace: SERVICE_NAMESPACE }),
  })
  ctx.reflect.provide(SERVICE_KEY, service)
}
