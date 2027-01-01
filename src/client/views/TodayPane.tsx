/**
 * 今日与日历共享日期面板。经典版显示统计卡，新版把容量和计划放在首屏。
 * 两版始终复用同一个 DayPanel，避免切换时重置计划编辑。
 * ## 边界（为什么这样切）
 * - 视图**不发 HTTP**（模式 5）：`saveDailyCapacity` / `saveIncludeOverdue` 是**设置域**的写入，
 *   留在装配层，这里只注入 `onCapacityEditStart/Change/Commit/Cancel` 与 `onIncludeOverdueChange`。
 * - `onAddToPlan` 是**日期域**的 `addTaskToPlan`（唯一写入口 `POST /plans/:date/items`），
 *   容量条的"未排入"区与行内「排入今日」必须复用它，不许各写一份。
 * - `dayPanelProps` 是装配层拼好的整份日期面板 props（跨五域），本视图只负责「上面加两张卡 + 空态」，
 *   所以它整体透传而不是在这里重新拼。
 */
import { CapacityRulePanel, capacityAriaLabel } from '../components/CapacityRulePanel.js'
import { movedToAppearance } from '../components/AppearanceControls.js'
import { DayPanel, type DayPanelProps } from '../components/DayPanel.js'
import { Icon } from '../components/Icon.js'
import { CapacityLandscape } from '../components/CapacityLandscape.js'
import { DashboardInsights, formatPlannedTime, type DashboardInsightsProps } from '../components/DashboardInsights.js'
import type { CapacityLedger } from '../capacity.js'
import type { Bootstrap } from '../viewTypes.js'
import { useI18n } from '../i18n.js'

export type TodayPaneProps = {
  focus: boolean
  now: Date
  charts: Pick<DashboardInsightsProps, 'expanded' | 'onExpandedChange'>
  /** 今日统计（`bootstrap.stats`；首屏未加载时为 `undefined`，渲染 0）。 */
  stats: Bootstrap['stats'] | undefined
  capacity: CapacityLedger
  /** 行内编辑「可投入时长」的临时值（`null` = 只读展示）。 */
  capacityEdit: string | null
  dailyCapacityMinutes: number
  defaultEstimateMinutes: number
  includeOverdue: boolean
  capacityExpanded: boolean
  /** 点击「可投入」数字 → 进入行内编辑（初值由装配层按 settings 填）。 */
  onCapacityEditStart: () => void
  onCapacityEditChange: (value: string) => void
  /** 失焦 / 回车 → 提交（装配层负责校验并落库）。 */
  onCapacityEditCommit: () => void
  /** Esc → 放弃编辑。 */
  onCapacityEditCancel: () => void
  onIncludeOverdueChange: (next: boolean) => void
  onCapacityExpandedChange: (expanded: boolean) => void
  onAddToPlan: (taskId: string, minutes: number) => Promise<void>
  addingTaskId: string | null
  /** 装配层拼好的整份日期面板 props（不含空态，空态是今日视图独有的）。 */
  dayPanelProps: Omit<DayPanelProps, 'emptyPlanAction'>
  onQuickEntry: () => void
  onNewTask: () => void
}

export function TodayPane(props: TodayPaneProps): JSX.Element {
  const { focus = false, now, charts, dayPanelProps, capacity, stats, onNewTask, onQuickEntry } = props
  const { t, locale } = useI18n()
  return (
    <div className="wb-today" data-charts={focus && charts.expanded ? 'open' : 'closed'}>
      {focus ? (
        <div className="wb-today-heading">
          <h1>{t('今日工作台')}</h1>
          <time dateTime={dayPanelProps.day}>{new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', weekday: 'long' }).format(now)}</time>
        </div>
      ) : (
        <div className="wb-stats wb-stats-sticky">
          <div className="wb-stat"><b>{stats?.overdue ?? 0}</b><span>{t('逾期')}</span></div>
          <div className="wb-stat"><b>{stats?.todayDue ?? 0}</b><span>{t('今天到期')}</span></div>
          <div className="wb-stat"><b>{stats?.doing ?? 0}</b><span>{t('进行中')}</span></div>
          <div className="wb-stat"><b>{stats?.total ?? 0}</b><span>{t('总数')}</span></div>
        </div>
      )}
      <TodayCapacity {...props} />
      {focus && <DashboardInsights capacity={capacity} tasks={dayPanelProps.tasks} now={now}
        expanded={charts.expanded} onExpandedChange={charts.onExpandedChange} />}
      <div className="wb-today-tasks">
        <DayPanel {...dayPanelProps} focus={focus} planLedger={capacity}
          emptyPlanAction={(
            <div className="wb-empty" style={{ padding: '28px 18px' }}>
              <div style={{ marginBottom: 6, color: 'var(--dsw-alias-state-business-primary, #4f8ef7)' }}><Icon name="today" size={30} /></div>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>{t('今天没有需要关注的任务')}</div>
              <div style={{ fontSize: 12, opacity: .8, marginBottom: 12 }}>{t('可以快速录入一个新任务，或新建一个待办')}</div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
                <button className="wb-btn primary" onClick={onQuickEntry}>{t('快速录入')}</button>
                <button className="wb-btn" onClick={onNewTask}>{t('新建任务')}</button>
              </div>
            </div>
          )}
        />
      </div>
    </div>
  )
}

/** 布局切换只改外观。可投入时长的编辑、保存和取消由原设置域处理。 */
function TodayCapacity(props: TodayPaneProps): JSX.Element {
  const i18n = useI18n()
  const { t, count } = i18n
  const { focus, capacity, capacityEdit, dailyCapacityMinutes, defaultEstimateMinutes, includeOverdue,
    capacityExpanded, onCapacityEditStart, onCapacityEditChange, onCapacityEditCommit, onCapacityEditCancel,
    onIncludeOverdueChange, onCapacityExpandedChange, onAddToPlan, addingTaskId } = props
  const { readable, planned, plannedCount, free, over, byPriority } = capacity
  const difference = over ? planned - capacity.capacityMinutes : free
  const bands = ['p0', 'p1', 'p2', 'p3', 'unknown'] as const
  const labels = { p0: t('紧急'), p1: t('高'), p2: t('普通'), p3: t('低'), unknown: t('优先级未知') }
  return (
    <div className="wb-cap">
      <div className="wb-cap-head">
        {focus && <CapacityLandscape />}
        <h3>{focus && <Icon name="today" size={17} />}{t('今日容量')}</h3>
        {!readable ? (
          <div className="wb-cap-error" role="status">
            <strong>{t('今日容量不可计算')}</strong>
            <span>{capacity.reason ? t(capacity.reason) : t('计划内容无法解析，已保留原数据。')}</span>
          </div>
        ) : (
          <>
            {focus && <div className="wb-cap-balance" data-over={over}>
              {difference === 0 ? t('刚好排满') : <>
                {over ? t('超出') : t('剩余')} <strong>{formatPlannedTime(difference, i18n)}</strong>
              </>}
            </div>}
            <div className="wb-cap-meta">
              {focus && <span>{t('已排')} <b>{t('{n} 项', { n: count(plannedCount) })}</b></span>}
              <span>{focus ? t('计划') : t('已排')} <b>{focus ? formatPlannedTime(planned, i18n) : planned}</b>{!focus && ' min'}</span>
              <span>
                {t('可投入')}{' '}
                {capacityEdit === null
                  ? <button type="button" className="wb-cap-edit" title={t('点击修改每天可投入时长')} onClick={onCapacityEditStart}>
                      <b>{focus ? formatPlannedTime(dailyCapacityMinutes, i18n) : dailyCapacityMinutes}</b>
                      {focus && <Icon name="edit" size={14} />}
                    </button>
                  : <input autoFocus type="number" aria-label={t('每日可投入分钟数')} min={30} max={1440} step={30}
                      value={capacityEdit} onChange={(event) => onCapacityEditChange(event.target.value)}
                      onBlur={event => { if (!movedToAppearance(event.relatedTarget)) onCapacityEditCommit() }} onKeyDown={(event) => {
                        if (event.key === 'Enter') event.currentTarget.blur()
                        if (event.key === 'Escape') { event.stopPropagation(); onCapacityEditCancel() }
                      }} />}
                {(!focus || capacityEdit !== null) && ' min'}
              </span>
              {!focus && <span>{t('余')} <b>{free}</b> min</span>}
            </div>
          </>
        )}
      </div>
      {readable && !focus && <div className="wb-cap-bar" role="img" aria-label={capacityAriaLabel(capacity, t)}>
        {bands.map(code => {
          const value = byPriority[code] ?? 0
          return value > 0 ? <i key={code} className={code} style={{ width: `${value / capacity.total * 100}%` }}
            title={`${code === 'unknown' ? labels[code] : code} · ${value} min`} /> : null
        })}
        {free > 0 && <i className="free" style={{ width: `${free / capacity.total * 100}%` }} title={`${t('空闲')} · ${free} min`} />}
      </div>}
      <div className="wb-cap-legend" data-cap-expanded={capacityExpanded ? '1' : '0'}>
        {!focus && readable && <>
          {bands.map(code => code === 'unknown' && !byPriority.unknown ? null : (
            <span key={code} className="wb-cap-legend-item"><i style={{ background: `var(--wb-${code})` }} />{labels[code]} <b>{byPriority[code]}</b></span>
          ))}
          <span className="wb-cap-legend-item"><i style={{ background: 'color-mix(in srgb, var(--wb-ok) 36%, transparent)' }} />{t('空闲')} <b>{free}</b></span>
        </>}
        <CapacityRulePanel
          capacity={capacity}
          dailyCapacityMinutes={dailyCapacityMinutes}
          defaultEstimateMinutes={defaultEstimateMinutes}
          includeOverdue={includeOverdue}
          onIncludeOverdueChange={onIncludeOverdueChange}
          expanded={capacityExpanded}
          onExpandedChange={onCapacityExpandedChange}
          onAddToPlan={onAddToPlan}
          addingTaskId={addingTaskId}
          inlineToggle
        />
      </div>
    </div>
  )
}
