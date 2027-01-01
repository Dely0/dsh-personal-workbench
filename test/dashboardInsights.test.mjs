import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { CAPACITY_FIXTURE, CAPACITY_NOW, CAPACITY_PLAN_A } from './fixtures/capacityFixture.mjs'
import { computeTodayCapacity } from '../lib/client/capacity.js'
import { dashboardCapacity, dashboardTrend } from '../lib/client/dashboardModel.js'
import { DashboardInsights } from '../lib/client/components/DashboardInsights.js'
import { I18nProvider } from '../lib/client/i18n.js'
import { DASHBOARD_CSS } from '../lib/client/dashboardStyles.js'

const ledger = (items, capacityMinutes = 300, readable = true) => computeTodayCapacity({
  ...CAPACITY_FIXTURE, includeOverdue: false, dailyCapacityMinutes: capacityMinutes,
  plan: { items, readable },
})
const item = (taskId, minutes, effortDone = false) => ({ taskId, minutes, order: 1, effortDone })
const render = (capacity, props = {}, locale = 'zh-CN') => renderToStaticMarkup(
  h(I18nProvider, { locale }, h(DashboardInsights, {
    capacity, now: CAPACITY_NOW, tasks: [], expanded: true, onExpandedChange() {}, ...props,
  })),
)

test('按账本已排与可投入绘制横柱，结束投入、任务估时和清单上下文都不改变比例', () => {
  const tasks = Array.from({ length: 13 }, (_, i) => ({ ...CAPACITY_FIXTURE.tasks[1], id: `p${i}` }))
  const items = tasks.map(({ id }, i) => ({ ...item(id, i === 0 ? 60 : 105), order: i + 1 }))
  const snapshot = () => computeTodayCapacity({
    ...CAPACITY_FIXTURE, tasks, includeOverdue: false, plan: { items },
  })
  const before = dashboardCapacity(snapshot())
  items[0].effortDone = true
  const ended = snapshot()
  assert.equal(ended.remainingMinutes, 1260)
  assert.deepEqual(dashboardCapacity(ended), before)
  assert.equal(before.plannedCount, 13)
  assert.deepEqual(before.bars.map(b => b.minutes), [1320, 300])
  assert.deepEqual(before.bars.map(b => b.percent), [100, 300 / 1320 * 100])
  assert.deepEqual(before.priorities.map(p => p.minutes), [0, 1320, 0, 0])
  assert.equal(before.priorities[1].length, 100)
  const html = render(ended, { tasks })
  assert.match(html, /1,320 分/)
  assert.match(html, /22 小时/)
  assert.match(html, /5 小时/)
  assert.match(html, /共 0 项/)
})

test('计划小于容量时，环图只看已排分钟，按四档顺序和完整占比定位，分隔缝不累积', () => {
  const plan = ledger(CAPACITY_PLAN_A, 480)
  const result = dashboardCapacity(plan)
  assert.deepEqual(result.bars.map(b => b.percent), [75, 100])
  assert.deepEqual(result.priorities.map(p => p.minutes), [90, 120, 120, 30])
  let offset = 0
  for (const { minutes, start, length } of result.priorities) {
    const share = minutes / 360 * 100
    assert.equal(start, offset)
    assert.equal(length, share - 0.9)
    offset += share
  }
  const html = render(plan)
  assert.equal((html.match(/stroke-dashoffset=/g) ?? []).length, 4)
  assert.match(html, /stroke-dasharray="24.1 75.9"/)
  assert.match(html, /stroke-dashoffset="-25"/)
  assert.match(html, /width:75%/)
  assert.doesNotMatch(html, /优先级未知/)
})

test('重复项只取首次快照，找不到优先级的历史投入单列并画入环图', () => {
  const plan = ledger([item('S1', 60), item('S1', 90, true), item('missing', 20)])
  const model = dashboardCapacity(plan)
  assert.equal(model.plannedCount, 2)
  assert.equal(model.bars[0].minutes, 80)
  assert.deepEqual(model.priorities.map(p => p.minutes), [60, 0, 0, 0, 20])
  assert.equal(model.priorities[4].start, 75)
  const html = render(plan)
  assert.match(html, /优先级未知/)
  assert.match(html, /stroke="var\(--wb-unknown\)"/)
  assert.match(html, /20 分/)
})

test('一分钟保留真实比例，0 分钟不画弧段，空容量分母安全', () => {
  const tiny = ledger([item('S2', 1320), item('S4', 1)])
  const slice = dashboardCapacity(tiny).priorities[2]
  assert.equal(slice.start, 1320 / 1321 * 100)
  assert.ok(Math.abs(slice.length - 0.85 * 100 / 1321) < 1e-12)
  const html = render(tiny)
  assert.equal((html.match(/stroke-dashoffset=/g) ?? []).length, 2)
  assert.match(html, /22 小时 1 分钟/)
  const single = ledger([item('S1', 1)], 1440)
  assert.ok(render(single).includes(`width:${1 / 1440 * 100}%`))
  assert.match(render(single), /stroke-dasharray="100 0"/)
  assert.deepEqual(dashboardCapacity(ledger([], 0)).bars.map(b => b.percent), [0, 0])
})

test('空计划显示零投入，损坏计划隐藏两张图的数字，完成趋势可独立查看', () => {
  const empty = render(ledger([]))
  assert.match(empty, /暂无计划投入/)
  assert.match(empty, /0 分钟/)
  assert.match(empty, /5 小时/)
  assert.match(empty, /width:0%/)
  assert.doesNotMatch(empty, /stroke-dashoffset|NaN|Infinity/)
  const bad = ledger([], 300, false)
  assert.equal(dashboardCapacity(bad), null)
  const error = render(bad, { tasks: [{ completedAt: CAPACITY_NOW.toISOString() }] })
  assert.match(error, /计划不可读，无法统计/)
  assert.doesNotMatch(error, /暂无计划投入|0 分钟|5 小时|wb-chart-track|stroke-dashoffset/)
  assert.match(error, /共 1 项/)
  assert.match(error, /<polyline/)
})

test('含今天的七个本地日按 completedAt 归属，父任务按自己的完成日计数', () => {
  const now = new Date(2027, 0, 3, 9)
  const iso = (...args) => new Date(2027, 0, ...args).toISOString()
  const tasks = [
    { id: 'before', completedAt: iso(-4, 23, 59, 59, 999) },
    { id: 'first', completedAt: iso(-3) },
    { id: 'year', completedAt: iso(1) },
    { id: 'a', parentId: 'parent', completedAt: iso(2, 23) },
    { id: 'b', parentId: 'parent', completedAt: iso(3, 8) },
    { id: 'parent', completedAt: iso(3, 8) },
    { id: 'end', completedAt: iso(3, 23, 59, 59, 999) },
    { id: 'next', completedAt: iso(4) },
    { id: 'invalid', completedAt: 'bad-time', statusCode: 'done' },
    { id: 'missing', completedAt: null, statusCode: 'done', updatedAt: iso(1) },
  ]
  const { days, total } = dashboardTrend(tasks, now)
  assert.deepEqual(days.map(d => d.key), ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'])
  assert.deepEqual(days.map(d => d.count), [1, 0, 0, 0, 1, 1, 3])
  assert.equal(total, 6)
  const html = render(ledger([]), { now, tasks })
  assert.match(html, /共 6 项/)
  assert.match(html, /points="16,98 64,112 112,112 160,112 208,98 256,98 304,70"/)
  for (const day of days) assert.ok(html.includes(`dateTime="${day.key}"`))
  assert.ok(html.includes('>12/28<') && html.includes('>1/1<') && html.includes('>今天<'))
})

test('纽约夏令时切换日分别有 23 和 25 小时，起止和两个同名 01:30 均落在正确日期', () => {
  const saved = process.env.TZ
  try {
    process.env.TZ = 'America/New_York'
    for (const [month, day, hours] of [[2, 8, 23], [10, 1, 25]]) {
      const at = delta => new Date(2026, month, day + delta)
      const start = at(0).getTime()
      const end = at(1).getTime()
      assert.equal((end - start) / 3600000, hours)
      const ticks = [start - 1, start, start + 90 * 60000, start + 150 * 60000, end - 1, end]
      const tasks = ticks.map((ms, id) => ({ id: String(id), completedAt: new Date(ms).toISOString() }))
      assert.deepEqual(dashboardTrend(tasks, at(5)).days.map(d => d.count), [1, 4, 1, 0, 0, 0, 0])
      assert.deepEqual(dashboardTrend(tasks, at(0)).days.map(d => d.count), [0, 0, 0, 0, 0, 1, 4])
    }
  } finally {
    if (saved === undefined) delete process.env.TZ
    else process.env.TZ = saved
  }
})

test('无完成时七点均在基线，高峰超出样稿量程则整条折线等比缩放', () => {
  const flat = dashboardTrend([], CAPACITY_NOW)
  assert.equal(flat.days.length, 7)
  assert.ok(flat.days.every(d => d.y === 112 && d.count === 0))
  const peak = Array.from({ length: 84 }, (_, n) => ({
    id: String(n), completedAt: new Date(2026, 8, n < 28 ? 29 : 30).toISOString(),
  }))
  const { days } = dashboardTrend(peak, CAPACITY_NOW)
  assert.equal(days[6].y, 28)
  assert.equal(days[5].y, 70)
})

test('受控按钮与图表关联，收起后不留图形或数字表，展开时读屏可访问三个表格', () => {
  const plan = ledger(CAPACITY_PLAN_A)
  for (const expanded of [true, false]) {
    const html = render(plan, { expanded })
    assert.ok(html.includes(`aria-expanded="${expanded}"`))
    assert.ok(html.includes(expanded ? '收起图表' : '展开图表'))
    const id = html.match(/aria-controls="([^"]+)"/)[1]
    assert.ok(html.includes(`id="${id}"`))
    assert.equal((html.match(/<table /g) ?? []).length, expanded ? 3 : 0)
    assert.equal((html.match(/<polyline/g) ?? []).length, expanded ? 1 : 0)
    assert.equal(html.includes('hidden=""'), !expanded)
  }
  const html = render(plan)
  for (const title of ['优先级分布', '计划与容量', '近 7 日完成趋势']) {
    assert.ok(html.includes(`aria-label="${title}"`))
  }
  assert.equal((html.match(/<time /g) ?? []).length, 7)
  const pair = renderToStaticMarkup(h('main', null, ...[1, 2].map(key => h(DashboardInsights, {
    key, capacity: plan, now: CAPACITY_NOW, tasks: [], expanded: true, onExpandedChange() {},
  }))))
  const gradients = [...pair.matchAll(/<linearGradient id="([^"]+)"/g)].map(m => m[1])
  assert.equal(new Set(gradients).size, 2)
  for (const id of gradients) assert.ok(pair.includes(`url(#${id})`))
})

test('英文常规、空态与不可计算均不漏出中文，数字按语言格式化', () => {
  for (const plan of [ledger([item('S1', 1200), item('missing', 25)]), ledger([]), ledger([], 300, false)]) {
    const html = render(plan, {}, 'en-US')
    assert.doesNotMatch(html, /\p{Script=Han}|\{[nh]\}/u)
    assert.match(html, /Today/)
    if (plan.planned) assert.match(html, /1,200/)
  }
})

test('图表只消费账本与任务快照，模型独立于 React、DOM 和当前时钟，配色跟随令牌', () => {
  const source = file => readFileSync(new URL(`../src/client/${file}`, import.meta.url), 'utf8')
  const model = source('dashboardModel.ts')
  const view = source('components/DashboardInsights.tsx')
  assert.doesNotMatch(model, /from ['"]react|\bdocument\b|\bwindow\b|new Date\(\)|Date\.now\(/)
  assert.doesNotMatch(model + view, /estimatedMinutes|plannedItems|remainingMinutes|localStorage|\bfetch\(/)
  assert.doesNotMatch(view, /completedAt|byPriority|capacityMinutes/)
  for (const token of ['series', 'capacity', 'sunk', 'ink-1', 'surface']) {
    assert.ok((DASHBOARD_CSS + view).includes(`var(--wb-${token})`))
  }
  assert.match(DASHBOARD_CSS, /@container/)
  assert.doesNotMatch(DASHBOARD_CSS, /#[0-9a-f]{3,8}\b/i)
})
