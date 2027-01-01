/**
 * **日历视图**。日格、到期清单采用同一份截止日期判据，已排条数与时长取自计划账本。
 *
 * 职责只有两件：① 周/月导航与格子（`weekDays` / `monthGrid` / 选中日高亮）；② 选中某天 = **同一个**
 * 日期面板（ADR 0001 / D15）。页签（计划/已完成/报告）、计划面板、任务树、报告卡都来自那一份装配 ——
 * 原来的两份装配（口径还不一致）已经删掉，本视图**不再自己拼一遍**。
 *
 * ## 边界
 * - 视图**不发 HTTP**（模式 5）：`onStartPlanAISession(day)` 是注入回调（`startAISession('plan', …)`
 *   属会话域，留在装配层）。
 * - 周的起点口径来自共享实现（`format.ts#startOfWeek`，**周一**为首日），本视图不自己算。
 * - `calMode` / `cursor` / `picked` 都是**日期域 state**（`useDayWorkspace`），这里只读写注入的动作。
 */
import { useEffect, useMemo, useRef } from 'react'
import { formatPlannedTime } from '../components/DashboardInsights.js'
import { DayPanel, type DayPanelProps } from '../components/DayPanel.js'
import { Icon } from '../components/Icon.js'
import { sameDay, startOfDay, localDateString } from '../format.js'
import { useI18n } from '../i18n.js'
import { planSummary } from '../planAppearance.js'
import { isTaskDueOnDay } from '../taskFilterSort.js'
import type { Task } from '../viewTypes.js'

export type CalendarViewProps = {
  focus?: boolean
  calMode: 'week' | 'month'
  cursor: Date
  /** 渲染期的"现在"（今日高亮与"今天"按钮用）。 */
  now: Date
  /** 选中日（周格/月格高亮）。 */
  picked: Date
  weekDays: Date[]
  monthGrid: Date[]
  tasks: Task[]
  /** 装配层拼好的整份日期面板 props（不含空态，空态是日历视图独有的）。 */
  dayPanelProps: Omit<DayPanelProps, 'emptyPlanAction'>
  onMove: (delta: number) => void
  /** 「今天」按钮：周视图回到本周、月视图回到本月。 */
  onToday: () => void
  onPick: (date: Date) => void
  onCalModeChange: (mode: 'week' | 'month') => void
  /** 空态里的「AI 智能排序」（发起会话属会话域，走注入回调）。 */
  onStartPlanAISession: (day: string) => void
  /** 该日是否过去日期（过去日期给不出空态动作）。 */
  readOnly: boolean
  /** 当前面板日期键（空态文案用）。 */
  day: string
}

export function CalendarView(props: CalendarViewProps): JSX.Element {
  const i18n = useI18n()
  const { count, locale, t } = i18n
  const {
    focus = false, calMode, cursor, now, picked, weekDays, monthGrid, tasks, dayPanelProps,
    onMove, onToday, onPick, onCalModeChange, onStartPlanAISession, readOnly, day,
  } = props
  const fullDateFormatter = new Intl.DateTimeFormat(locale, { dateStyle: 'full' })
  const weekdayFormatter = new Intl.DateTimeFormat(locale, { weekday: 'short' })
  const weekDateFormatter = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'short', day: 'numeric' })
  const monthFormatter = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'long' })
  const monthWeekdays = Array.from({ length: 7 }, (_, index) => weekdayFormatter.format(new Date(2024, 0, 1 + index)))
  const periodTitle = calMode === 'week'
    ? weekDateFormatter.formatRange(weekDays[0], weekDays[6])
    : monthFormatter.format(cursor)
  const dateAriaLabel = (date: Date, taskCount: number): string => {
    const fullDate = fullDateFormatter.format(date)
    if (focus) return t('{date}，{n} 项到期', { date: fullDate, n: count(taskCount) })
    return taskCount > 0 ? t('{date}，{n} 个任务', { date: fullDate, n: taskCount }) : fullDate
  }

  const month = calMode === 'month'
  const dates = month ? monthGrid : weekDays
  const dueOn = (date: Date) => tasks.filter((task) => isTaskDueOnDay(task, date))
  // 日格与清单共用同一批到期任务。经典版允许仅翻页浏览，暂不改变详情。
  const due = focus ? dueOn(picked) : []
  const heading = useRef<HTMLHeadingElement>(null)
  // 仅点击日期或「今天」后揭示标题，日历初次挂载、刷新计划或切换布局时不抢滚动位置。
  const revealDay = useRef(false)
  useEffect(() => {
    if (!revealDay.current) return
    revealDay.current = false
    heading.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  })
  const pickDate = (date: Date) => {
    revealDay.current = focus
    onPick(startOfDay(date))
  }
  const goToday = () => {
    revealDay.current = focus
    onToday()
  }
  const plan = dayPanelProps.plan
  const ledger = useMemo(() => focus && plan ? planSummary(plan).ledger : undefined, [focus, plan])
  const planTitle = ledger?.readable
    ? `${t('当日计划')} · ${t('{n} 项', { n: count(ledger.plannedCount) })} · ${formatPlannedTime(ledger.planned, i18n)}`
    : t('当日计划')
  const picker = (
    <div className={focus ? 'wb-calendar-picker' : undefined}>
      <div className="wb-cal-nav">
        <button type="button" className="wb-btn wb-cal-arrow" aria-label={calMode === 'week' ? t('上一周') : t('上个月')} onClick={() => onMove(-1)}>‹</button>
        <button type="button" className="wb-btn" onClick={goToday}>{t('今天')}</button>
        <button type="button" className="wb-btn wb-cal-arrow" aria-label={calMode === 'week' ? t('下一周') : t('下个月')} onClick={() => onMove(1)}>›</button>
        <h3 className="wb-cal-period">{periodTitle}</h3>
        <div className="wb-segmented wb-sub-segmented">
          <button type="button" className={`wb-seg ${calMode === 'week' ? 'on' : ''}`} aria-pressed={calMode === 'week'} onClick={() => onCalModeChange('week')}>{t('周')}</button>
          <button type="button" className={`wb-seg ${calMode === 'month' ? 'on' : ''}`} aria-pressed={calMode === 'month'} onClick={() => onCalModeChange('month')}>{t('月')}</button>
        </div>
      </div>
      {month && (
        <div className="wb-month-weekdays" aria-hidden="true">
          {monthWeekdays.map((weekday, index) => <span key={`${index}-${weekday}`}>{weekday}</span>)}
        </div>
      )}
      <div className={month ? 'wb-month' : 'wb-week'} role="group" aria-label={month ? t('本月日期') : t('本周日期')}>
        {dates.map((d) => {
          const selected = sameDay(d, picked)
          const today = sameDay(d, now)
          const cell = month ? `wb-mday ${d.getMonth() !== cursor.getMonth() ? 'other' : ''}` : 'wb-day'
          const n = (focus && selected ? due : dueOn(d)).length
          return (
            <button
              key={localDateString(d)}
              type="button"
              className={`${cell} ${today ? 'today' : ''} ${selected ? 'selected' : ''}`}
              data-calendar-day={localDateString(d)}
              aria-label={dateAriaLabel(d, n)}
              aria-pressed={selected}
              aria-current={today ? 'date' : undefined}
              onClick={() => pickDate(d)}
            >
              {month ? (
                <div className="wb-mday-date" style={focus ? undefined : { fontSize: 12 }}>{d.getDate()}</div>
              ) : (
                <div className="wb-day-head">
                  <span className="wb-day-weekday">{focus && today ? t('今天') : weekdayFormatter.format(d)}</span>
                  <span className="wb-day-date">{focus ? d.getDate() : `${d.getMonth() + 1}/${d.getDate()}`}</span>
                </div>
              )}
              {n > 0 && (
                <span className="wb-calendar-count" aria-hidden="true"
                  data-label={focus ? t('{n} 项到期', { n: '' }).trim() : undefined}>
                  {n}
                </span>
              )}
            </button>
          )
        })}
      </div>
      {focus && <p className="wb-calendar-hint">{t('日号下的数字为到期任务数，含已完成任务。')}</p>}
    </div>
  )

  return (
    <div className={focus ? 'wb-calendar-focus' : undefined} data-period={focus ? calMode : undefined}>
      {focus && <h1>{t('日历')}</h1>}
      <div className={focus ? 'wb-calendar-layout' : undefined}>
        {picker}
        <div className={focus ? 'wb-calendar-day' : undefined}>
          {focus && (
            <h2 className="wb-calendar-selected" ref={heading} aria-live="polite">
              <Icon name="calendar" />
              <time dateTime={day}>{fullDateFormatter.format(picked)}</time>
              {dayPanelProps.isToday && <span>{t('今天')}</span>}
            </h2>
          )}
          <DayPanel
            {...dayPanelProps}
            focus={focus}
            planTitle={focus ? planTitle : undefined}
            renderPlan={(content) => (
              <div className={focus ? 'wb-calendar-agenda' : undefined}>
                <div className={focus ? 'wb-calendar-plan' : undefined} data-calendar={focus ? 'plan' : undefined}>
                  {focus && !plan ? (
                    <div className="wb-card wb-calendar-empty-plan">
                      <h4>{planTitle}</h4>
                      <p>{t('{day} 没有计划任务', { day })}</p>
                      {content}
                    </div>
                  ) : content}
                </div>
                {focus && <CalendarDueList tasks={due} dicts={dayPanelProps.dicts} onOpen={dayPanelProps.onOpen} />}
              </div>
            )}
            emptyPlanAction={focus ? t('这天没有相关任务') : readOnly ? undefined : (
              <>
                <div style={{ fontWeight: 600, marginBottom: 4 }}>{t('{day} 没有计划任务', { day })}</div>
                <button type="button" className="wb-btn primary" style={{ marginTop: 8 }} onClick={() => onStartPlanAISession(day)}>{t('AI 智能排序')}</button>
              </>
            )}
          />
        </div>
      </div>
    </div>
  )
}

function CalendarDueList({ tasks, dicts, onOpen }: Pick<DayPanelProps, 'tasks' | 'dicts' | 'onOpen'>): JSX.Element {
  const { t, count } = useI18n()
  const name = (kind: string, code: string) => dicts.find((entry) => entry.kind === kind && entry.code === code)?.name ?? code
  return (
    <section className="wb-calendar-due" data-calendar="due" aria-label={t('当日到期')}>
      <h3>{t('当日到期')}<span>{t('{n} 项', { n: count(tasks.length) })}</span></h3>
      {tasks.length === 0 && <p>{t('这天没有到期任务')}</p>}
      {tasks.map((task) => (
        <button type="button" key={task.id} data-task-id={task.id} data-priority={task.priorityCode}
          title={`${t('打开任务详情')} · ${task.title}`} onClick={() => onOpen(task)}>
          <span>
            <strong>{task.title}</strong>
            <small>{name('type', task.typeCode)} · {name('status', task.statusCode)}</small>
          </span>
          <small>{name('priority', task.priorityCode)}</small>
          <Icon name="chevron" />
        </button>
      ))}
    </section>
  )
}
