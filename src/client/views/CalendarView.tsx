/**
 * D17 / P4：**日历视图**（原 `src/client/index.tsx` 的 `{view === 'calendar' && …}` 块，逐字搬迁）。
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
import { DayPanel, type DayPanelProps } from '../components/DayPanel.js'
import { sameDay, startOfDay, localDateString } from '../format.js'
import { useI18n } from '../i18n.js'
import { isTaskDueOnDay } from '../taskFilterSort.js'
import type { Task } from '../viewTypes.js'

export type CalendarViewProps = {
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
  onMoveWeek: (delta: number) => void
  onMoveMonth: (delta: number) => void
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
  const { locale, t } = useI18n()
  const {
    calMode, cursor, now, picked, weekDays, monthGrid, tasks, dayPanelProps,
    onMoveWeek, onMoveMonth, onToday, onPick, onCalModeChange, onStartPlanAISession, readOnly, day,
  } = props
  const fullDateFormatter = new Intl.DateTimeFormat(locale, { dateStyle: 'full' })
  const weekdayFormatter = new Intl.DateTimeFormat(locale, { weekday: 'short' })
  const weekDateFormatter = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' })
  const monthFormatter = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'long' })
  const monthWeekdays = Array.from({ length: 7 }, (_, index) => weekdayFormatter.format(new Date(2024, 0, 1 + index)))
  const periodTitle = calMode === 'week'
    ? `${weekDateFormatter.format(weekDays[0])} – ${weekDateFormatter.format(weekDays[6])}, ${weekDays[0].getFullYear()}`
    : monthFormatter.format(cursor)
  const dateAriaLabel = (date: Date, taskCount: number): string => {
    const fullDate = fullDateFormatter.format(date)
    return taskCount > 0 ? t('{date}，{n} 个任务', { date: fullDate, n: taskCount }) : fullDate
  }

  return (
    <>
      <div className="wb-cal-nav">
        <button className="wb-btn wb-cal-arrow" aria-label={calMode === 'week' ? t('上一周') : t('上个月')} onClick={() => (calMode === 'week' ? onMoveWeek(-1) : onMoveMonth(-1))}>‹</button>
        <button className="wb-btn" onClick={onToday}>{t('今天')}</button>
        <button className="wb-btn wb-cal-arrow" aria-label={calMode === 'week' ? t('下一周') : t('下个月')} onClick={() => (calMode === 'week' ? onMoveWeek(1) : onMoveMonth(1))}>›</button>
        <h3 className="wb-cal-period">{periodTitle}</h3>
        <div className="wb-segmented wb-sub-segmented">
          <button className={`wb-seg ${calMode === 'week' ? 'on' : ''}`} aria-pressed={calMode === 'week'} onClick={() => onCalModeChange('week')}>{t('周')}</button>
          <button className={`wb-seg ${calMode === 'month' ? 'on' : ''}`} aria-pressed={calMode === 'month'} onClick={() => onCalModeChange('month')}>{t('月')}</button>
        </div>
      </div>

      {calMode === 'week' && (
        <div className="wb-week" role="group" aria-label={t('本周日期')}>
          {weekDays.map((d) => {
            const n = tasks.filter((t) => isTaskDueOnDay(t, d)).length
            return (
              <button
                key={localDateString(d)}
                type="button"
                className={`wb-day ${sameDay(d, now) ? 'today' : ''} ${sameDay(d, picked) ? 'selected' : ''}`}
                data-calendar-day={localDateString(d)}
                aria-label={dateAriaLabel(d, n)}
                aria-pressed={sameDay(d, picked)}
                aria-current={sameDay(d, now) ? 'date' : undefined}
                onClick={() => onPick(startOfDay(d))}
              >
                <div className="wb-day-head">
                  <span className="wb-day-weekday">{weekdayFormatter.format(d)}</span>
                  <span className="wb-day-date">{d.getMonth() + 1}/{d.getDate()}</span>
                </div>
                {n > 0 && <span className="wb-calendar-count" aria-hidden="true">{n}</span>}
              </button>
            )
          })}
        </div>
      )}
      {calMode === 'month' && (
        <>
        <div className="wb-month-weekdays" aria-hidden="true">
          {monthWeekdays.map((weekday, index) => <span key={`${index}-${weekday}`}>{weekday}</span>)}
        </div>
        <div className="wb-month" role="group" aria-label={t('本月日期')}>
          {monthGrid.map((d) => {
            const taskCount = tasks.filter((task) => isTaskDueOnDay(task, d)).length
            return (
              <button
                key={localDateString(d)}
                type="button"
                className={`wb-mday ${d.getMonth() !== cursor.getMonth() ? 'other' : ''} ${sameDay(d, now) ? 'today' : ''} ${sameDay(d, picked) ? 'selected' : ''}`}
                data-calendar-day={localDateString(d)}
                aria-label={dateAriaLabel(d, taskCount)}
                aria-pressed={sameDay(d, picked)}
                aria-current={sameDay(d, now) ? 'date' : undefined}
                onClick={() => onPick(startOfDay(d))}
              >
                <div className="wb-mday-date" style={{ fontSize: 12 }}>{d.getDate()}</div>
                {taskCount > 0 && <span className="wb-calendar-count" aria-hidden="true">{taskCount}</span>}
              </button>
            )
          })}
        </div>
        </>
      )}

      {/**
        * 日历选中某天 = **同一个** 日期面板（ADR0001 / D15）。
        * 页签（计划/已完成/报告）、计划面板、任务树、报告卡都来自它 ——
        * 原来的两份装配（口径还不一致）已经删掉。
        */}
      <DayPanel
        {...dayPanelProps}
        emptyPlanAction={readOnly ? undefined : (
          <>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>{day} {t('没有计划任务')}</div>
            <button className="wb-btn primary" style={{ marginTop: 8 }} onClick={() => onStartPlanAISession(day)}>{t('AI 智能排序')}</button>
          </>
        )}
      />
    </>
  )
}
