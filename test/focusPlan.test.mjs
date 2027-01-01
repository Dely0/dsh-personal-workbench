import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup as render } from 'react-dom/server'
import { DayPanel } from '../lib/client/components/DayPanel.js'
import { CalendarView } from '../lib/client/views/CalendarView.js'
import { I18nProvider } from '../lib/client/i18n.js'
import { computeTodayCapacity } from '../lib/client/capacity.js'
import { PLAN_APPEARANCE_CSS, planRows } from '../lib/client/planAppearance.js'

const day = '2027-01-02'
const task = { id: 'a', title: 'Alpha', statusCode: 'doing', priorityCode: 'p1', typeCode: 'code_impl', parentId: null }
const item = { taskId: task.id, order: 1, title: 'Snapshot', minutes: 60, effortDone: false, note: 'First note' }
const plan = { planDate: day, summary: '', items: [item], sourceCode: 'manual' }
const props = {
  day, tab: 'plan', isToday: true, readOnly: false, extraTabsAvailable: true, tasks: [task],
  plan, planTree: [], unscheduledTree: [], overdueTree: [], doneTree: [], expanded: new Set(),
  dicts: [{ kind: 'priority', code: 'p1', name: '高' }, { kind: 'status', code: 'doing', name: '进行中' }],
  candidateRows: [], promptInfo: { truncated: false }, report: { subTab: 'day' },
  onOpen() {}, onSort() {}, onSavePlan() {}, onClearPlan() {}, onEffortChange() {}, onMinutesChange() {},
  onComplete() {}, onDefer() {}, onProgressChange() {},
}
const panel = (over = {}) => render(h(DayPanel, { ...props, ...over }))
const footer = html => html.split('class="wb-plan-footer"').at(-1).split('</div>')[0]
const totals = html => [...footer(html).matchAll(/<b>(\d+)<\/b> min/g)].map(([, n]) => Number(n))

test('跨日完成的祖先只作上下文，同日完成的祖先仍计入徽标', () => {
  const leaf = { ...task, completedAt: '2027-01-02T23:00:00', statusCode: 'done' }
  const parent = { ...leaf, id: 'p', completedAt: '2027-01-03T08:00:00' }
  const tree = child => [{ task: parent, children: [{ task: child, children: [] }] }]
  for (const focus of [false, true]) {
    const first = panel({ focus, doneTree: tree(leaf), doneContextIds: new Set(['p']) })
    const second = panel({ focus, day: '2027-01-03', doneTree: tree({ ...leaf, completedAt: parent.completedAt }), doneContextIds: new Set() })
    assert.match(first, /已完成<span class="count">1</)
    assert.match(second, /已完成<span class="count">2</)
  }
})

for (const locale of ['zh-CN', 'en-US']) {
  test(`周标题按 ${locale} 显示本地日期范围，跨年保留两个年份`, () => {
    for (const offset of [0, 7]) {
      const weekDays = Array.from({ length: 7 }, (_, i) => new Date(2026, 11, 28 + offset + i))
      const cursor = weekDays[0]
      const html = render(h(I18nProvider, { locale }, h(CalendarView, {
        calMode: 'week', weekDays, cursor, now: cursor, picked: cursor, tasks: [], dayPanelProps: props, day,
      })))
      const title = html.match(/class="wb-cal-period">([^<]+)/)[1]
      const formatter = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'short', day: 'numeric' })
      assert.equal(title, formatter.formatRange(cursor, weekDays[6]))
      if (offset === 0) assert.match(title, /2026.*2027/)
    }
  })
}

test('同一任务重复时，今日与日历页脚均只计第一条，保留原始行、快照和诊断', () => {
  const later = { ...item, order: 2, minutes: 90, title: 'Other snapshot', effortDone: true }
  for (const [items, expected] of [[[item, later], [60, 0, 60]], [[later, item], [90, 90, 0]]]) {
    const duplicate = { ...plan, items, diagnostics: ['Original warning'] }
    const before = structuredClone(duplicate)
    const ledger = computeTodayCapacity({ tasks: [task], plan: duplicate, dailyCapacityMinutes: 300,
      defaultEstimateMinutes: 30, includeOverdue: false, now: new Date(2027, 0, 2) })
    for (const over of [{}, { focus: true, planLedger: ledger }]) {
      const html = panel({ plan: duplicate, ...over })
      assert.deepEqual(totals(html), expected)
      assert.match(footer(html), /共 1 项/)
      assert.match(html, /Original warning/)
      assert.match(html, /重复/)
      assert.match(html, /Snapshot/)
      assert.match(html, /Other snapshot/)
      assert.equal((html.match(/class="wb-plan-minutes"/g) ?? []).length, 1, 'PATCH 按 taskId 只会改第一条')
      assert.deepEqual(duplicate, before)
    }
  }
})

test('重复行各有稳定键，行内入口只留在首条记录', () => {
  const rows = planRows([{ taskId: 'a' }, { taskId: 'a' }, { taskId: 'b' }])
  assert.deepEqual(rows.map((row) => row.duplicate), [false, true, false])
  assert.equal(new Set(rows.map((row) => row.key)).size, 3)
  const duplicate = { ...plan, items: [item, { ...item, order: 2, title: 'Second snapshot', minutes: 90 }] }
  const html = panel({ focus: true, plan: duplicate })
  assert.equal((html.match(/class="wb-plan-open"/g) ?? []).length, 1, '重复行不提供详情入口')
  assert.equal((html.match(/class="wb-plan-act done"/g) ?? []).length, 1, '重复行不提供完成任务入口')
  assert.equal((html.match(/class="wb-plan-minutes"/g) ?? []).length, 1, '重复行不能改投入分钟')
  assert.match(html, /wb-plan-dup/)
  assert.equal((html.match(/data-plan-row="view"/g) ?? []).length, 2, '新版只读行带布局标记')
})

test('新版使用独立的标题按钮打开任务，编辑、结束投入、完成、推迟和进度入口各自保留', () => {
  const classic = panel()
  const focus = panel({ focus: true })
  assert.match(classic, /<b>Snapshot<\/b>/)
  assert.doesNotMatch(classic, /wb-plan-open/)
  assert.match(focus, /<button type="button" class="wb-plan-open"[^>]*>Snapshot/)
  for (const html of [classic, focus]) {
    for (const text of ['First note', '今日投入结束', '完成任务', '推迟截止一天', '重新生成', '清除']) assert.ok(html.includes(text), text)
  }
  assert.match(footer(classic), />编辑</)
  assert.doesNotMatch(footer(classic), /手动编辑/)
  assert.doesNotMatch(classic, /data-plan-row="view"/)
  assert.match(focus, /data-plan-row="view"/)
  assert.match(footer(focus), /重新生成/)
  assert.match(footer(focus), /清除/)
  assert.doesNotMatch(footer(focus), /手动编辑|>编辑</, '新版编辑入口不在页脚')
  const head = focus.slice(focus.indexOf('<h4>'), focus.indexOf('</h4>'))
  assert.match(head, /手动编辑/)
  assert.match(head, /AI 调整/, '手动编辑与 AI 调整并列在头部')
  assert.ok(head.indexOf('手动编辑') < head.indexOf('AI 调整'))
  const ended = panel({ focus: true, plan: { ...plan, items: [{ ...item, effortDone: true }] } })
  assert.match(ended, /继续投入/)
  assert.match(ended, /25%.*50%.*75%/)
  assert.deepEqual(totals(ended), [60, 60, 0])
  const source = readFileSync(new URL('../src/client/components/PlanPanel.tsx', import.meta.url), 'utf8')
  assert.match(source, /className="wb-plan-open"[^>]*onClick=\{\(\) => onOpen\(task\)\}/)
  assert.equal((source.match(/\bonOpen\(/g) ?? []).length, 1, '标题只调用 onOpen(task)')
  assert.equal((source.match(/\bonComplete\(/g) ?? []).length, 1, '仅独立完成按钮调用 onComplete')
  assert.match(source, /editError !== null &&[\s\S]{0,400}?role="alert"[\s\S]{0,200}?\{editError\}/, '保存失败原因必须可见')
  assert.ok(source.includes('{!editing && headerTools}'), '编辑态隐藏 AI 重排入口')
  assert.match(PLAN_APPEARANCE_CSS, /\.wb-plan-open\b/)
  assert.match(PLAN_APPEARANCE_CSS, /\.wb-plan-open:focus-visible\b/, '标题按钮需要可见的键盘焦点')
  for (const token of ['--wb-danger', '--wb-warn', '--wb-ok', '--wb-ink-2']) assert.ok(PLAN_APPEARANCE_CSS.includes(`var(${token}`), token)
  assert.doesNotMatch(PLAN_APPEARANCE_CSS, /\.wb-plan-tag\s*\{[^}]*display\s*:\s*none/, '窄屏不隐藏全部优先级与状态')
  assert.match(PLAN_APPEARANCE_CSS, /\.wb-plan-edit-row\b/, '编辑行在窄屏可换行')
  assert.match(PLAN_APPEARANCE_CSS, /@media \(max-width: 420px\)/, '320 像素有独立兜底')
})

test('历史行和不可读计划保留提示且不提供无效的详情或写操作', () => {
  for (const [taskStatusCode, label] of [['missing', '任务不存在'], ['archived', '任务已归档']]) {
    const html = panel({ focus: true, tasks: [], plan: { ...plan, items: [{ ...item, taskStatusCode }] } })
    assert.ok(html.includes(label))
    assert.doesNotMatch(html, /wb-plan-open|wb-plan-act |class="wb-plan-minutes"/)
    assert.deepEqual(totals(html), [60, 0, 60])
  }
  const html = panel({ focus: true, plan: { ...plan, readable: false, diagnostics: ['Cannot parse'] } })
  assert.match(html, /role="alert".*Cannot parse/)
  assert.deepEqual(totals(html), [])
})
