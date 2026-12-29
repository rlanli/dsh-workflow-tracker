/**
 * Host half: file I/O and the Typert Remote service used by the Workflow tab.
 * The project directory comes from the live DSH session, never from the browser.
 */
import { readFile, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import {
  advanceWorkflowText,
  inspectWorkflowSource,
  MAX_WORKFLOW_BYTES,
  rollbackWorkflowText,
  setStageChecklist,
  WorkflowError,
} from './workflow.js'

const SERVICE_KEY = 'workflowTracker'
const SERVICE_NAMESPACE = 'workflowTracker'
const DEFAULT_WORKFLOW_FILE = 'WORKFLOW.md'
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

/** @param {string[]} notes */
function noteArray(notes) {
  return notes.filter(note => typeof note === 'string' && note.trim() !== '').map(note => note.trim())
}

/**
 * @param {object} location
 * @param {string} source
 * @param {string} workflowFile
 */
function readySnapshotFromSource(location, source, workflowFile, readAt) {
  const inspected = inspectWorkflowSource(source, {
    fallbackProject: location.rootName,
    fileLabel: workflowFile,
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
   * @param {{workflowFile?:string}} [config]
   */
  constructor(ctx, config = {}) {
    this.ctx = ctx
    this.rawWorkflowFile = config?.workflowFile ?? DEFAULT_WORKFLOW_FILE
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
        error: publicError(error),
        warnings: [],
        readAt: new Date().toISOString(),
      }
    }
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
      const snapshot = readySnapshotFromSource(location, persisted, location.workflowFile, new Date().toISOString())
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
      const result = {
        ok: true,
        snapshot: readySnapshotFromSource(location, persisted, location.workflowFile, new Date().toISOString()),
      }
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

  /**
   * @param {{cwd:string,target:string,rootName:string,workflowFile:string}} location
   */
  async readSnapshot(location) {
    const readAt = new Date().toISOString()
    let info
    try {
      info = await stat(location.target)
    } catch (error) {
      if (nodeErrorCode(error) === 'ENOENT') {
        return {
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
          error: null,
          warnings: [],
          readAt,
        }
      }
      return this.readErrorSnapshot(location, readAt, 'READ_FAILED', `无法访问 ${location.workflowFile}：${error instanceof Error ? error.message : String(error)}`)
    }
    if (!info.isFile()) {
      return this.readErrorSnapshot(location, readAt, 'WORKFLOW_NOT_FILE', `${location.workflowFile} 不是普通文件。`)
    }
    if (info.size > MAX_WORKFLOW_BYTES) {
      return this.readErrorSnapshot(location, readAt, 'WORKFLOW_TOO_LARGE', `${location.workflowFile} 超过 1 MiB 上限，无法安全解析。`)
    }
    let source
    try {
      source = await readFile(location.target, 'utf8')
    } catch (error) {
      return this.readErrorSnapshot(location, readAt, 'READ_FAILED', `读取 ${location.workflowFile} 失败：${error instanceof Error ? error.message : String(error)}`)
    }
    return readySnapshotFromSource(location, source, location.workflowFile, readAt)
  }

  readErrorSnapshot(location, readAt, code, message) {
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
 * @param {{workflowFile?:string}} [config]
 */
export function apply(ctx, config = {}) {
  const service = new WorkflowTrackerService(ctx, config)
  Object.defineProperty(service, 'typertRemote', {
    enumerable: true,
    value: Object.freeze({ service, serviceKey: SERVICE_KEY, namespace: SERVICE_NAMESPACE }),
  })
  ctx.reflect.provide(SERVICE_KEY, service)
}
