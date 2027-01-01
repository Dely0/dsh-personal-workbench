import { test } from 'node:test'
import assert from 'node:assert/strict'
import { openWorkbenchDb } from '../lib/db/database.js'
import { seedDictionaries } from '../lib/db/seed.js'
import { makeRoutes } from '../lib/api/routes.js'
import {
  appendEvent, createTask, ensureRecurringInstances, getTask, listTasks, localDateString, saveDailyPlan, updateTask,
} from '../lib/db/repo.js'

function normalizeSql(sql) {
  return String(sql).replace(/\s+/g, ' ').trim()
}

function isTaskSelect(query) {
  const sql = normalizeSql(query.sql)
  return /^SELECT\b/i.test(sql) && /\bFROM tasks\b/i.test(sql)
}

function isAncestorSelect(query) {
  return normalizeSql(query.sql) === 'SELECT id, parent_id, due_at, workspace_path, archived FROM tasks WHERE id = ?'
}

function isStatusProjectionSelect(query) {
  return normalizeSql(query.sql).startsWith('SELECT id, status_code, archived, priority_code, title FROM tasks WHERE id IN')
}

function assertStatusBatches(queries, uniqueIds) {
  const batches = queries.filter(isStatusProjectionSelect)
  assert.equal(batches.length, Math.ceil(uniqueIds.size / 500), '去重后每 500 个任务只查一批')
  for (const query of batches) {
    assert.ok(query.args.length > 0 && query.args.length <= 500, `单批参数数应不超过 500，实际 ${query.args.length}`)
    assert.equal((normalizeSql(query.sql).match(/\?/g) ?? []).length, query.args.length)
  }
  const queriedIds = batches.flatMap((query) => query.args)
  assert.equal(queriedIds.length, uniqueIds.size, '分块查询应按去重后的任务 ID 各查一次')
  assert.deepEqual([...new Set(queriedIds)].sort(), [...uniqueIds].sort())
  return batches
}

function tracedDatabase() {
  const real = openWorkbenchDb({ dbPath: ':memory:' })
  seedDictionaries(real)
  const queries = []
  let recording = false
  const db = new Proxy(real, {
    get(target, prop) {
      if (prop === 'prepare') {
        return (sql) => {
          const statement = target.prepare(sql)
          return new Proxy(statement, {
            get(stmt, key) {
              const value = Reflect.get(stmt, key)
              if (key === 'get' || key === 'all' || key === 'run') {
                return (...args) => {
                  if (recording) queries.push({ sql: String(sql), args: [...args] })
                  return value.apply(stmt, args)
                }
              }
              return typeof value === 'function' ? value.bind(stmt) : value
            },
          })
        }
      }
      const value = Reflect.get(target, prop)
      return typeof value === 'function' ? value.bind(target) : value
    },
  })
  return {
    db,
    record(fn) {
      recording = true
      queries.length = 0
      try {
        const result = fn()
        return { result, queries: [...queries] }
      } finally {
        recording = false
      }
    },
    async recordAsync(fn) {
      recording = true
      queries.length = 0
      try {
        const result = await fn()
        return { result, queries: [...queries] }
      } finally {
        recording = false
      }
    },
    close() { real.close() },
  }
}

function findRoute(routes, pathname) {
  for (const route of routes) {
    if (route.kind === 'prefix' && pathname.startsWith(route.path)) return route
    if (route.kind === 'exact' && pathname === route.path) return route
  }
  return undefined
}

async function invokeGet(routes, url) {
  const pathname = new URL(url, 'http://127.0.0.1').pathname
  const route = findRoute(routes, pathname)
  assert.ok(route, `找不到路由：${url}`)
  const req = {
    method: 'GET',
    url,
    headers: { host: '127.0.0.1:61876' },
    socket: { remoteAddress: '127.0.0.1' },
  }
  let status = 0
  let body
  const res = {
    writeHead(code) { status = code },
    end(text) { body = typeof text === 'string' && text !== '' ? JSON.parse(text) : null },
  }
  await route.handler(req, res)
  return { status, body }
}

function dumpTaskSelects(queries) {
  return queries.filter(isTaskSelect).map((query) => normalizeSql(query.sql)).join(' | ')
}

test('listTasks 100 子节点不逐祖先查 SQL，父任务过滤也只读一次祖先', () => {
  const traced = tracedDatabase()
  try {
    const parent = createTask(traced.db, {
      title: 'parent',
      typeCode: 'code_impl',
      priorityCode: 'p1',
      dueAt: '2026-05-01T09:00:00+08:00',
      workspacePath: '  /Raw Parent/  ',
    })
    const children = []
    for (let index = 0; index < 100; index += 1) {
      children.push(createTask(traced.db, {
        title: `child-${index}`,
        typeCode: 'code_impl',
        priorityCode: 'p2',
        parentId: parent.id,
      }))
    }
    const full = traced.record(() => listTasks(traced.db))
    assert.equal(full.result.length, 101)
    const byId = new Map(full.result.map((task) => [task.id, task]))
    for (const child of children) {
      assert.equal(byId.get(child.id).effectiveDueAt, parent.dueAt)
      assert.equal(byId.get(child.id).effectiveWorkspacePath, parent.workspacePath)
    }
    const fullTaskSelects = full.queries.filter(isTaskSelect)
    assert.equal(fullTaskSelects.length, 1, `全量 listTasks 只应有 1 条任务 SELECT，实际 ${fullTaskSelects.length}：${dumpTaskSelects(full.queries)}`)
    assert.equal(full.queries.filter(isAncestorSelect).length, 0, '全量 listTasks 不应再逐祖先查 SQL')

    const filtered = traced.record(() => listTasks(traced.db, { parentId: parent.id }))
    assert.equal(filtered.result.length, 100)
    for (const child of filtered.result) {
      assert.equal(child.effectiveDueAt, parent.dueAt)
      assert.equal(child.effectiveWorkspacePath, parent.workspacePath)
    }
    assert.equal(filtered.queries.filter(isAncestorSelect).length, 1, '父任务过滤场景的祖先原始行只查一次并复用')
    assert.equal(filtered.queries.filter(isTaskSelect).length, 3, `父任务过滤应只有 3 条任务 SELECT（子行+归档检查+一次祖先），实际：${dumpTaskSelects(filtered.queries)}`)
  } finally {
    traced.close()
  }
})

test('更新后新请求重新继承，不复用跨查询缓存', () => {
  const traced = tracedDatabase()
  try {
    const parent = createTask(traced.db, {
      title: 'parent',
      typeCode: 'code_impl',
      priorityCode: 'p1',
      dueAt: '2026-04-01T09:00:00+08:00',
      workspacePath: '/first/workspace',
    })
    const child = createTask(traced.db, {
      title: 'child',
      typeCode: 'code_impl',
      priorityCode: 'p1',
      parentId: parent.id,
    })
    const firstList = listTasks(traced.db).find((task) => task.id === child.id)
    assert.equal(firstList.effectiveDueAt, '2026-04-01T09:00:00+08:00')
    assert.equal(firstList.effectiveWorkspacePath, '/first/workspace')

    updateTask(traced.db, parent.id, {
      dueAt: '2026-04-02T09:00:00+08:00',
      workspacePath: '/second/workspace',
    })
    const secondList = listTasks(traced.db).find((task) => task.id === child.id)
    const secondGet = getTask(traced.db, child.id)
    assert.equal(secondList.effectiveDueAt, '2026-04-02T09:00:00+08:00')
    assert.equal(secondList.effectiveWorkspacePath, '/second/workspace')
    assert.equal(secondGet.effectiveDueAt, '2026-04-02T09:00:00+08:00')
    assert.equal(secondGet.effectiveWorkspacePath, '/second/workspace')

    updateTask(traced.db, parent.id, { dueAt: null, workspacePath: null })
    const cleared = listTasks(traced.db, { parentId: parent.id })[0]
    assert.equal(cleared.effectiveDueAt, null)
    assert.equal(cleared.effectiveWorkspacePath, null)
    const other = createTask(traced.db, { title: '新父级', typeCode: 'code_impl', priorityCode: 'p1', workspacePath: '/other' })
    updateTask(traced.db, child.id, { parentId: other.id })
    assert.equal(getTask(traced.db, child.id).effectiveWorkspacePath, other.workspacePath)
    assert.deepEqual(listTasks(traced.db, { parentId: other.id }), [getTask(traced.db, child.id)])
  } finally {
    traced.close()
  }
})

test('listTasks 与 getTask 对拍：祖先字段独立继承且保留原始值', () => {
  const traced = tracedDatabase()
  try {
    const root = createTask(traced.db, {
      title: 'root',
      typeCode: 'code_impl',
      priorityCode: 'p2',
      dueAt: ' 2026-01-01T09:00:00+08:00 ',
      workspacePath: 'C:\\Raw\\Workspace  ',
    })
    const mid = createTask(traced.db, {
      title: 'mid',
      typeCode: 'code_impl',
      priorityCode: 'p2',
      parentId: root.id,
      workspacePath: ' /mid/ws ',
    })
    const leaf = createTask(traced.db, {
      title: 'leaf',
      typeCode: 'code_impl',
      priorityCode: 'p2',
      parentId: mid.id,
    })
    const leafOwnDue = createTask(traced.db, {
      title: 'leaf-own-due',
      typeCode: 'code_impl',
      priorityCode: 'p2',
      parentId: mid.id,
      dueAt: '2026-02-01T00:00:00Z',
    })
    const leafOwnWs = createTask(traced.db, {
      title: 'leaf-own-ws',
      typeCode: 'code_impl',
      priorityCode: 'p2',
      parentId: mid.id,
      workspacePath: ' /own/ws ',
    })
    const leafEmptyDue = createTask(traced.db, {
      title: 'leaf-empty-due',
      typeCode: 'code_impl',
      priorityCode: 'p2',
      parentId: root.id,
      dueAt: '',
    })
    const leafEmptyWs = createTask(traced.db, {
      title: 'leaf-empty-ws',
      typeCode: 'code_impl',
      priorityCode: 'p2',
      parentId: mid.id,
      workspacePath: '',
    })
    const tasks = [root, mid, leaf, leafOwnDue, leafOwnWs, leafEmptyDue, leafEmptyWs]
    const list = listTasks(traced.db)
    const byId = new Map(list.map((task) => [task.id, task]))
    for (const task of tasks) {
      const fromList = byId.get(task.id)
      const fromGet = getTask(traced.db, task.id)
      assert.ok(fromList !== undefined)
      assert.deepEqual(fromGet, fromList, `getTask 与 listTasks 必须一致：${task.title}`)
    }
    assert.equal(byId.get(leaf.id).effectiveDueAt, root.dueAt, '截止继承最近的祖先并保留原始值')
    assert.equal(byId.get(leaf.id).effectiveWorkspacePath, mid.workspacePath, '工作区继承最近的祖先并保留原始值')
    assert.equal(byId.get(leafOwnDue.id).effectiveDueAt, leafOwnDue.dueAt, '自身截止优先，不受祖先影响')
    assert.equal(byId.get(leafOwnDue.id).effectiveWorkspacePath, mid.workspacePath, '工作区仍独立向上继承')
    assert.equal(byId.get(leafOwnWs.id).effectiveDueAt, root.dueAt, '截止仍独立向上继承')
    assert.equal(byId.get(leafOwnWs.id).effectiveWorkspacePath, leafOwnWs.workspacePath, '自身工作区优先')
    assert.equal(byId.get(leafEmptyDue.id).effectiveDueAt, '', '空串是显式原始值，不能被当成未设置')
    assert.equal(byId.get(leafEmptyWs.id).effectiveWorkspacePath, '', '空串工作区同样保留为自身值')
  } finally {
    traced.close()
  }
})

test('listTasks 与 getTask 对拍：排序保持优先级/有效截止/创建时间语义', () => {
  const db = openWorkbenchDb({ dbPath: ':memory:' })
  seedDictionaries(db)
  try {
    const early = createTask(db, { title: 'p1-early', typeCode: 'code_impl', priorityCode: 'p1', dueAt: '2026-03-01T00:00:00Z' }, 'user', '2026-01-01T00:00:05.000Z')
    const parent = createTask(db, { title: 'p1-parent', typeCode: 'code_impl', priorityCode: 'p1', dueAt: '2026-03-03T00:00:00Z' }, 'user', '2026-01-01T00:00:01.000Z')
    const inherited = createTask(db, { title: 'p1-inherited', typeCode: 'code_impl', priorityCode: 'p1', parentId: parent.id }, 'user', '2026-01-01T00:00:02.000Z')
    const noDue = createTask(db, { title: 'p1-no-due', typeCode: 'code_impl', priorityCode: 'p1' }, 'user', '2026-01-01T00:00:00.000Z')
    const p2 = createTask(db, { title: 'p2-early', typeCode: 'code_impl', priorityCode: 'p2', dueAt: '2025-01-01T00:00:00Z' }, 'user', '2026-01-01T00:00:06.000Z')
    const p3 = createTask(db, { title: 'p3-no-due', typeCode: 'code_impl', priorityCode: 'p3' }, 'user', '2026-01-01T00:00:07.000Z')
    const done = createTask(db, { title: 'done-p0', typeCode: 'code_impl', priorityCode: 'p0', statusCode: 'done', dueAt: '2025-06-01T00:00:00Z' }, 'user', '2026-01-01T00:00:08.000Z')
    const cancelled = createTask(db, { title: 'cancelled-p0', typeCode: 'code_impl', priorityCode: 'p0', statusCode: 'cancelled' }, 'user', '2026-01-01T00:00:09.000Z')
    const list = listTasks(db)
    assert.deepEqual(list.map((task) => task.id), [
      early.id, parent.id, inherited.id, noDue.id, p2.id, p3.id, done.id, cancelled.id,
    ])
    for (const task of list) {
      assert.deepEqual(getTask(db, task.id), task, `排序结果中的任务应与 getTask 一致：${task.title}`)
    }
    assert.equal(list.find((task) => task.id === inherited.id).effectiveDueAt, parent.dueAt)
  } finally {
    db.close()
  }
})

test('listTasks 与 getTask 对拍：既有环不死循环且继承为空', () => {
  const traced = tracedDatabase()
  try {
    const a = createTask(traced.db, { title: 'cycle-a', typeCode: 'code_impl', priorityCode: 'p2' })
    const b = createTask(traced.db, { title: 'cycle-b', typeCode: 'code_impl', priorityCode: 'p2' })
    const self = createTask(traced.db, { title: 'cycle-self', typeCode: 'code_impl', priorityCode: 'p2' })
    traced.db.prepare('UPDATE tasks SET parent_id = ? WHERE id = ?').run(b.id, a.id)
    traced.db.prepare('UPDATE tasks SET parent_id = ? WHERE id = ?').run(a.id, b.id)
    traced.db.prepare('UPDATE tasks SET parent_id = ? WHERE id = ?').run(self.id, self.id)
    for (const id of [a.id, b.id, self.id]) {
      const fromGet = getTask(traced.db, id)
      assert.equal(fromGet.effectiveDueAt, null)
      assert.equal(fromGet.effectiveWorkspacePath, null)
      const fromList = listTasks(traced.db).find((task) => task.id === id)
      assert.deepEqual(fromGet, fromList)
    }
    const recorded = traced.record(() => getTask(traced.db, a.id))
    assert.ok(recorded.queries.filter(isTaskSelect).length <= 2, `环上 getTask 不应反复查 SQL：${dumpTaskSelects(recorded.queries)}`)
    const listRecorded = traced.record(() => listTasks(traced.db))
    assert.equal(listRecorded.result.length, 3)
    assert.equal(listRecorded.queries.filter(isTaskSelect).length, 1, '环数据全量 listTasks 也只读一次任务表')
  } finally {
    traced.close()
  }
})

test('listTasks 与 getTask 对拍：64 层继承、65 层截断', () => {
  const traced = tracedDatabase()
  try {
    const root = createTask(traced.db, {
      title: 'root',
      typeCode: 'code_impl',
      priorityCode: 'p2',
      dueAt: '2026-01-01T00:00:00Z',
      workspacePath: '/root/workspace',
    })
    const chain = [root]
    for (let level = 1; level <= 65; level += 1) {
      chain.push(createTask(traced.db, {
        title: `level-${level}`,
        typeCode: 'code_impl',
        priorityCode: 'p2',
        parentId: chain[level - 1].id,
      }))
    }
    const list = listTasks(traced.db)
    const byId = new Map(list.map((task) => [task.id, task]))
    for (const task of chain) {
      assert.deepEqual(getTask(traced.db, task.id), byId.get(task.id), `链上任务对拍：${task.title}`)
    }
    assert.equal(byId.get(chain[64].id).effectiveDueAt, root.dueAt, '第 64 层祖先仍可继承')
    assert.equal(byId.get(chain[64].id).effectiveWorkspacePath, root.workspacePath)
    assert.equal(byId.get(chain[65].id).effectiveDueAt, null, '第 65 层祖先应被深度上限截断')
    assert.equal(byId.get(chain[65].id).effectiveWorkspacePath, null)
    const recorded = traced.record(() => getTask(traced.db, chain[65].id))
    assert.equal(recorded.queries.filter(isAncestorSelect).length, 64, '两个继承字段共享同一次请求的原始行 resolver，每层只查一次')
    assert.equal(recorded.queries.filter(isTaskSelect).length, 65)
  } finally {
    traced.close()
  }
})

test('空计划零状态查询，坏 JSON 诊断与 readable 在计划与 bootstrap 路由保留', async () => {
  const traced = tracedDatabase()
  try {
    const routes = makeRoutes(traced.db)
    const today = localDateString()
    saveDailyPlan(traced.db, { planDate: today, summary: 'empty', items: [], sourceCode: 'manual', sessionId: null })

    const emptyPlan = await traced.recordAsync(() => invokeGet(routes, `/api/workbench/plans?date=${today}`))
    assert.equal(emptyPlan.result.status, 200)
    assert.equal(emptyPlan.result.body.ok, true)
    assert.deepEqual(emptyPlan.result.body.plan.items, [])
    assert.equal(emptyPlan.result.body.plan.readable, true)
    assert.deepEqual(emptyPlan.result.body.plan.diagnostics, [])
    assert.equal(emptyPlan.queries.filter(isTaskSelect).length, 0, '空计划读取不应查询任务状态')

    const emptyBootstrap = await traced.recordAsync(() => invokeGet(routes, '/api/workbench/bootstrap'))
    assert.equal(emptyBootstrap.result.status, 200)
    assert.equal(emptyBootstrap.result.body.todayPlan.readable, true)
    assert.deepEqual(emptyBootstrap.result.body.todayPlan.items, [])
    assert.deepEqual(emptyBootstrap.result.body.stats, { overdue: 0, todayDue: 0, doing: 0, total: 0 })
    assert.equal(emptyBootstrap.queries.filter(isStatusProjectionSelect).length, 0)
    assert.equal(emptyBootstrap.queries.filter(isTaskSelect).length, 2, `bootstrap 空计划只应读重复模板与列表两次任务查询，实际：${dumpTaskSelects(emptyBootstrap.queries)}`)

    traced.db.prepare('UPDATE daily_plans SET items_json = ? WHERE plan_date = ?').run('{broken json', today)
    const brokenPlan = await traced.recordAsync(() => invokeGet(routes, `/api/workbench/plans?date=${today}`))
    assert.equal(brokenPlan.result.status, 200)
    assert.equal(brokenPlan.result.body.plan.readable, false)
    assert.deepEqual(brokenPlan.result.body.plan.items, [])
    assert.ok(brokenPlan.result.body.plan.diagnostics.some((text) => text.includes('items_json 不是合法 JSON')), '坏 JSON 诊断必须保留')
    assert.ok(brokenPlan.result.body.plan.diagnostics.some((text) => text.includes('无法解析')), '不可解析诊断必须保留')
    assert.equal(brokenPlan.queries.filter(isTaskSelect).length, 0, '不可解析计划也不应查询任务状态')

    const brokenBootstrap = await traced.recordAsync(() => invokeGet(routes, '/api/workbench/bootstrap'))
    assert.equal(brokenBootstrap.result.status, 200)
    assert.equal(brokenBootstrap.result.body.todayPlan.readable, false)
    assert.deepEqual(brokenBootstrap.result.body.todayPlan.items, [])
    assert.deepEqual(brokenBootstrap.result.body.todayPlan.diagnostics, brokenPlan.result.body.plan.diagnostics)
    assert.equal(brokenBootstrap.queries.filter(isStatusProjectionSelect).length, 0)
    assert.equal(brokenBootstrap.queries.filter(isTaskSelect).length, 2, `bootstrap 不可解析计划的任务查询次数异常：${dumpTaskSelects(brokenBootstrap.queries)}`)
  } finally {
    traced.close()
  }
})

test('计划状态投影分块读取、保留重复与缺失项，自身归档优先且与 bootstrap 对拍', async () => {
  const traced = tracedDatabase()
  try {
    const today = localDateString()
    const active = createTask(traced.db, { title: 'active', typeCode: 'code_impl', priorityCode: 'p2' })
    const done = createTask(traced.db, { title: 'done', typeCode: 'code_impl', priorityCode: 'p2', statusCode: 'done' })
    const archived = createTask(traced.db, { title: 'archived-self', typeCode: 'code_impl', priorityCode: 'p2', statusCode: 'done' })
    updateTask(traced.db, archived.id, { archived: true })
    const parent = createTask(traced.db, { title: 'archived-parent', typeCode: 'code_impl', priorityCode: 'p2' })
    const childUnderArchived = createTask(traced.db, { title: 'child-under-archived', typeCode: 'code_impl', priorityCode: 'p2', parentId: parent.id })
    updateTask(traced.db, parent.id, { archived: true })
    assert.equal(listTasks(traced.db).some((task) => task.id === childUnderArchived.id), false, '祖先归档的子任务不在正常列表')
    const chunkTasks = []
    for (let index = 0; index < 1050; index += 1) {
      chunkTasks.push(createTask(traced.db, { title: `chunk-${index}`, typeCode: 'code_impl', priorityCode: 'p2' }))
    }
    const missingId = 'missing-plan-task-id'
    const items = [
      { taskId: active.id, order: 1, title: 'active-a', note: 'first', minutes: 17, effortDone: true },
      { taskId: active.id, order: 2, title: 'active-b', note: 'duplicate', minutes: 33, effortDone: false },
      { taskId: done.id, order: 3, title: 'done', note: '', minutes: 5, effortDone: true },
      { taskId: archived.id, order: 4, title: 'archived', note: '', minutes: 6, effortDone: false },
      { taskId: childUnderArchived.id, order: 5, title: 'child', note: '', minutes: 7, effortDone: false },
      { taskId: missingId, order: 6, title: 'missing', note: '', minutes: 8, effortDone: false },
      ...chunkTasks.map((task, index) => ({
        taskId: task.id,
        order: index + 7,
        title: task.title,
        note: '',
        minutes: 9 + (index % 100),
        effortDone: index % 2 === 0,
      })),
    ]
    saveDailyPlan(traced.db, { planDate: today, summary: 'many', items, sourceCode: 'manual', sessionId: null })
    const routes = makeRoutes(traced.db)
    const uniqueIds = new Set(items.map((item) => item.taskId))
    const planCall = await traced.recordAsync(() => invokeGet(routes, `/api/workbench/plans?date=${today}`))
    assert.equal(planCall.result.status, 200)
    const plan = planCall.result.body.plan
    assert.equal(plan.readable, true)
    assert.deepEqual(plan.diagnostics, [])
    assert.equal(plan.items.length, items.length, '重复项与缺失项都不得被丢弃')
    const statusQueries = assertStatusBatches(planCall.queries, uniqueIds)
    assert.equal(planCall.queries.filter(isTaskSelect).length, statusQueries.length, '计划路由只应有状态投影查询，不再全表读任务')
    const statusByTask = new Map(plan.items.map((item) => [item.taskId, item.taskStatusCode]))
    assert.equal(statusByTask.get(active.id), 'todo')
    assert.equal(statusByTask.get(done.id), 'done')
    assert.equal(statusByTask.get(archived.id), 'archived', '自身归档优先于状态码')
    assert.equal(statusByTask.get(childUnderArchived.id), 'todo', '仅有祖先归档不改变自身状态码')
    assert.equal(statusByTask.get(missingId), 'missing')
    for (const [index, item] of items.entries()) {
      assert.equal(plan.items[index].taskId, item.taskId)
      assert.equal(plan.items[index].taskPriorityCode, item.taskId === missingId ? undefined : 'p2', '每一批查询均保留优先级，缺失任务不推测')
      assert.equal(plan.items[index].title, item.title)
      assert.equal(plan.items[index].note, item.note)
      assert.equal(plan.items[index].minutes, item.minutes, 'minutes 快照必须保留')
      assert.equal(plan.items[index].effortDone, item.effortDone, 'effortDone 必须保留')
    }
    assert.equal(plan.items[0].minutes, 17)
    assert.equal(plan.items[0].effortDone, true)
    assert.equal(plan.items[1].minutes, 33)
    assert.equal(plan.items[1].effortDone, false)

    const bootstrapCall = await traced.recordAsync(() => invokeGet(routes, '/api/workbench/bootstrap'))
    assert.equal(bootstrapCall.result.status, 200)
    const todayPlan = bootstrapCall.result.body.todayPlan
    assert.equal(todayPlan.readable, true)
    assert.deepEqual(todayPlan.diagnostics, [])
    assert.equal(todayPlan.items.length, plan.items.length)
    for (const [index, item] of todayPlan.items.entries()) {
      assert.equal(item.taskId, plan.items[index].taskId)
      assert.equal(item.order, plan.items[index].order)
      assert.equal(item.title, plan.items[index].title)
      assert.equal(item.note, plan.items[index].note)
      assert.equal(item.minutes, plan.items[index].minutes)
      assert.equal(item.effortDone, plan.items[index].effortDone)
      assert.equal(item.taskStatusCode, plan.items[index].taskStatusCode, 'bootstrap 与计划路由状态投影必须一致')
      assert.equal(item.taskPriorityCode, plan.items[index].taskPriorityCode, 'bootstrap 与计划路由优先级必须一致')
    }
    const bootstrapStatusQueries = assertStatusBatches(bootstrapCall.queries, uniqueIds)
    assert.equal(bootstrapCall.queries.filter(isTaskSelect).length, bootstrapStatusQueries.length + 2, `bootstrap 除模板与统计列表外只做状态投影：${dumpTaskSelects(bootstrapCall.queries)}`)
  } finally {
    traced.close()
  }
})

test('bootstrap 统计口径保持不变', async () => {
  const traced = tracedDatabase()
  try {
    const now = new Date()
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0)
    const noon = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0)
    const tomorrowNoon = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 12, 0, 0, 0)
    createTask(traced.db, { title: 'overdue', typeCode: 'code_impl', priorityCode: 'p2', dueAt: new Date(start.getTime() - 3600000).toISOString() })
    createTask(traced.db, { title: 'today', typeCode: 'code_impl', priorityCode: 'p2', dueAt: noon.toISOString() })
    createTask(traced.db, { title: 'doing', typeCode: 'code_impl', priorityCode: 'p2', statusCode: 'doing', dueAt: tomorrowNoon.toISOString() })
    createTask(traced.db, { title: 'done', typeCode: 'code_impl', priorityCode: 'p2', statusCode: 'done', dueAt: noon.toISOString() })
    const routes = makeRoutes(traced.db)
    const bootstrap = await traced.recordAsync(() => invokeGet(routes, '/api/workbench/bootstrap'))
    assert.equal(bootstrap.result.status, 200)
    assert.deepEqual(bootstrap.result.body.stats, { overdue: 1, todayDue: 1, doing: 1, total: 4 })
    assert.equal(bootstrap.queries.filter(isTaskSelect).length, 2, `无计划 bootstrap 只读模板与列表：${dumpTaskSelects(bootstrap.queries)}`)
  } finally {
    traced.close()
  }
})

test('reportContext 复用已加载任务标题而不是逐事件 getTask', async () => {
  const traced = tracedDatabase()
  try {
    const now = new Date()
    const today = localDateString(now)
    const noonIso = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0).toISOString()
    const task = createTask(traced.db, { title: '复用标题任务', typeCode: 'code_impl', priorityCode: 'p2' }, 'user', noonIso)
    for (let index = 0; index < 4; index += 1) {
      appendEvent(traced.db, task.id, 'updated', { note: `event-${index}`, actor: 'user', at: noonIso })
    }
    const ghost = createTask(traced.db, { title: 'ghost', typeCode: 'code_impl', priorityCode: 'p2' }, 'user', noonIso)
    appendEvent(traced.db, ghost.id, 'updated', { note: 'ghost-event', actor: 'user', at: noonIso })
    traced.db.exec('PRAGMA foreign_keys = OFF')
    traced.db.prepare('DELETE FROM tasks WHERE id = ?').run(ghost.id)
    traced.db.exec('PRAGMA foreign_keys = ON')
    const routes = makeRoutes(traced.db)
    const contextCall = await traced.recordAsync(() => invokeGet(routes, `/api/workbench/reports/context?period_code=day&period_start=${today}`))
    assert.equal(contextCall.result.status, 200)
    const events = contextCall.result.body.context.events
    assert.equal(events.length, 7, '创建与更新事件都应在报告上下文中')
    const taskEvents = events.filter((event) => event.taskId === task.id)
    const ghostEvents = events.filter((event) => event.taskId === ghost.id)
    assert.equal(taskEvents.length, 5)
    assert.equal(taskEvents.every((event) => event.taskTitle === task.title), true)
    assert.equal(ghostEvents.length, 2)
    assert.equal(ghostEvents.every((event) => event.taskTitle === '(任务已删除)'), true)
    const taskSelects = contextCall.queries.filter(isTaskSelect)
    assert.equal(taskSelects.length, 2, `报告上下文只应读模板与全量列表，不应逐事件 getTask：${dumpTaskSelects(contextCall.queries)}`)
    assert.equal(contextCall.queries.filter(isAncestorSelect).length, 0)
  } finally {
    traced.close()
  }
})

test('重复模板扫描只读模板，生成实例时用模板自身的截止和工作区', () => {
  const traced = tracedDatabase()
  const { db } = traced
  try {
    const fields = { typeCode: 'code_impl', priorityCode: 'p2' }
    const parent = createTask(db, { ...fields, title: '父任务', dueAt: new Date(2026, 0, 1, 8).toISOString(), workspacePath: '/parent' })
    const template = { ...fields, parentId: parent.id, recurrenceCode: 'daily' }
    for (let i = 0; i < 20; i += 1) {
      createTask(db, { ...template, title: `未来模板 ${i}`, recurrenceRule: { startDate: '2030-01-01' } })
    }
    const scan = traced.record(() => ensureRecurringInstances(db, '2026-01-01'))
    assert.equal(scan.result, 0)
    assert.equal(scan.queries.filter(isTaskSelect).length, 1, '没有到期实例时只查一次模板')
    assert.equal(scan.queries.filter(isAncestorSelect).length, 0)

    const master = createTask(db, { ...template, title: '今日模板', recurrenceRule: { startDate: '2026-01-01' } })
    assert.equal(ensureRecurringInstances(db, '2026-01-01'), 1)
    assert.equal(ensureRecurringInstances(db, '2026-01-01'), 0)
    const [instance] = listTasks(db, { parentId: master.id })
    assert.equal(instance.recurrenceMasterId, master.id)
    assert.equal(instance.dueAt, new Date(2026, 0, 1, 18).toISOString())
    assert.equal(instance.workspacePath, null)
    assert.equal(getTask(db, instance.id).effectiveWorkspacePath, parent.workspacePath)
  } finally {
    traced.close()
  }
})

test('部分坏项保持计划可读，两条路由只投影有效 ID，原始快照不变', async () => {
  const traced = tracedDatabase()
  const { db } = traced
  try {
    const today = localDateString()
    const active = createTask(db, { title: '当前标题', typeCode: 'code_impl', priorityCode: 'p2' })
    saveDailyPlan(db, { planDate: today, items: [] })
    const raw = JSON.stringify([
      { taskId: active.id, title: '原标题', minutes: 45, effortDone: true },
      { minutes: 90 },
      { taskId: 'missing', minutes: -1 },
    ])
    db.prepare('UPDATE daily_plans SET items_json = ? WHERE plan_date = ?').run(raw, today)
    const routes = makeRoutes(db)
    const planCall = await traced.recordAsync(() => invokeGet(routes, `/api/workbench/plans?date=${today}`))
    const bootstrap = await invokeGet(routes, '/api/workbench/bootstrap')
    const { plan } = planCall.result.body
    assert.deepEqual(bootstrap.body.todayPlan, plan)
    assert.equal(plan.readable, true)
    assert.equal(plan.diagnostics.length, 2)
    assert.match(plan.diagnostics[0], /第 2 项缺 taskId/)
    assert.match(plan.diagnostics[1], /第 3 项.*minutes 非法/)
    assert.deepEqual(plan.items, [
      { taskId: active.id, order: 1, title: '原标题', note: '', minutes: 45, effortDone: true, taskStatusCode: 'todo', taskPriorityCode: 'p2' },
      { taskId: 'missing', order: 3, title: '', note: '', minutes: 30, effortDone: false, taskStatusCode: 'missing' },
    ])
    assert.deepEqual(planCall.queries.filter(isStatusProjectionSelect).flatMap((q) => q.args), [active.id, 'missing'])
    assert.equal(db.prepare('SELECT items_json FROM daily_plans WHERE plan_date = ?').get(today).items_json, raw)
  } finally {
    traced.close()
  }
})

test('报告按本地日左闭右开取最早 500 条事件，标题以当前任务为准', async () => {
  const traced = tracedDatabase()
  const { db } = traced
  try {
    const start = new Date(2026, 0, 1).getTime()
    const end = new Date(2026, 0, 2).toISOString()
    const at = (ms) => new Date(start + ms).toISOString()
    const task = createTask(db, { title: '原名', typeCode: 'code_impl', priorityCode: 'p2' }, 'user', at(-1))
    appendEvent(db, task.id, 'updated', { at: end })
    appendEvent(db, task.id, 'updated', { at: at(0) })
    updateTask(db, task.id, { title: '现名' }, 'user', end)
    const routes = makeRoutes(db)
    const report = () => invokeGet(routes, '/api/workbench/reports/context?period_code=day&period_start=2026-01-01')
    const first = await report()
    assert.deepEqual(first.body.context.events.map((e) => e.at), [at(0)])
    for (let i = 503; i > 0; i -= 1) {
      appendEvent(db, task.id, 'updated', { at: at(i) })
    }
    const { result, queries } = await traced.recordAsync(report)
    const { events } = result.body.context
    assert.deepEqual(events.map((e) => e.at), Array.from({ length: 500 }, (_, i) => at(i)))
    assert.ok(events.every((e) => e.taskTitle === '现名'))
    assert.equal(queries.filter(isTaskSelect).length, 2)
  } finally {
    traced.close()
  }
})
