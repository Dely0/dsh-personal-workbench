/**
 * 任务域请求控制器（纯 TypeScript，不依赖 React / DOM）。
 *
 * 三件事各自收口，避免同一语义在 hook 里再算一遍：
 * 1. 详情读取（详情/事件/复盘/关联知识）与刷新共用一个带代数的读取器：
 *    选择、关闭、重试都会递增代数，慢返回与旧错误不能覆盖后选任务或其知识。
 * 2. 显式刷新可取代旧轮询，后发的轮询遇到在途刷新则跳过。详情首开与写后对账串行。
 * 3. 任务/子任务创建先规范化 payload，再按 payload 做同步单飞；网络失败不自动重试
 *    （非幂等 POST），成功/失败都解锁，错误交给调用方注入的 onError 报告。
 */
import type { ApiRequestOptions } from './api.js'
import type { PendingCompletionsResponse, PendingCompletionView } from '../shared/contracts.js'
import type { Bootstrap, KnowledgeEntry, Task, TaskDetail } from './viewTypes.js'
import { MAX_ESTIMATE_MINUTES } from './capacity.js'
import { localDateString } from './format.js'

export type TaskRequest = <T>(path: string, init?: RequestInit, options?: ApiRequestOptions) => Promise<T>

export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

// ---------------------------------------------------------------------------
// 通用并发原语
// ---------------------------------------------------------------------------

/** 两次定时触发重叠时跳过后一次。下一次触发不受本次异常影响。 */
export function createSingleRun(): (task: () => Promise<void>) => Promise<void> {
  let running = false
  return async (task) => {
    if (running) return
    running = true
    try {
      await task()
    } finally {
      running = false
    }
  }
}

// ---------------------------------------------------------------------------
// 创建 payload 规范化 + 单飞
// ---------------------------------------------------------------------------

export function buildTaskCreatePayload(form: FormData): Record<string, unknown> | null {
  const title = String(form.get('title') ?? '').trim()
  if (title === '') return null
  const due = String(form.get('due') ?? '')
  const dueAt = due === '' ? null : new Date(due).toISOString()
  const recurrenceCode = String(form.get('recurrence') ?? 'none')
  const recurrenceAnchor = dueAt !== null ? new Date(dueAt) : new Date()
  /**
   * 与编辑弹窗同一规则：留空 = null（走默认耗时），非法值当作没填；
   * 服务端还会再夹一次，但这里不把脏值发出去。
   */
  const estimatedRaw = String(form.get('estimatedMinutes') ?? '').trim()
  const estimatedParsed = estimatedRaw === '' ? null : Number(estimatedRaw)
  const estimatedMinutes = estimatedParsed !== null && Number.isFinite(estimatedParsed) && estimatedParsed >= 1
    ? Math.min(MAX_ESTIMATE_MINUTES, Math.round(estimatedParsed))
    : null
  return {
    title,
    description: String(form.get('description') ?? ''),
    typeCode: String(form.get('type') ?? ''),
    priorityCode: String(form.get('priority') ?? ''),
    statusCode: String(form.get('status') ?? 'todo'),
    workspacePath: String(form.get('workspacePath') ?? '').trim() || null,
    dueAt,
    estimatedMinutes,
    allDay: form.get('allDay') !== null,
    recurrenceCode: recurrenceCode === 'none' ? null : recurrenceCode,
    recurrenceRule: recurrenceCode === 'none' ? undefined : {
      interval: 1,
      startDate: localDateString(recurrenceAnchor),
      weekdays: [recurrenceAnchor.getDay()],
      monthDay: recurrenceAnchor.getDate(),
    },
  }
}

export type SubtaskParent = Pick<Task, 'id' | 'typeCode' | 'priorityCode'>

export function buildSubtaskCreatePayload(form: FormData, parent: SubtaskParent): Record<string, unknown> | null {
  const title = String(form.get('title') ?? '').trim()
  if (title === '') return null
  const due = String(form.get('due') ?? '')
  return {
    title,
    typeCode: String(form.get('type') ?? parent.typeCode),
    priorityCode: String(form.get('priority') ?? parent.priorityCode),
    statusCode: 'todo',
    parentId: parent.id,
    dueAt: due === '' ? null : new Date(due).toISOString(),
  }
}

export function createRequestKey(kind: 'task' | 'subtask', payload: Record<string, unknown>): string {
  return kind + ':' + JSON.stringify(payload)
}

/** 乐观归档失败时把任务放回原位置；已存在则原样返回，避免重复行。 */
export function restoreTaskToList(tasks: Task[], task: Task, index: number): Task[] {
  if (tasks.some((item) => item.id === task.id)) return tasks
  const next = [...tasks]
  const at = Number.isInteger(index) && index >= 0 && index <= next.length ? index : next.length
  next.splice(at, 0, task)
  return next
}

// ---------------------------------------------------------------------------
// 统一详情 / 刷新读取器
// ---------------------------------------------------------------------------

export type TaskDataSnapshot = {
  bootstrap: Bootstrap
  tasks: Task[]
  pendingCompletions: PendingCompletionView | null
}

export type TaskDataCallbacks = {
  onSnapshot: (snapshot: TaskDataSnapshot) => void
  onDetail: (detail: TaskDetail | null) => void
  onKnowledge: (entries: KnowledgeEntry[]) => void
  onError: (message: string) => void
}

export type TaskDataRequests = {
  refresh: (source?: 'poll') => Promise<void>
  snapshotVersion: () => number
  loadDetail: (taskId: string) => void
  loadKnowledge: (taskId: string) => Promise<void>
  clearTaskSelection: () => void
  currentTaskId: () => string | null
  selectionVersion: () => number
  isCurrentSelection: (taskId: string, version: number) => boolean
}

export function createTaskDataRequests(request: TaskRequest, callbacks: TaskDataCallbacks): TaskDataRequests {
  let selectedId: string | null = null
  // 只有主详情已显示时，提醒和会话关联才能使用这个 ID。
  let detailReady = false
  let selectionVersion = 0
  let detailRead: AbortController | null = null
  let knowledgeToken = 0
  let refreshSeq = 0
  let refreshing = false
  let snapshotVersion = 0
  let opening: Promise<void> | null = null

  const knowledgePath = (taskId: string): string => '/api/workbench/knowledge?source_task_id=' + encodeURIComponent(taskId)

  const loadBundle = async (taskId: string, version: number, refreshAt?: number): Promise<void> => {
    detailRead?.abort()
    const reader = new AbortController()
    detailRead = reader
    const signal = reader.signal
    const knowledgeReq = ++knowledgeToken
    const active = (): boolean => selectedId === taskId
      && selectionVersion === version
      && !signal.aborted
      && (refreshAt === undefined || refreshAt === refreshSeq)
    try {
      // 切换或清空时立即释放等候者，即使底层请求还没有响应取消。
      const cancelled = new Promise<null>((resolve) => signal.addEventListener('abort', () => resolve(null), { once: true }))
      const responses = Promise.all([
        request<TaskDetail>('/api/workbench/tasks/' + taskId, { signal }),
        request<{ events: Array<Record<string, unknown>> }>('/api/workbench/tasks/' + taskId + '/events', { signal })
          .catch(() => ({ events: [] as Array<Record<string, unknown>> })),
        request<{ reviews: Array<Record<string, unknown>> }>('/api/workbench/tasks/' + taskId + '/reviews', { signal })
          .catch(() => ({ reviews: [] as Array<Record<string, unknown>> })),
        request<{ entries: KnowledgeEntry[] }>(knowledgePath(taskId), { signal })
          .catch(() => ({ entries: [] as KnowledgeEntry[] })),
      ])
      const result = await Promise.race([responses, cancelled])
      if (!active() || result === null) return
      const [detail, ev, rv, knowledge] = result
      detailReady = true
      callbacks.onDetail({ ...detail, events: ev.events, reviews: rv.reviews })
      if (knowledgeToken === knowledgeReq) callbacks.onKnowledge(knowledge.entries)
    } catch (error) {
      if (!active()) return
      if (messageOf(error) === 'task not found') clearTaskSelection()
      else if (!detailReady) selectedId = null
      callbacks.onError(messageOf(error))
    } finally {
      if (detailRead === reader) detailRead = null
    }
  }

  const loadDetail = (taskId: string): void => {
    if (detailReady && selectedId !== taskId) clearTaskSelection()
    const version = ++selectionVersion
    selectedId = taskId
    opening = loadBundle(taskId, version).finally(() => {
      if (selectionVersion === version) opening = null
    })
  }

  const loadKnowledge = async (taskId: string): Promise<void> => {
    if (!detailReady || selectedId !== taskId) return
    const version = selectionVersion
    const token = ++knowledgeToken
    const active = (): boolean => selectedId === taskId && selectionVersion === version && knowledgeToken === token
    try {
      const res = await request<{ entries: KnowledgeEntry[] }>(knowledgePath(taskId))
      if (active()) callbacks.onKnowledge(res.entries)
    } catch {
      if (active()) callbacks.onKnowledge([])
    }
  }

  const clearTaskSelection = (): void => {
    opening = null
    detailReady = false
    selectionVersion += 1
    selectedId = null
    detailRead?.abort()
    detailRead = null
    knowledgeToken += 1
    callbacks.onDetail(null)
    callbacks.onKnowledge([])
  }

  const refresh = async (source?: 'poll'): Promise<void> => {
    // 写后刷新可以取代旧轮询。轮询遇到正在刷新的快照或详情时等下一轮。
    if (source === 'poll' && refreshing) return
    const seq = ++refreshSeq
    refreshing = true
    const selectedAtStart = selectedId
    const versionAtStart = selectionVersion
    const openingAtStart = opening
    try {
      const [boot, list, pending] = await Promise.all([
        request<Bootstrap>('/api/workbench/bootstrap'),
        request<{ tasks: Task[] }>('/api/workbench/tasks'),
        /**
         * 待验收投影：列表刷新共用一次查询（不做 N+1）。旧服务端没有该端点时回退 null，
         * 界面据此不显示任何待验收徽标（而不是把每条都当成没有待验收）。
         */
        request<PendingCompletionsResponse>('/api/workbench/tasks/pending-completions')
          .then((res) => res.pending)
          .catch(() => null),
      ])
      if (seq !== refreshSeq) return
      snapshotVersion = seq
      callbacks.onSnapshot({ bootstrap: boot, tasks: list.tasks, pendingCompletions: pending })
      if (selectedAtStart === null || selectionVersion !== versionAtStart) return
      // 用户在打开详情时，轮询只更新列表。写后刷新按顺序对账，首次成功的详情可保留。
      if (openingAtStart !== null) {
        if (source === 'poll') return
        await openingAtStart
      }
      if (seq !== refreshSeq || selectedId !== selectedAtStart || selectionVersion !== versionAtStart) return
      await loadBundle(selectedAtStart, versionAtStart, seq)
    } catch (error) {
      if (seq === refreshSeq) throw error
    } finally {
      if (seq === refreshSeq) refreshing = false
    }
  }

  return {
    refresh,
    snapshotVersion: () => snapshotVersion,
    loadDetail,
    loadKnowledge,
    clearTaskSelection,
    currentTaskId: () => detailReady ? selectedId : null,
    selectionVersion: () => selectionVersion,
    isCurrentSelection: (taskId, version) => selectedId === taskId && selectionVersion === version,
  }
}

// ---------------------------------------------------------------------------
// 创建 / 归档命令（错误在内部收口，调用方拿到的 promise 不会因业务失败变成未处理异常）
// ---------------------------------------------------------------------------

export type TaskCommandsDeps = {
  request: TaskRequest
  refresh: () => Promise<void>
  selection: {
    snapshot: () => { taskId: string | null; version: number }
    isCurrent: (taskId: string, version: number) => boolean
    clear: () => void
  }
  tasks: {
    snapshotVersion: () => number
    remove: (taskId: string) => void
    restore: (task: Task, index: number) => void
  }
  onError: (message: string) => void
  onNotice: (message: string) => void
}

export type TaskCommands = {
  createTask: (form: FormData, onCreated?: () => void) => Promise<void>
  createSubtask: (form: FormData, parent: SubtaskParent, onParentCleared?: () => void) => Promise<void>
  archiveTask: (task: Task, index: number) => Promise<void>
}

type CreateKind = 'task' | 'subtask'
type Submission = { promise: Promise<void>; seq: number; onSuccess?: () => void }

export function createTaskCommands(deps: TaskCommandsDeps): TaskCommands {
  const inFlight = new Map<string, Submission>()
  const latest = { task: 0, subtask: 0 }

  // 两种表单按各自的提交次序关闭。A → B → A 时，最后一次 A 复用请求，也接管回调。
  const submit = (
    kind: CreateKind,
    build: () => Record<string, unknown> | null,
    onSuccess?: () => void,
  ): Promise<void> => {
    try {
      const payload = build()
      if (payload === null) return Promise.resolve()
      const key = createRequestKey(kind, payload)
      const seq = ++latest[kind]
      const existing = inFlight.get(key)
      if (existing !== undefined) {
        existing.seq = seq
        existing.onSuccess = onSuccess
        return existing.promise
      }

      const post = deps.request('/api/workbench/tasks', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      }, { retry: false })
      // 写请求结束就释放键。随后即使列表刷新很慢，也允许用户再次新建同内容任务。
      const promise = post.then(async () => {
        inFlight.delete(key)
        try {
          if (submission.seq === latest[kind]) submission.onSuccess?.()
          if (kind === 'subtask') deps.onNotice('子任务已创建')
        } finally {
          await deps.refresh()
        }
      }, (error: unknown) => {
        inFlight.delete(key)
        deps.onError(messageOf(error))
      }).catch((error: unknown) => deps.onError(messageOf(error)))
      const submission: Submission = { promise, seq, onSuccess }
      inFlight.set(key, submission)
      return promise
    } catch (error) {
      deps.onError(messageOf(error))
      return Promise.resolve()
    }
  }

  const createTask: TaskCommands['createTask'] = (form, onCreated) =>
    submit('task', () => buildTaskCreatePayload(form), onCreated)
  const createSubtask: TaskCommands['createSubtask'] = (form, parent, onParentCleared) =>
    submit('subtask', () => buildSubtaskCreatePayload(form, parent), onParentCleared)

  const archiving = new Map<string, Promise<void>>()
  const archiveTask: TaskCommands['archiveTask'] = (task, index) => {
    const existing = archiving.get(task.id)
    if (existing !== undefined) return existing
    const snapshot = deps.tasks.snapshotVersion()
    const started = deps.selection.snapshot()
    deps.tasks.remove(task.id)
    // 只合并正在执行的归档写请求。恢复后再次归档不需要等上次列表刷新。
    const post = async (): Promise<void> => {
      await deps.request('/api/workbench/tasks/' + task.id + '/archive', { method: 'POST' })
    }
    const pending = post().finally(() => { archiving.delete(task.id) }).then(() => {
      if (deps.selection.isCurrent(task.id, started.version)) deps.selection.clear()
      deps.onNotice('任务已归档，可在列表页“查看归档”恢复。')
      return deps.refresh()
    }, (error: unknown) => {
      const message = messageOf(error)
      if (message.includes('not found')) {
        if (deps.selection.isCurrent(task.id, started.version)) deps.selection.clear()
        deps.onNotice('该任务已不存在，已从当前视图移除')
        deps.onError(message)
        return deps.refresh()
      }
      // 新快照已经接管整份列表时，不能把旧行插回去。
      if (index >= 0 && snapshot === deps.tasks.snapshotVersion()) deps.tasks.restore(task, index)
      deps.onError(message)
    }).catch((error: unknown) => deps.onError(messageOf(error)))
    archiving.set(task.id, pending)
    return pending
  }

  return { createTask, createSubtask, archiveTask }
}

export async function completeRestoreSuccess(deps: {
  refresh: () => Promise<void>
  onNotice: (message: string) => void
  onTaskRestored: () => void
  onError: (message: string) => void
}): Promise<void> {
  deps.onNotice('任务已恢复')
  deps.onTaskRestored()
  try {
    await deps.refresh()
  } catch (error) {
    deps.onError(messageOf(error))
  }
}
