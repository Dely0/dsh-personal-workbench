import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { TodayPane } from '../lib/client/views/TodayPane.js'
import { computeTodayCapacity } from '../lib/client/capacity.js'
import { I18nProvider } from '../lib/client/i18n.js'
import { WORKBENCH_CSS } from '../lib/client/styles.js'

const now = new Date(2026, 11, 31, 12)
function render(focus, plan, expanded = true, locale = 'zh-CN') {
  const tasks = [{ id: 'outside', statusCode: 'doing', priorityCode: 'p1', title: 'outside', parentId: null }]
  const capacity = computeTodayCapacity({ tasks, now, plan, dailyCapacityMinutes: 300, defaultEstimateMinutes: 30, includeOverdue: false })
  const dayPanelProps = { day: '2026-12-31', isToday: true, extraTabsAvailable: true, tab: 'plan', plan, tasks, dicts: [],
    planTree: [], overdueTree: [], unscheduledTree: [], doneTree: [], expanded: new Set(), candidateRows: [],
    promptInfo: { truncated: false }, report: { subTab: 'day' }, onSort() {}, onOpen() {} }
  return renderToStaticMarkup(h(I18nProvider, { locale }, h(TodayPane, {
    focus, now, charts: { expanded, onExpandedChange() {} }, dayPanelProps, capacity, capacityEdit: null,
    dailyCapacityMinutes: 300, defaultEstimateMinutes: 30, capacityExpanded: true, includeOverdue: false,
    onAddToPlan() {}, onIncludeOverdueChange() {}, onCapacityExpandedChange() {},
  })))
}
const plan = { planDate: '2026-12-31', items: [{ taskId: 'ghost', title: 'Snapshot', order: 1, minutes: 360, taskStatusCode: 'missing' }] }
for (const focus of [false, true]) {
  test(`损坏计划不显示空闲、空账本或一键排入候选，保留规则和失败说明（新版 ${focus}）`, () => {
    const html = render(focus, { ...plan, items: [], readable: false, diagnostics: ['无法解析原始记录'] })
    assert.match(html, /今日容量不可计算/)
    assert.match(html, /无法解析原始记录/)
    assert.match(html, /wb-cap-rules/)
    assert.doesNotMatch(html, /wb-cap-bar|wb-cap-legend-item|wb-cap-audit|wb-cap-unscheduled|wb-chart-track|wb-chart-ring|wb-cap-switch/)
    assert.equal(html.includes('wb-chart-trend'), focus)
  })
  test(`未知项在账本、图例和读屏中可识别（新版 ${focus}）`, () => {
    const html = render(focus, plan)
    assert.match(html, /优先级未知 360 分钟/)
    assert.match(html, /class="p">优先级未知</)
    assert.ok(!html.includes('UNKNOWN'))
    assert.equal((html.match(/data-day-tabs/g) ?? []).length, 1)
    if (focus) {
      assert.match(html, /超出/)
      assert.match(html, /wb-chart-ring/)
    } else assert.match(html, /class="unknown"/)
  })
}
test('新版图表只在展开时统计，空计划不显示假分布，宿主样式包含主题与控件', () => {
  assert.doesNotMatch(render(true, null, false), /wb-chart-card|wb-chart-trend/)
  assert.match(render(true, null), /暂无计划投入/)
  assert.match(render(true, null, true, 'en-US'), /Today/)
  for (const marker of ['.wb-skin-panel', '.wb-chart-card', '.wb-plan-open', '--wb-unknown', 'wb-today / inline-size']) assert.ok(WORKBENCH_CSS.includes(marker), marker)
})
