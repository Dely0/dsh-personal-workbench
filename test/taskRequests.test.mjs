/**
 * 任务请求控制器的纯行为测试：统一详情 bundle、选择/刷新竞态、进度刷新次数、
 * 创建单飞与归档/恢复异常路径，以及 api() 对非幂等创建的免重试。
 *
 * 这里不联网、不渲染 React：假的 request 只记录调用并按用例手动 resolve/reject，
 * 因而可以把「谁先返回、谁后返回」摆到确定的顺序上。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildSubtaskCreatePayload,
  buildTaskCreatePayload,
  completeRestoreSuccess,
  createRequestKey,
  createSingleRun,
  createTaskCommands,
  createTaskDataRequests,
  restoreTaskToList,
} from '../lib/client/taskRequests.js'
import { api } from '../lib/client/api.js'

const flush = () => new Promise((resolve) => setImmediate(resolve))

function deferred() {
  let resolve
  let reject
  const promise = new Promise((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

function fakeRequest() {
  const calls = []
  const request = (path, init, options) => {
    const d = deferred()
    const entry = { path, init, options, promise: d.promise, resolve: d.resolve, reject: d.reject }
    calls.push(entry)
    return d.promise
  }
  return { calls, request }
}

const TASK_FIELDS = {
  parentId: null, description: '', typeCode: 'code_impl', statusCode: 'todo', priorityCode: 'p2',
  aiPolicyCode: 'consult', dueAt: null, effectiveDueAt: null, allDay: false, estimatedMinutes: null,
  source: 'manual', workspacePath: null, effectiveWorkspacePath: null, progressPercent: 0, archived: false,
  extra: {}, recurrenceCode: null, recurrenceRule: {}, recurrenceMasterId: null,
  recurrenceLastGenerated: null, createdAt: '', updatedAt: '', completedAt: null, cancelledAt: null,
}

function task(id, over = {}) {
  return { id, title: id, ...TASK_FIELDS, ...over }
}

function detail(id, title = id, over = {}) {
  return { task: task(id, { title }), children: [], sessions: [], reminders: [], events: [], reviews: [], ...over }
}

function knowledge(id) {
  return { id: 'k-' + id, kindCode: 'note', title: '知识 ' + id, contentMd: '', tags: [], sourceTaskId: id, sourceSessionId: null, sourceReviewId: null, fileLink: null, createdAt: '', updatedAt: '' }
}

function expectedBundlePaths(id) {
  return [
    '/api/workbench/tasks/' + id,
    '/api/workbench/tasks/' + id + '/events',
    '/api/workbench/tasks/' + id + '/reviews',
    '/api/workbench/knowledge?source_task_id=' + encodeURIComponent(id),
  ]
}

function settleBundle(req, start, id, options = {}) {
  const title = options.title ?? id
  if (options.rejectDetail === true) req.calls[start].reject(options.detailError ?? new Error('detail down'))
  else req.calls[start].resolve(options.detail ?? detail(id, title))
  req.calls[start + 1][options.rejectEvents ? 'reject' : 'resolve'](options.rejectEvents ? new Error('events down') : { events: options.events ?? ['event-' + title] })
  req.calls[start + 2][options.rejectReviews ? 'reject' : 'resolve'](options.rejectReviews ? new Error('reviews down') : { reviews: options.reviews ?? ['review-' + title] })
  req.calls[start + 3][options.rejectKnowledge ? 'reject' : 'resolve'](options.rejectKnowledge ? new Error('knowledge down') : { entries: options.knowledge ?? [knowledge(title)] })
}

function settleBase(req, start, snapshot = {}) {
  req.calls[start].resolve(snapshot.bootstrap ?? { dictionaries: [], stats: { overdue: 0, todayDue: 0, doing: 0, total: 0 } })
  req.calls[start + 1].resolve({ tasks: snapshot.tasks ?? [] })
  if (snapshot.rejectPending) req.calls[start + 2].reject(new Error('pending down'))
  else req.calls[start + 2].resolve({ ok: true, pending: snapshot.pending ?? { available: true, items: [] } })
}

function dataHarness() {
  const req = fakeRequest()
  const state = {
    snapshot: undefined,
    selected: undefined,
    knowledge: undefined,
    errors: [],
    detailCalls: 0,
    knowledgeCalls: 0,
  }
  const controller = createTaskDataRequests(req.request, {
    onSnapshot: (snapshot) => { state.snapshot = snapshot },
    onDetail: (value) => { state.detailCalls += 1; state.selected = value },
    onKnowledge: (value) => { state.knowledgeCalls += 1; state.knowledge = value },
    onError: (message) => { state.errors.push(message) },
  })
  return { req, state, controller }
}

// ---------------------------------------------------------------------------
// 统一详情读取与选择竞态
// ---------------------------------------------------------------------------

test('详情读取是一个 bundle：详情/事件/复盘/知识各一次，事件与复盘并入详情', async () => {
  const { req, state, controller } = dataHarness()
  controller.loadDetail('A')
  assert.deepEqual(req.calls.map((call) => call.path), expectedBundlePaths('A'), '选中任务只发一套详情请求')

  settleBundle(req, 0, 'A', { events: ['e1', 'e2'], reviews: ['r1'], knowledge: [knowledge('A')] })
  await flush()

  assert.equal(state.selected.task.id, 'A')
  assert.deepEqual(state.selected.events, ['e1', 'e2'], '事件响应覆盖详情里的占位值')
  assert.deepEqual(state.selected.reviews, ['r1'], '复盘响应覆盖详情里的占位值')
  assert.deepEqual(state.knowledge, [knowledge('A')])
  assert.equal(state.detailCalls, 1)
  assert.equal(state.knowledgeCalls, 1)
  assert.deepEqual(state.errors, [])
})

test('可选事件/复盘/知识失败按原回退为空数组；详情失败只报当前错误且不写状态', async () => {
  const { req, state, controller } = dataHarness()
  controller.loadDetail('A')
  settleBundle(req, 0, 'A', { rejectEvents: true, rejectReviews: true, rejectKnowledge: true })
  await flush()
  assert.equal(state.selected.task.id, 'A')
  assert.deepEqual(state.selected.events, [])
  assert.deepEqual(state.selected.reviews, [])
  assert.deepEqual(state.knowledge, [])
  assert.deepEqual(state.errors, [])

  const second = dataHarness()
  second.controller.loadDetail('BAD')
  settleBundle(second.req, 0, 'BAD', { rejectDetail: true, detailError: new Error('detail down') })
  await flush()
  assert.deepEqual(second.state.errors, ['detail down'])
  assert.equal(second.state.selected, undefined, '主详情失败不写入半截详情')
  assert.equal(second.state.knowledge, undefined, '主详情失败不单独写入知识')
})

test('切换详情时不把旧面板的提醒或关联会话写给尚未加载成功的任务', async () => {
  const { req, state, controller } = dataHarness()
  controller.loadDetail('A')
  settleBundle(req, 0, 'A')
  await flush()
  assert.equal(controller.currentTaskId(), 'A')
  controller.loadDetail('B')
  assert.notEqual(controller.currentTaskId(), 'B')
  settleBundle(req, 4, 'B', { rejectDetail: true })
  await flush()
  assert.equal(controller.currentTaskId(), state.selected?.task.id ?? null)
  assert.notEqual(controller.currentTaskId(), 'B')
  const pending = controller.refresh()
  settleBase(req, 8)
  await flush()
  assert.ok(!req.calls.slice(11).some((r) => r.path.includes('/tasks/B')))
  if (req.calls.length > 11) settleBundle(req, 11, 'A')
  await pending
})

test('已选任务刷新时服务端确认不存在，清除详情、知识与选择，后续不再请求它', async () => {
  const { req, state, controller } = dataHarness()
  controller.loadDetail('A')
  settleBundle(req, 0, 'A')
  await flush()
  const pending = controller.refresh()
  settleBase(req, 4)
  await flush()
  settleBundle(req, 7, 'A', { rejectDetail: true, detailError: new Error('task not found') })
  await pending
  assert.equal(controller.currentTaskId(), null)
  assert.equal(state.selected, null)
  assert.deepEqual(state.knowledge, [])
  assert.deepEqual(state.errors, ['task not found'])
  const next = controller.refresh()
  settleBase(req, 11)
  await flush()
  assert.equal(req.calls.length, 14)
  await next
})

test('A→B→A：旧 A 与中间 B 的慢返回都不能覆盖最后一次选择及其知识', async () => {
  const { req, state, controller } = dataHarness()
  controller.loadDetail('A')
  controller.loadDetail('B')
  controller.loadDetail('A')
  assert.equal(req.calls.length, 12, '三次选择各自是一套 bundle')

  settleBundle(req, 8, 'A', { title: 'A-latest', knowledge: [knowledge('A-latest')] })
  await flush()
  assert.equal(state.selected.task.title, 'A-latest')
  assert.deepEqual(state.knowledge, [knowledge('A-latest')])

  settleBundle(req, 0, 'A', { title: 'A-old', knowledge: [knowledge('A-old')] })
  settleBundle(req, 4, 'B', { title: 'B-middle', knowledge: [knowledge('B-middle')] })
  await flush()
  assert.equal(state.selected.task.title, 'A-latest', '最后的 A 不能被旧 A 或 B 覆盖')
  assert.deepEqual(state.knowledge, [knowledge('A-latest')], '知识跟随同一选择代数，不能串入旧任务')
})

test('同任务重选与清空都递增代数：更早的响应与错误被丢弃', async () => {
  const { req, state, controller } = dataHarness()
  controller.loadDetail('A')
  controller.loadDetail('A')
  settleBundle(req, 4, 'A', { title: 'A-second', knowledge: [knowledge('A-second')] })
  await flush()
  assert.equal(state.selected.task.title, 'A-second')

  settleBundle(req, 0, 'A', { title: 'A-first', knowledge: [knowledge('A-first')] })
  await flush()
  assert.equal(state.selected.task.title, 'A-second', '同任务重选后旧请求返回不覆盖')
  assert.deepEqual(state.knowledge, [knowledge('A-second')])

  controller.loadDetail('B')
  const versionB = controller.selectionVersion()
  assert.equal(controller.isCurrentSelection('B', versionB), true)
  controller.clearTaskSelection()
  assert.equal(state.selected, null)
  assert.deepEqual(state.knowledge, [])
  assert.equal(controller.currentTaskId(), null)
  assert.equal(controller.isCurrentSelection('B', versionB), false, '关闭后旧归档令牌失效')

  const before = { detailCalls: state.detailCalls, knowledgeCalls: state.knowledgeCalls }
  settleBundle(req, 8, 'B', { title: 'B-late', knowledge: [knowledge('B-late')] })
  await flush()
  assert.equal(state.selected, null, '清空后返回的详情不能复活选中')
  assert.deepEqual(state.knowledge, [], '清空后返回的知识不能复活')
  assert.equal(state.detailCalls, before.detailCalls)
  assert.equal(state.knowledgeCalls, before.knowledgeCalls)
})

test('过期错误不覆盖后续选择：旧详情的失败不报告，当前失败才报告', async () => {
  const { req, state, controller } = dataHarness()
  controller.loadDetail('A')
  controller.loadDetail('B')
  settleBundle(req, 0, 'A', { rejectDetail: true, detailError: new Error('A old failed') })
  await flush()
  assert.deepEqual(state.errors, [], '旧任务失败不能在 B 选择后弹出')

  settleBundle(req, 4, 'B', { rejectDetail: true, detailError: new Error('B current failed') })
  await flush()
  assert.deepEqual(state.errors, ['B current failed'], '当前任务失败只报告当前错误')
  assert.equal(state.selected, undefined)
})

test('同一选择的独立知识刷新优先于旧详情包，切换任务后不接收过期知识', async () => {
  const { req, state, controller } = dataHarness()
  controller.loadDetail('A')
  await controller.loadKnowledge('A')
  assert.equal(req.calls.length, 4, '尚未打开的任务不额外请求或写入知识')
  settleBundle(req, 0, 'A')
  await flush()
  controller.loadDetail('A')
  const fresh = controller.loadKnowledge('A')
  req.calls[8].resolve({ entries: [knowledge('new')] })
  await fresh
  settleBundle(req, 4, 'A', { title: 'A-detail', knowledge: [knowledge('old-bundle')] })
  await flush()
  assert.equal(state.selected.task.title, 'A-detail')
  assert.deepEqual(state.knowledge, [knowledge('new')])
  const stale = controller.loadKnowledge('A')
  controller.loadDetail('B')
  settleBundle(req, 10, 'B')
  await flush()
  req.calls[9].resolve({ entries: [knowledge('A-stale')] })
  await stale
  assert.deepEqual(state.knowledge, [knowledge('B')])
})

// ---------------------------------------------------------------------------
// refresh：一次 bundle、顺序与旧快照隔离
// ---------------------------------------------------------------------------

test('refresh 的基础读取保持三次一次性查询，pending 失败回退 null', async () => {
  const { req, state, controller } = dataHarness()
  const pending = controller.refresh()
  assert.deepEqual(req.calls.map((call) => call.path), [
    '/api/workbench/bootstrap',
    '/api/workbench/tasks',
    '/api/workbench/tasks/pending-completions',
  ])
  const list = [task('A')]
  settleBase(req, 0, { tasks: list, rejectPending: true })
  await pending
  assert.deepEqual(state.snapshot.tasks, list)
  assert.equal(state.snapshot.pendingCompletions, null)
  assert.equal(req.calls.length, 3, '没有选中任务时不补发详情')
  assert.deepEqual(state.errors, [])

  const failing = dataHarness()
  const rejected = failing.controller.refresh()
  failing.req.calls[0].reject(new Error('bootstrap down'))
  await assert.rejects(rejected, /bootstrap down/)
})

test('refresh 对选中任务只补一套详情与知识（共 7 个请求），不再有第二次详情加载', async () => {
  const { req, state, controller } = dataHarness()
  controller.loadDetail('A')
  settleBundle(req, 0, 'A', { title: 'A-initial' })
  await flush()
  const detailBefore = state.detailCalls
  const knowledgeBefore = state.knowledgeCalls

  const refreshing = controller.refresh()
  assert.equal(req.calls.length, 7, 'refresh 先发 bootstrap/tasks/pending 三个基础请求')
  assert.deepEqual(req.calls.slice(4).map((call) => call.path), [
    '/api/workbench/bootstrap',
    '/api/workbench/tasks',
    '/api/workbench/tasks/pending-completions',
  ])
  settleBase(req, 4, { tasks: [task('A', { progressPercent: 60 })] })
  await flush()
  assert.equal(req.calls.length, 11, '基础成功后只补一套详情/事件/复盘/知识')
  assert.deepEqual(req.calls.slice(7).map((call) => call.path), expectedBundlePaths('A'))
  settleBundle(req, 7, 'A', { title: 'A-refreshed', knowledge: [knowledge('A-refreshed')] })
  await refreshing

  assert.equal(state.selected.task.title, 'A-refreshed')
  assert.deepEqual(state.knowledge, [knowledge('A-refreshed')])
  assert.equal(state.detailCalls, detailBefore + 1, '一次 refresh 只应用一次详情')
  assert.equal(state.knowledgeCalls, knowledgeBefore + 1, '一次 refresh 只应用一次知识')
  assert.equal(req.calls.length, 11)
})

test('首开详情还在等待时，定时刷新只更新基础快照，不能抢走首个成功响应', async () => {
  const { req, state, controller } = dataHarness()
  controller.loadDetail('B')
  const poll = controller.refresh('poll')
  settleBase(req, 4, { tasks: [task('B')] })
  await flush()
  if (req.calls.length > 7) settleBundle(req, 7, 'B', { rejectDetail: true })
  await poll
  settleBundle(req, 0, 'B', { title: 'first' })
  await flush()
  assert.equal(controller.currentTaskId(), 'B')
  assert.equal(state.selected.task.title, 'first')
  assert.equal(state.snapshot.tasks[0].id, 'B')
  assert.deepEqual(state.errors, [])
  assert.equal(req.calls.length, 7)
})

test('写后刷新与首开重叠时先完成首开，再对账，临时失败也保留首个成功结果', async () => {
  const { req, state, controller } = dataHarness()
  controller.loadDetail('B')
  const afterWrite = controller.refresh()
  settleBase(req, 4, { tasks: [task('B')] })
  await flush()
  assert.equal(req.calls.length, 7, '首开期间不并发抢读详情')
  settleBundle(req, 0, 'B', { title: 'first' })
  await flush()
  assert.equal(controller.currentTaskId(), 'B')
  assert.deepEqual(req.calls.slice(7).map((call) => call.path), expectedBundlePaths('B'))
  settleBundle(req, 7, 'B', { rejectDetail: true })
  await afterWrite
  assert.equal(state.selected.task.title, 'first')
  assert.deepEqual(state.errors, ['detail down'])
})

test('首开等候中的写后刷新不能在切换选择后补拉原任务', async () => {
  const { req, state, controller } = dataHarness()
  controller.loadDetail('B')
  const afterWrite = controller.refresh()
  settleBase(req, 4)
  await flush()
  controller.loadDetail('C')
  assert.equal(req.calls.length, 11)
  settleBundle(req, 7, 'C')
  settleBundle(req, 0, 'B')
  await afterWrite
  await flush()
  assert.equal(state.selected.task.id, 'C')
  assert.equal(req.calls.length, 11)
})

test('离开首开任务后，无需等旧请求返回就能结束写后刷新，并继续轮询新任务', async () => {
  const { req, state, controller } = dataHarness()
  controller.loadDetail('B')
  let finished = false
  const saved = controller.refresh().then(() => { finished = true })
  settleBase(req, 4)
  await flush()
  controller.loadDetail('C')
  settleBundle(req, 7, 'C')
  await flush()
  assert.equal(finished, true, '旧任务仍在等网络，新选择不应被它阻塞')
  assert.ok(req.calls.slice(0, 4).every((c) => c.init.signal.aborted), '旧选择的四项读取均应收到取消信号')
  assert.ok(req.calls.slice(7, 11).every((c) => !c.init.signal.aborted), '新任务的读取应独立')
  await saved
  const poll = controller.refresh('poll')
  assert.equal(req.calls.length, 14)
  settleBase(req, 11)
  await flush()
  assert.deepEqual(req.calls.slice(14).map(({ path }) => path), expectedBundlePaths('C'))
  settleBundle(req, 14, 'C', { title: 'C-new' })
  await poll
  settleBundle(req, 0, 'B', { rejectDetail: true })
  await flush()
  assert.equal(state.selected.task.title, 'C-new')
  assert.deepEqual(state.errors, [])
})

test('清空选择会结束正在等待旧详情的刷新，首次加载和后续补读均适用', async () => {
  for (const firstOpen of [true, false]) {
    const { req, state, controller } = dataHarness()
    controller.loadDetail('A')
    if (!firstOpen) {
      settleBundle(req, 0, 'A')
      await flush()
    }
    let finished = false
    const saved = controller.refresh().then(() => { finished = true })
    settleBase(req, 4)
    await flush()
    const next = firstOpen ? 7 : 11
    assert.equal(req.calls.length, next)
    controller.clearTaskSelection()
    await flush()
    assert.equal(finished, true, '清空不必等旧网络响应')
    await saved
    const poll = controller.refresh('poll')
    assert.equal(req.calls.length, next + 3)
    settleBase(req, next)
    await poll
    settleBundle(req, firstOpen ? 0 : 7, 'A')
    await flush()
    assert.equal(state.selected, null)
    assert.deepEqual(state.knowledge, [])
  }
})

test('写后快照与详情未完成时轮询让行，后续轮询可正常开始', async () => {
  const { req, state, controller } = dataHarness()
  controller.loadDetail('A')
  settleBundle(req, 0, 'A')
  await flush()
  const saved = controller.refresh()
  const poll = controller.refresh('poll')
  if (req.calls.length > 7) req.calls[7].reject(new Error('poll failed'))
  await poll.catch(() => undefined)
  settleBase(req, 4, { tasks: [task('A', { progressPercent: 75 })] })
  await flush()
  assert.equal(state.snapshot?.tasks[0].progressPercent, 75)
  await controller.refresh('poll')
  assert.equal(req.calls.length, 11)
  settleBundle(req, 7, 'A', { title: 'after-save' })
  await saved
  assert.equal(state.selected.task.title, 'after-save')
  const later = controller.refresh('poll')
  assert.equal(req.calls.length, 14)
  settleBase(req, 11)
  await flush()
  settleBundle(req, 14, 'A', { title: 'later' })
  await later
  assert.equal(state.selected.task.title, 'later')
})

test('一次写后刷新失败不会卡住下一次轮询', async () => {
  const { controller, req, state } = dataHarness()
  const saved = controller.refresh()
  req.calls[0].reject(new Error('refresh failed'))
  await assert.rejects(saved, /refresh failed/)
  const later = controller.refresh('poll')
  assert.equal(req.calls.length, 6)
  settleBase(req, 3, { tasks: [task('later')] })
  await later
  assert.equal(state.snapshot.tasks[0].id, 'later')
})

test('重叠 refresh：较新的基础快照与详情生效，旧基础返回不触发、不覆盖', async () => {
  const { req, state, controller } = dataHarness()
  controller.loadDetail('A')
  settleBundle(req, 0, 'A', { title: 'A-initial' })
  await flush()
  const r1 = controller.refresh()
  const r2 = controller.refresh()
  assert.equal(req.calls.length, 10)

  settleBase(req, 7, { tasks: [task('new')] })
  await flush()
  assert.equal(req.calls.length, 14)
  assert.deepEqual(req.calls.slice(10).map((call) => call.path), expectedBundlePaths('A'))
  settleBundle(req, 10, 'A', { title: 'new-detail' })
  await r2
  assert.deepEqual(state.snapshot.tasks.map((t) => t.id), ['new'])

  settleBase(req, 4, { tasks: [task('old')] })
  await r1
  assert.deepEqual(state.snapshot.tasks.map((t) => t.id), ['new'], '旧 refresh 的基础快照不能覆盖新快照')
  assert.equal(req.calls.length, 14, '旧 refresh 不应再进入详情请求')
  assert.equal(state.selected.task.title, 'new-detail')
})

test('旧 refresh 的详情慢返回不能覆盖写后刷新，也不能清掉新的选中选择', async () => {
  const { req, state, controller } = dataHarness()
  controller.loadDetail('A')
  settleBundle(req, 0, 'A', { title: 'A-before' })
  await flush()

  const oldPoll = controller.refresh()
  settleBase(req, 4, { tasks: [task('poll-old')] })
  await flush()
  assert.equal(req.calls.length, 11, '旧 refresh 发起了自己的详情 bundle')
  assert.deepEqual(req.calls.slice(7).map((call) => call.path), expectedBundlePaths('A'))

  const explicit = controller.refresh()
  settleBase(req, 11, { tasks: [task('after-write')] })
  await flush()
  assert.equal(req.calls.length, 18)
  settleBundle(req, 14, 'A', { title: 'A-after-write', knowledge: [knowledge('A-after-write')] })
  await explicit
  assert.equal(state.selected.task.title, 'A-after-write')
  assert.equal(state.snapshot.tasks[0].id, 'after-write')

  settleBundle(req, 7, 'A', { title: 'A-poll-old', knowledge: [knowledge('A-poll-old')] })
  await oldPoll
  assert.equal(state.selected.task.title, 'A-after-write', '旧轮询快照不能覆盖显式写后刷新拿到的详情')
  assert.deepEqual(state.knowledge, [knowledge('A-after-write')], '旧轮询快照知识不能覆盖写后刷新知识')

  // 切到 B 后，另一条在途旧 refresh 即使失败/返回也不能改 B
  controller.loadDetail('B')
  settleBundle(req, 18, 'B', { title: 'B-current', knowledge: [knowledge('B-current')] })
  await flush()
  const staleRefresh = controller.refresh()
  settleBase(req, 22, { tasks: [task('stale')] })
  await flush()
  assert.equal(req.calls.length, 29)
  controller.loadDetail('B')
  settleBundle(req, 29, 'B', { title: 'B-reselected', knowledge: [knowledge('B-reselected')] })
  await flush()
  settleBundle(req, 25, 'B', { title: 'B-stale-refresh', knowledge: [knowledge('B-stale')] })
  await staleRefresh
  assert.equal(state.selected.task.title, 'B-reselected')
  assert.deepEqual(state.knowledge, [knowledge('B-reselected')])
  assert.equal(req.calls.length, 33)
})

test('refresh 基础阶段选择变化：旧刷新只更新列表，不写旧详情/知识，也不关闭后续错误', async () => {
  const { req, state, controller } = dataHarness()
  controller.loadDetail('A')
  settleBundle(req, 0, 'A', { title: 'A-first' })
  await flush()

  const refreshing = controller.refresh()
  assert.equal(req.calls.length, 7)
  controller.loadDetail('B')
  settleBundle(req, 7, 'B', { title: 'B-new', knowledge: [knowledge('B-new')] })
  await flush()
  assert.equal(state.selected.task.title, 'B-new')

  settleBase(req, 4, { tasks: [task('listed')] })
  await refreshing
  assert.deepEqual(state.snapshot.tasks.map((t) => t.id), ['listed'], '基础快照仍可更新列表')
  assert.equal(req.calls.length, 11, '选择已变化时旧 refresh 不再补发 A 的详情')
  assert.equal(state.selected.task.title, 'B-new')
  assert.deepEqual(state.knowledge, [knowledge('B-new')])
})

test('refresh 详情失败只对当前选择报告错误，保留原详情且旧失败静默', async () => {
  const { req, state, controller } = dataHarness()
  controller.loadDetail('A')
  settleBundle(req, 0, 'A', { title: 'A-good', knowledge: [knowledge('A-good')] })
  await flush()

  const refreshing = controller.refresh()
  settleBase(req, 4, { tasks: [task('A')] })
  await flush()
  settleBundle(req, 7, 'A', { rejectDetail: true, detailError: new Error('detail refresh failed') })
  await refreshing
  assert.deepEqual(state.errors, ['detail refresh failed'])
  assert.equal(state.selected.task.title, 'A-good', '详情刷新失败不清空已有选择')
  assert.deepEqual(state.knowledge, [knowledge('A-good')], '详情刷新失败不清空已有知识')

  const stale = controller.refresh()
  settleBase(req, 11, { tasks: [] })
  await flush()
  controller.loadDetail('B')
  settleBundle(req, 18, 'B', { title: 'B-fresh', knowledge: [knowledge('B-fresh')] })
  await flush()
  settleBundle(req, 14, 'A', { rejectDetail: true, detailError: new Error('stale refresh detail error') })
  await stale
  assert.deepEqual(state.errors, ['detail refresh failed'], '切到 B 后旧刷新详情失败不再报告')
  assert.equal(state.selected.task.title, 'B-fresh')
  assert.deepEqual(state.knowledge, [knowledge('B-fresh')])
})

test('旧 refresh 基础失败静默（其调用方可正常结束），最新基础失败仍拒绝给调用方', async () => {
  const { req, controller } = dataHarness()
  const old = controller.refresh()
  const latest = controller.refresh()
  req.calls[0].reject(new Error('old bootstrap failed'))
  await old
  settleBase(req, 3, { tasks: [] })
  await latest
  assert.equal(req.calls.length, 6)
})

// ---------------------------------------------------------------------------
// 创建 payload 规范化与单飞
// ---------------------------------------------------------------------------

function makeTaskForm(over = {}) {
  const form = new FormData()
  const values = {
    title: '  写测试  ', description: '描述', type: 'code_impl', priority: 'p1', status: 'doing',
    due: '', recurrence: 'none', estimatedMinutes: '', allDay: null, workspacePath: '  ',
    ...over,
  }
  for (const [key, value] of Object.entries(values)) {
    if (value === null || value === undefined) continue
    form.set(key, value)
  }
  if (values.allDay === true) form.set('allDay', 'on')
  return form
}

function makeSubtaskForm(over = {}) {
  const form = new FormData()
  const values = { title: ' 子任务 ', due: '', ...over }
  for (const [key, value] of Object.entries(values)) {
    if (value === null || value === undefined) continue
    form.set(key, value)
  }
  return form
}

test('任务/子任务 payload 先规范化：空标题无效，耗时夹取、空白裁剪、相同语义得到同键', () => {
  assert.equal(buildTaskCreatePayload(makeTaskForm({ title: '   ' })), null)
  const formA = makeTaskForm({ estimatedMinutes: '12.6', due: '2026-12-31T09:30', recurrence: 'daily' })
  const formB = makeTaskForm({ estimatedMinutes: ' 12.6 ', due: '2026-12-31T09:30', recurrence: 'daily' })
  // 表单字段插入顺序不同但语义相同 → 规范化后的键相同
  const reversed = new FormData()
  for (const [key, value] of [...formA.entries()].reverse()) reversed.set(key, value)
  const payloadA = buildTaskCreatePayload(formA)
  const payloadB = buildTaskCreatePayload(formB)
  const payloadReversed = buildTaskCreatePayload(reversed)
  assert.deepEqual(payloadA, payloadB)
  assert.deepEqual(payloadA, payloadReversed)
  assert.equal(createRequestKey('task', payloadA), createRequestKey('task', payloadReversed))
  assert.equal(payloadA.title, '写测试')
  assert.equal(payloadA.workspacePath, null)
  assert.equal(payloadA.estimatedMinutes, 13)
  assert.equal(payloadA.dueAt, new Date('2026-12-31T09:30').toISOString())
  assert.deepEqual(payloadA.recurrenceRule, { interval: 1, startDate: '2026-12-31', weekdays: [4], monthDay: 31 })
  assert.equal(buildTaskCreatePayload(makeTaskForm({ estimatedMinutes: '0' })).estimatedMinutes, null)
  assert.equal(buildTaskCreatePayload(makeTaskForm({ estimatedMinutes: '99999' })).estimatedMinutes, 1440)
  assert.equal(buildTaskCreatePayload(makeTaskForm({ allDay: true })).allDay, true)

  assert.equal(buildSubtaskCreatePayload(makeSubtaskForm({ title: ' ' }), task('P')), null)
  const parentA = task('PA', { typeCode: 'feature_opt', priorityCode: 'p0' })
  const parentB = task('PB', { typeCode: 'feature_opt', priorityCode: 'p0' })
  const subtaskA = buildSubtaskCreatePayload(makeSubtaskForm(), parentA)
  const subtaskB = buildSubtaskCreatePayload(makeSubtaskForm(), parentB)
  assert.equal(subtaskA.parentId, 'PA')
  assert.equal(subtaskA.typeCode, 'feature_opt')
  assert.equal(subtaskA.priorityCode, 'p0')
  assert.equal(subtaskA.statusCode, 'todo')
  assert.notEqual(createRequestKey('subtask', subtaskA), createRequestKey('subtask', subtaskB), '不同父任务不能同键')
  assert.notEqual(createRequestKey('task', { title: 'x', parentId: 'PA' }), createRequestKey('subtask', subtaskA))
})

function commandsHarness({ refresh } = {}) {
  const req = fakeRequest()
  const events = {
    errors: [], notices: [], removed: [], restored: [], created: [], parentCleared: [],
    refreshCount: 0, selectionCleared: 0,
  }
  let tasks = [task('A'), task('B')]
  let snapshotVersion = 0
  let selection = { taskId: 'A', version: 1 }
  const refreshImpl = refresh ?? (() => Promise.resolve())
  const commands = createTaskCommands({
    request: req.request,
    refresh: () => { events.refreshCount += 1; return refreshImpl() },
    selection: {
      snapshot: () => selection,
      isCurrent: (taskId, version) => selection.taskId === taskId && selection.version === version,
      clear: () => { events.selectionCleared += 1; selection = { taskId: null, version: selection.version + 1 } },
    },
    tasks: {
      snapshotVersion: () => snapshotVersion,
      remove: (id) => { events.removed.push(id); tasks = tasks.filter((t) => t.id !== id) },
      restore: (value, index) => { events.restored.push({ task: value, index }); tasks = restoreTaskToList(tasks, value, index) },
    },
    onError: (message) => { events.errors.push(message) },
    onNotice: (message) => { events.notices.push(message) },
  })
  return {
    req, events, commands,
    getTasks: () => tasks,
    applySnapshot: (list) => { tasks = list; snapshotVersion += 1 },
    setSelection: (next) => { selection = next },
    getSelection: () => selection,
  }
}

test('同一个表单连续提交 A、B、A，复用第一个请求且只关闭最后提交的表单', async () => {
  const { req, commands } = commandsHarness()
  const closed = []
  const a = makeTaskForm({ title: 'A' })
  const first = commands.createTask(a, () => closed.push('first'))
  const second = commands.createTask(makeTaskForm({ title: 'B' }), () => closed.push('second'))
  const last = commands.createTask(a, () => closed.push('last'))
  assert.strictEqual(first, last)
  assert.equal(req.calls.length, 2)
  req.calls[1].resolve({ ok: true })
  await second
  req.calls[0].resolve({ ok: true })
  await first
  assert.deepEqual(closed, ['last'])
})

test('创建已成功后，即使刷新仍在等待，也不能吞掉重开的同内容表单', async () => {
  const waiting = deferred()
  const { req, commands } = commandsHarness({ refresh: () => waiting.promise })
  const submitted = makeTaskForm()
  const first = commands.createTask(submitted)
  req.calls[0].resolve({ ok: true })
  await flush()
  const second = commands.createTask(submitted)
  assert.equal(req.calls.length, 2)
  req.calls[1].resolve({ ok: true })
  waiting.resolve()
  await Promise.all([first, second])
})

test('归档失败时若任务原本不在当前列表，回滚不能把它插入当前列表', async () => {
  const { req, commands, getTasks } = commandsHarness()
  const pending = commands.archiveTask(task('not-listed'), -1)
  req.calls[0].reject(new Error('failed'))
  await pending
  assert.deepEqual(getTasks().map((t) => t.id), ['A', 'B'])
})

test('相同任务提交同步单飞：一个 POST、最新 join 回调引用、成功解锁', async () => {
  const { req, events, commands } = commandsHarness()
  const form = makeTaskForm()
  const callback1 = () => { events.created.push(callback1) }
  const callback2 = () => { events.created.push(callback2) }
  const callback3 = () => { events.created.push(callback3) }

  const p1 = commands.createTask(form, callback1)
  const p2 = commands.createTask(form, callback2)
  assert.strictEqual(p1, p2, '同步返回同一个 in-flight promise')
  assert.equal(req.calls.length, 1, '重复提交只发一个创建 POST')
  assert.equal(req.calls[0].path, '/api/workbench/tasks')
  assert.equal(req.calls[0].init.method, 'POST')
  assert.deepEqual(req.calls[0].options, { retry: false }, '任务创建的非幂等 POST 明确关闭自动重试')
  assert.equal(JSON.parse(req.calls[0].init.body).title, '写测试')
  assert.equal(events.created.length, 0)
  assert.equal(events.refreshCount, 0)

  req.calls[0].resolve({ ok: true })
  await Promise.all([p1, p2])
  await flush()
  assert.deepEqual(events.created, [callback2], '重复 join 后只回调最后一次提交传入的回调引用一次')
  assert.equal(events.refreshCount, 1)

  const p3 = commands.createTask(form, callback3)
  assert.equal(req.calls.length, 2, '成功后同一表单再次提交是新的一次操作')
  req.calls[1].resolve({ ok: true })
  await p3
  await flush()
  assert.deepEqual(events.created, [callback2, callback3])
})

test('任务创建失败报告 onError 并解锁；较新提交在途时旧成功不回调 onTaskCreated', async () => {
  const { req, events, commands } = commandsHarness()
  const form = makeTaskForm()
  const callback1 = () => { events.created.push(callback1) }
  const callback2 = () => { events.created.push(callback2) }

  const p1 = commands.createTask(form, callback1)
  const failure = commands.createTask(form, callback1)
  req.calls[0].reject(new Error('创建失败'))
  await Promise.all([p1, failure])
  await flush()
  assert.deepEqual(events.errors, ['创建失败'])
  assert.equal(events.created.length, 0)
  assert.equal(events.refreshCount, 0)

  const p2 = commands.createTask(form, callback1)
  assert.equal(req.calls.length, 2, '失败后解锁，下一次提交重新发 POST')
  const newer = commands.createTask(makeTaskForm({ title: '新一点的' }), callback2)
  assert.equal(req.calls.length, 3, '不同输入保留各自请求')
  req.calls[1].resolve({ ok: true })
  await p2
  await flush()
  assert.equal(events.created.length, 0, '较旧提交成功不能关闭较新提交的表单')
  assert.equal(events.refreshCount, 1, '已创建成功的较旧任务仍要刷新列表')

  req.calls[2].reject(new Error('较新的失败'))
  await newer
  await flush()
  assert.equal(events.created.length, 0)
  assert.deepEqual(events.errors, ['创建失败', '较新的失败'])

  const final = commands.createTask(makeTaskForm({ title: '最后一次' }), callback2)
  req.calls[3].resolve({ ok: true })
  await final
  await flush()
  assert.deepEqual(events.created, [callback2])
})

test('任务创建成功但 refresh 失败：调用 onError、不再抛出未处理异常，并解锁', async () => {
  let rejectRefresh = true
  const { req, events, commands } = commandsHarness({
    refresh: () => { return rejectRefresh ? Promise.reject(new Error('列表刷新失败')) : Promise.resolve() },
  })
  const callback = () => { events.created.push(callback) }
  const form = makeTaskForm()
  const result = commands.createTask(form, callback)
  req.calls[0].resolve({ ok: true })
  await result
  await flush()
  assert.deepEqual(events.created, [callback])
  assert.deepEqual(events.errors, ['列表刷新失败'])
  assert.equal(events.refreshCount, 1)

  rejectRefresh = false
  const next = commands.createTask(form, callback)
  assert.equal(req.calls.length, 2, 'refresh 失败后同样解锁')
  req.calls[1].resolve({ ok: true })
  await next
  await flush()
  assert.deepEqual(events.errors, ['列表刷新失败'])
})

test('子任务相同父/相同 payload 单飞，最新回调引用只调用一次，失败解锁并报告', async () => {
  const { req, events, commands } = commandsHarness()
  const parent = task('P')
  const form = makeSubtaskForm()
  const callback1 = () => { events.parentCleared.push(callback1) }
  const callback2 = () => { events.parentCleared.push(callback2) }
  const callback3 = () => { events.parentCleared.push(callback3) }

  const p1 = commands.createSubtask(form, parent, callback1)
  const p2 = commands.createSubtask(form, parent, callback2)
  assert.strictEqual(p1, p2)
  assert.equal(req.calls.length, 1)
  assert.equal(req.calls[0].path, '/api/workbench/tasks')
  assert.deepEqual(req.calls[0].options, { retry: false })
  assert.equal(JSON.parse(req.calls[0].init.body).parentId, 'P')

  req.calls[0].reject(new Error('子任务失败'))
  await Promise.all([p1, p2])
  await flush()
  assert.deepEqual(events.errors, ['子任务失败'])
  assert.equal(events.parentCleared.length, 0)
  assert.equal(events.notices.length, 0)

  const p3 = commands.createSubtask(form, parent, callback3)
  assert.equal(req.calls.length, 2, '失败后解锁')
  req.calls[1].resolve({ ok: true })
  await p3
  await flush()
  assert.deepEqual(events.parentCleared, [callback3])
  assert.deepEqual(events.notices, ['子任务已创建'])
  assert.equal(events.refreshCount, 1)
})

test('子任务保留不同父/不同输入请求，且只有同类最后一次提交回调收起表单', async () => {
  const { req, events, commands } = commandsHarness()
  const parentA = task('PA')
  const parentB = task('PB')
  const callbackA = () => { events.parentCleared.push(callbackA) }
  const callbackB = () => { events.parentCleared.push(callbackB) }

  const pA = commands.createSubtask(makeSubtaskForm(), parentA, callbackA)
  const pB = commands.createSubtask(makeSubtaskForm(), parentB, callbackB)
  assert.equal(req.calls.length, 2, '不同父任务保留各自请求')
  assert.deepEqual(req.calls.map((call) => JSON.parse(call.init.body).parentId), ['PA', 'PB'])

  req.calls[1].resolve({ ok: true })
  await pB
  await flush()
  assert.deepEqual(events.parentCleared, [callbackB], 'B 是当前最后一次同类提交，回调它的引用')

  const pC = commands.createSubtask(makeSubtaskForm({ title: '另一个子任务' }), parentA, callbackA)
  assert.equal(req.calls.length, 3, '同父但不同输入不合并')
  req.calls[0].resolve({ ok: true })
  await pA
  await flush()
  assert.deepEqual(events.parentCleared, [callbackB], '在 B 之后完成的旧提交不能再回调表单关闭')
  req.calls[2].resolve({ ok: true })
  await pC
  await flush()
  assert.deepEqual(events.parentCleared, [callbackB, callbackA])
  assert.equal(events.notices.filter((text) => text === '子任务已创建').length, 3, '每个成功创建都要提示')
  assert.equal(events.refreshCount, 3)
})

test('子任务创建成功但 refresh 失败：保留成功回调/提示，报告 refresh 错误并解锁', async () => {
  let refreshError = new Error('refresh 失败')
  const { req, events, commands } = commandsHarness({
    refresh: () => Promise.reject(refreshError),
  })
  const parent = task('P')
  const callback = () => { events.parentCleared.push(callback) }
  const p1 = commands.createSubtask(makeSubtaskForm(), parent, callback)
  req.calls[0].resolve({ ok: true })
  await p1
  await flush()
  assert.deepEqual(events.parentCleared, [callback])
  assert.deepEqual(events.notices, ['子任务已创建'])
  assert.deepEqual(events.errors, ['refresh 失败'])
  assert.equal(events.refreshCount, 1)

  refreshError = new Error('第二次仍失败')
  const p2 = commands.createSubtask(makeSubtaskForm({ title: '重试' }), parent, callback)
  assert.equal(req.calls.length, 2, 'refresh 失败后解锁')
  req.calls[1].resolve({ ok: true })
  await p2
  await flush()
  assert.deepEqual(events.errors, ['refresh 失败', '第二次仍失败'])
})

// ---------------------------------------------------------------------------
// 归档/恢复异常与乐观回滚
// ---------------------------------------------------------------------------

test('同一任务连续归档只发送一个请求，其他任务独立，完成后可再次归档', async () => {
  const { req, events, commands, getTasks } = commandsHarness()
  const first = commands.archiveTask(task('A'), 0)
  const duplicate = commands.archiveTask(task('A'), -1)
  const other = commands.archiveTask(task('B'), 0)
  assert.deepEqual(events.removed, ['A', 'B'])
  assert.equal(req.calls.length, 2)
  req.calls[0].resolve({ ok: true })
  req.calls[1].reject(new Error('B failed'))
  await Promise.all([first, duplicate, other])
  assert.deepEqual(getTasks().map((t) => t.id), ['B'])
  assert.equal(events.refreshCount, 1)
  const retried = commands.archiveTask(task('B'), 0)
  assert.equal(req.calls.length, 3)
  req.calls[2].resolve({ ok: true })
  await retried
  assert.deepEqual(getTasks(), [])
})

test('归档 POST 成功后恢复并再次归档，不受上次刷新阻塞，也不被上次刷新解锁', async () => {
  const slow = deferred()
  const { commands, req, events, applySnapshot, setSelection } = commandsHarness({ refresh: () => slow.promise })
  const first = commands.archiveTask(task('A'), 0)
  req.calls[0].resolve({ ok: true })
  await flush()
  assert.equal(events.refreshCount, 1)
  applySnapshot([task('A'), task('B')])
  setSelection({ taskId: 'A', version: 3 })
  const second = commands.archiveTask(task('A'), 0)
  assert.equal(req.calls.length, 2, '恢复后的再次归档必须发出')
  slow.resolve()
  await first
  const joined = commands.archiveTask(task('A'), -1)
  assert.equal(req.calls.length, 2, '上次刷新收尾不能释放新的写请求')
  req.calls[1].resolve({ ok: true })
  await Promise.all([second, joined])
  assert.equal(events.selectionCleared, 2)
  assert.equal(events.refreshCount, 2)
})

test('归档失败时新快照已排除该任务，不能用旧详情插回活动列表', async () => {
  const { req, events, commands, getTasks, applySnapshot } = commandsHarness()
  const pending = commands.archiveTask(task('A'), 0)
  applySnapshot([task('C')])
  req.calls[0].reject(new Error('network failed'))
  await pending
  assert.equal(events.restored.length, 0)
  assert.deepEqual(getTasks().map((t) => t.id), ['C'])
  assert.deepEqual(events.errors, ['network failed'])
})

test('旧归档成功不能清掉后来选择的新任务，并仍提示与刷新', async () => {
  const { req, events, commands, setSelection, getTasks } = commandsHarness()
  const original = task('A')
  const pending = commands.archiveTask(original, 0)
  assert.deepEqual(events.removed, ['A'], '点击确认后先乐观移除')
  assert.equal(req.calls[0].path, '/api/workbench/tasks/A/archive')
  assert.equal(req.calls[0].init.method, 'POST')

  setSelection({ taskId: 'B', version: 2 })
  req.calls[0].resolve({ ok: true })
  await pending
  await flush()
  assert.equal(events.selectionCleared, 0, '旧归档不能清新选择 B')
  assert.equal(events.refreshCount, 1)
  assert.deepEqual(events.notices, ['任务已归档，可在列表页“查看归档”恢复。'])
  assert.deepEqual(getTasks().map((t) => t.id), ['B'])
})

test('归档失败（非 not found）回滚乐观移除到原位置，不清选择、不刷新', async () => {
  const { req, events, commands, getTasks } = commandsHarness()
  const original = task('A')
  const pending = commands.archiveTask(original, 1)
  assert.deepEqual(getTasks().map((t) => t.id), ['B'])
  req.calls[0].reject(new Error('归档网络失败'))
  await pending
  await flush()
  assert.deepEqual(events.restored, [{ task: original, index: 1 }])
  assert.deepEqual(getTasks().map((t) => t.id), ['B', 'A'], '失败后任务不能永久消失在本地列表')
  assert.equal(events.selectionCleared, 0)
  assert.deepEqual(events.errors, ['归档网络失败'])
  assert.equal(events.refreshCount, 0)
})

test('归档成功遇 refresh 失败：当前选择可清、错误可观测、promise 不拒绝', async () => {
  const { req, events, commands } = commandsHarness({
    refresh: () => Promise.reject(new Error('刷新挂了')),
  })
  const pending = commands.archiveTask(task('A'), 0)
  req.calls[0].resolve({ ok: true })
  await pending
  await flush()
  assert.equal(events.selectionCleared, 1, '仍选中被归档任务时才清')
  assert.deepEqual(events.notices, ['任务已归档，可在列表页“查看归档”恢复。'])
  assert.deepEqual(events.errors, ['刷新挂了'])
})

test('归档 not found 自愈只清当前选择并刷新；refresh 异常也报告，且不误清后来选择', async () => {
  const harness = commandsHarness({ refresh: () => Promise.reject(new Error('刷新挂了')) })
  const p1 = harness.commands.archiveTask(task('A'), 0)
  harness.req.calls[0].reject(new Error('task not found'))
  await p1
  await flush()
  assert.equal(harness.events.selectionCleared, 1)
  assert.deepEqual(harness.events.notices, ['该任务已不存在，已从当前视图移除'])
  assert.deepEqual(harness.events.errors, ['task not found', '刷新挂了'])
  assert.equal(harness.events.restored.length, 0, '服务端明确 not found 时保持移除')

  const second = commandsHarness()
  const p2 = second.commands.archiveTask(task('A'), 0)
  second.setSelection({ taskId: 'B', version: 2 })
  second.req.calls[0].reject(new Error('not found'))
  await p2
  await flush()
  assert.equal(second.events.selectionCleared, 0, 'not found 自愈不能清新选择 B')
  assert.equal(second.events.refreshCount, 1)
})

test('恢复成功遇 refresh 失败仍保留提示/退出归档态并报告错误', async () => {
  const log = []
  await completeRestoreSuccess({
    refresh: () => { log.push('refresh'); return Promise.reject(new Error('恢复后刷新失败')) },
    onNotice: (message) => { log.push('notice:' + message) },
    onTaskRestored: () => { log.push('restored') },
    onError: (message) => { log.push('error:' + message) },
  })
  assert.deepEqual(log, ['notice:任务已恢复', 'restored', 'refresh', 'error:恢复后刷新失败'])

  const okLog = []
  await completeRestoreSuccess({
    refresh: () => { okLog.push('refresh'); return Promise.resolve() },
    onNotice: (message) => { okLog.push('notice:' + message) },
    onTaskRestored: () => { okLog.push('restored') },
    onError: (message) => { okLog.push('error:' + message) },
  })
  assert.deepEqual(okLog, ['notice:任务已恢复', 'restored', 'refresh'])
})

test('restoreTaskToList 回滚保持原位置且不制造重复项', () => {
  const a = task('A')
  const b = task('B')
  const c = task('C')
  assert.deepEqual(restoreTaskToList([b, c], a, 1).map((t) => t.id), ['B', 'A', 'C'])
  assert.deepEqual(restoreTaskToList([b, c], a, 99).map((t) => t.id), ['B', 'C', 'A'])
  const already = [a, b]
  assert.strictEqual(restoreTaskToList(already, a, 1), already, '已存在时原样返回')
})

// ---------------------------------------------------------------------------
// API 非幂等创建免重试 & 轮询单飞闸门
// ---------------------------------------------------------------------------

async function withFetch(fake, run) {
  const original = globalThis.fetch
  globalThis.fetch = fake
  try { return await run() } finally { globalThis.fetch = original }
}

test('api：任务创建 POST 传 retry:false 时网络失败只发一次并给出可读错误', async () => {
  const calls = []
  await withFetch(async (path, init) => {
    calls.push({ path, init })
    throw new TypeError('Failed to fetch')
  }, async () => {
    await assert.rejects(
      () => api('/api/workbench/tasks', { method: 'POST', body: '{}' }, { retry: false }),
      /无法连接工作台服务（\/api\/workbench\/tasks）：Failed to fetch/,
    )
  })
  assert.equal(calls.length, 1, '非幂等创建不能自动重发网络请求')
})

test('api：GET 与未传选项的旧调用仍保留网络失败重试行为', async () => {
  let getCalls = 0
  await withFetch(async () => {
    getCalls += 1
    if (getCalls === 1) throw new TypeError('Failed to fetch')
    return { ok: true, status: 200, json: async () => ({ tasks: [] }) }
  }, async () => {
    const body = await api('/api/workbench/tasks')
    assert.deepEqual(body, { tasks: [] })
  })
  assert.equal(getCalls, 2, 'GET 首次网络失败后仍会重试')

  let unrelatedCalls = 0
  await withFetch(async () => {
    unrelatedCalls += 1
    if (unrelatedCalls === 1) throw new TypeError('Failed to fetch')
    return { ok: true, status: 200, json: async () => ({ ok: true }) }
  }, async () => {
    const body = await api('/api/workbench/tasks/A/archive', { method: 'POST' })
    assert.deepEqual(body, { ok: true })
  })
  assert.equal(unrelatedCalls, 2, '未显式关闭重试的既有调用行为不变')
})

test('createSingleRun：上一轮未完成时跳过且不堆积，成功/失败后都解锁', async () => {
  const run = createSingleRun()
  const gate = deferred()
  let calls = 0
  const first = run(() => { calls += 1; return gate.promise })
  const skipped = run(async () => { calls += 1 })
  await skipped
  assert.equal(calls, 1, '在途时的新调用被跳过')
  gate.resolve()
  await first
  await run(async () => { calls += 1 })
  assert.equal(calls, 2, '完成后解锁')

  const failing = deferred()
  const rejected = run(() => failing.promise)
  failing.reject(new Error('boom'))
  await assert.rejects(rejected, /boom/)
  let after = false
  await run(async () => { after = true })
  assert.equal(after, true, '失败后必须解锁')
})

test('创建请求同步抛出后报告错误，释放键并允许再次提交', async () => {
  let calls = 0
  const errors = []
  const commands = createTaskCommands({
    request: () => { if (++calls === 1) throw new Error('sync failure'); return Promise.resolve() },
    onError: (message) => errors.push(message),
    refresh: async () => {},
  })
  const form = makeTaskForm()
  await commands.createTask(form)
  await commands.createTask(form)
  assert.deepEqual(errors, ['sync failure'])
  assert.equal(calls, 2)
})
