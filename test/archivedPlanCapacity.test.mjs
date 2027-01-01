import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeRoutes } from '../lib/api/routes.js'
import { computeTodayCapacity } from '../lib/client/capacity.js'
import { openWorkbenchDb } from '../lib/db/database.js'
import { createTask, localDateString, saveDailyPlan } from '../lib/db/repo.js'
import { seedDictionaries } from '../lib/db/seed.js'

// 直接调用真实路由，包含 HTTP 序列化。只用内存库，无监听端口、宿主服务或归档缓存预热。
function setup(t) {
  const db = openWorkbenchDb({ dbPath: ':memory:' })
  t.after(() => db.close())
  assert.ok(db.prepare('PRAGMA database_list').all().every((row) => row.file === ''))
  seedDictionaries(db)
  const routes = makeRoutes(db)
  const date = localDateString()
  async function request(path, method = 'GET', body) {
    const url = `/api/workbench/${path}`
    const pathname = url.split('?')[0]
    const route = routes.find((r) => r.kind === 'prefix' ? pathname.startsWith(r.path) : r.kind === 'exact' && r.path === pathname)
    assert.ok(route, url)
    const req = {
      url, method, headers: { host: 'localhost' }, socket: { remoteAddress: '127.0.0.1' },
      async *[Symbol.asyncIterator]() { if (body !== undefined) yield Buffer.from(JSON.stringify(body)) },
    }
    let status, result
    await route.handler(req, { writeHead(code) { status = code }, end(text) { result = JSON.parse(text) } })
    assert.equal(status, 200, `${method} ${url} ${result?.error ?? ''}`)
    assert.equal(result.ok, true)
    return result
  }
  async function readPlan() {
    const { todayPlan } = await request('bootstrap')
    const { plan } = await request(`plans?date=${date}`)
    assert.deepEqual(todayPlan, plan)
    return todayPlan
  }
  const raw = () => db.prepare('SELECT items_json FROM daily_plans WHERE plan_date = ?').get(date).items_json
  return { db, date, request, readPlan, raw }
}

function capacity(plan, tasks = []) {
  return computeTodayCapacity({
    tasks, plan, now: new Date(), dailyCapacityMinutes: 300, defaultEstimateMinutes: 30, includeOverdue: false,
  })
}

function facts(ledger) {
  return ledger.plannedItems.map(({ band, statusCode, taskMissing, taskClosed }) => [band, statusCode, taskMissing, taskClosed])
}

test('归档计划首次读取就有优先级和关闭标记，恢复编辑与轮询不受旧归档清单覆盖', async (t) => {
  const { db, date, request, readPlan, raw } = setup(t)
  const { id } = createTask(db, { title: '归档计划', typeCode: 'code_impl', priorityCode: 'p0' })
  await request(`plans/${date}`, 'PUT', { items: [{ taskId: id, minutes: 60 }] })
  const stored = raw()
  await request(`tasks/${id}/archive`, 'POST')
  assert.deepEqual((await request('tasks')).tasks, [])
  const plan = await readPlan()
  const cold = capacity(plan)
  assert.deepEqual(facts(cold), [['p0', 'archived', false, true]])
  assert.deepEqual(cold.byPriority, { p0: 60, p1: 0, p2: 0, p3: 0 })
  const cached = (await request('tasks?archived=true')).tasks
  assert.equal(cached[0].id, id)
  assert.deepEqual(capacity(plan, cached), cold)

  await request(`tasks/${id}/restore`, 'POST')
  async function checkActive(priority, status) {
    const tasks = (await request('tasks')).tasks
    const latest = await readPlan()
    const ledger = capacity(latest, [...tasks, ...cached])
    assert.deepEqual(facts(ledger), [[priority, status, false, false]])
    assert.deepEqual(ledger, capacity(latest, tasks))
    assert.equal(ledger.byPriority[priority], 60)
    assert.equal(ledger.free, 240)
  }
  await checkActive('p0', 'todo')
  await request(`tasks/${id}`, 'PATCH', { priorityCode: 'p1', statusCode: 'doing' })
  await checkActive('p1', 'doing')
  await checkActive('p1', 'doing') // 再次读取模拟轮询，未刷新归档清单。
  await request(`tasks/${id}/archive`, 'POST')
  assert.deepEqual(facts(capacity(await readPlan(), cached)), [['p1', 'archived', false, true]])
  assert.equal(raw(), stored, '查询、归档与编辑均不得改写计划快照')
})

test('仅祖先归档不改变子项状态，真正缺失的计划项保留投入且不归到已知优先级', async (t) => {
  const { db, date, request, readPlan, raw } = setup(t)
  const parent = createTask(db, { title: '父', typeCode: 'code_impl', priorityCode: 'p0' })
  const child = createTask(db, { title: '子', parentId: parent.id, typeCode: 'code_impl', priorityCode: 'p3' })
  saveDailyPlan(db, { planDate: date, items: [
    { taskId: child.id, minutes: 15 },
    { taskId: 'gone', title: '留存标题', minutes: 25, effortDone: true },
    { taskId: 'gone', minutes: 90 },
  ] })
  const stored = raw()
  await request(`tasks/${parent.id}/archive`, 'POST')
  assert.deepEqual((await request('tasks')).tasks, [])
  const plan = await readPlan()
  assert.deepEqual(plan.items.map((item) => item.taskStatusCode), ['todo', 'missing', 'missing'])
  assert.equal(plan.items[0].title, '子')
  assert.equal(Object.hasOwn(plan.items[1], 'taskPriorityCode'), false)
  const cold = capacity(plan)
  const archived = (await request('tasks?archived=true')).tasks
  const stale = { ...child, id: 'gone', archived: 1 }
  assert.deepEqual(capacity(plan, [...archived, stale]), cold)
  assert.deepEqual(facts(cold), [['p3', 'todo', false, false], ['unknown', 'missing', true, false]])
  assert.deepEqual(cold.byPriority, { p0: 0, p1: 0, p2: 0, p3: 15, unknown: 25 })
  assert.equal(cold.plannedItems[1].title, '留存标题')
  assert.deepEqual([cold.planned, cold.doneMinutes, cold.remainingMinutes], [40, 25, 15])
  assert.ok(cold.diagnostics.some((text) => text.includes('重复')))
  assert.equal(raw(), stored)
})

test('旧计划无任务投影时仍兼容 0/1 和布尔归档标记，活动任务优先于同 ID 缓存', () => {
  const plan = { items: [{ taskId: 'a', order: 1, minutes: 60 }] }
  const active = { id: 'a', parentId: null, title: '任务', statusCode: 'doing', priorityCode: 'p1', archived: 0, effectiveDueAt: null }
  for (const archived of [true, 1]) {
    const stale = { ...active, statusCode: 'todo', priorityCode: 'p0', archived }
    assert.deepEqual(facts(capacity(plan, [stale])), [['p0', 'archived', false, true]])
    assert.equal(capacity(null, [stale]).unscheduledCount, 0)
    for (const tasks of [[active, stale], [stale, active]]) {
      assert.deepEqual(facts(capacity(plan, tasks)), [['p1', 'doing', false, false]])
      assert.deepEqual(capacity(null, tasks), capacity(null, [active]))
    }
  }
  assert.deepEqual(facts(capacity(plan)), [['unknown', 'missing', true, false]])
})

test('既有投入的非法优先级按未知汇总，未排入候选保留原来的低档排序', () => {
  const task = { id: 'a', title: '旧档位', parentId: null, statusCode: 'doing', priorityCode: 'legacy', effectiveDueAt: null }
  const ledger = capacity({ items: [{ taskId: 'a', order: 1, minutes: 55 }] }, [task])
  assert.deepEqual(facts(ledger), [['unknown', 'doing', false, false]])
  assert.equal(ledger.byPriority.unknown, 55)
  assert.equal(ledger.byPriority.p3, 0)
  assert.ok(ledger.diagnostics.some(text => text.includes('优先级未知')))
  assert.equal(capacity(null, [task]).unscheduled[0].band, 'p3')
})
