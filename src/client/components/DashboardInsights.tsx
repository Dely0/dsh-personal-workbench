import { Fragment, useId, useMemo, type ReactNode } from 'react'
import { capacityTodayKey, type CapacityLedger } from '../capacity.js'
import { dashboardCapacity, dashboardTrend } from '../dashboardModel.js'
import { useI18n, type I18n } from '../i18n.js'
import type { Task } from '../viewTypes.js'

export interface DashboardInsightsProps {
  capacity: CapacityLedger
  tasks: readonly Task[]
  now: Date
  expanded: boolean
  onExpandedChange: (value: boolean) => void
}

type Plan = NonNullable<ReturnType<typeof dashboardCapacity>>

function ChartIcon({ name }: { name: 'chart' | 'warning' | 'info' }): JSX.Element {
  return (
    <svg className="wb-chart-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {name === 'chart' && <path d="M3 3v17h18M8 15v-4m5 4V5m5 10V8" />}
      {name === 'warning' && <path d="M10 5 2 19q-1 2 2 2h16q3 0 2-2L14 5q-2-4-4 0ZM12 10v4m0 3v.2" />}
      {name === 'info' && <><circle cx="12" cy="12" r="9" /><path d="M12 11v5m0-9v.5" /></>}
    </svg>
  )
}

function Chart({ title, hint, children }: { title: string; hint: ReactNode; children: ReactNode }): JSX.Element {
  return (
    <section className="wb-chart-card">
      <div className="wb-chart-head"><h2>{title}</h2><span>{hint}</span></div>
      {children}
    </section>
  )
}

function EmptyChart({ unreadable = false }: { unreadable?: boolean }): JSX.Element {
  const { t } = useI18n()
  return (
    <div className="wb-chart-empty">
      <ChartIcon name={unreadable ? 'warning' : 'chart'} />
      {unreadable ? t('计划不可读，无法统计') : t('暂无计划投入')}
    </div>
  )
}

function PriorityRing({ plan }: { plan: Plan }): JSX.Element {
  const { t, count } = useI18n()
  if (!plan.priorities.length) return <EmptyChart />
  const labels = { p0: t('紧急'), p1: t('高'), p2: t('普通'), p3: t('低'), unknown: t('优先级未知') }
  const rows = plan.priorities.map(row => ({ ...row, color: `var(--wb-${row.band})` }))
  return (
    <div className="wb-chart-priorities">
      <div className="wb-chart-ring">
        <svg viewBox="0 0 120 120" role="img" aria-label={t('优先级分布')} strokeWidth="13" fill="none">
          <circle cx="60" cy="60" r="50" stroke="var(--wb-sunk)" />
          {rows.map(({ band, start, length, color }) => length > 0 && (
            <circle key={band} cx="60" cy="60" r="50" stroke={color} pathLength="100"
              strokeDasharray={`${length} ${100 - length}`} strokeDashoffset={-start} />
          ))}
        </svg>
        <div className="wb-chart-center"><b>{count(plan.plannedCount)}</b><span>{t('已排任务')}</span></div>
      </div>
      <table className="wb-chart-legend" aria-label={t('优先级分布')}>
        <tbody>
          {rows.map(({ band, minutes, color }) => (
            <tr key={band}>
              <th scope="row"><span><i style={{ background: color }} />{labels[band]}</span></th>
              <td><b>{t('{n} 分', { n: count(minutes) })}</b></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function formatPlannedTime(minutes: number, { t, count }: I18n): string {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return [
    hours ? t('{h} 小时', { h: count(hours) }) : '',
    rest || !hours ? t('{n} 分钟', { n: count(rest) }) : '',
  ].filter(Boolean).join(' ')
}

function CapacityBars({ plan }: { plan: Plan }): JSX.Element {
  const i18n = useI18n()
  const { t, count } = i18n
  return (
    <table className="wb-chart-bars" aria-label={t('计划与容量')}>
      <tbody>
        {plan.bars.map(({ kind, minutes, percent }) => (
          <Fragment key={kind}>
            <tr>
              <th scope="row">{kind === 'planned' ? t('计划投入') : t('可投入')}</th>
              <td><b title={t('{n} 分钟', { n: count(minutes) })}>{formatPlannedTime(minutes, i18n)}</b></td>
            </tr>
            <tr aria-hidden="true">
              <td colSpan={2}>
                <div className="wb-chart-track" data-kind={kind}><i style={{ width: `${percent}%` }} /></div>
              </td>
            </tr>
          </Fragment>
        ))}
      </tbody>
    </table>
  )
}

function CompletionTrend({ tasks, now }: Pick<DashboardInsightsProps, 'tasks' | 'now'>): JSX.Element {
  const { t, count, locale } = useI18n()
  const gradient = useId()
  // 装配层每帧传入新的 Date，同一自然日只在任务快照变化时重新归组。
  const { days, total } = useMemo(() => dashboardTrend(tasks, now), [tasks, capacityTodayKey(now)])
  const dates = useMemo(() => ({
    full: new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }),
    short: new Intl.DateTimeFormat(locale, { month: 'numeric', day: 'numeric' }),
  }), [locale])
  const title = t('近 7 日完成趋势')
  const points = days.map(({ x, y }) => `${x},${y}`).join(' ')
  const rows = days.map(day => ({ ...day, value: count(day.count) }))
  return (
    <Chart title={title} hint={<b>{t('共 {n} 项', { n: count(total) })}</b>}>
      <svg className="wb-chart-trend" viewBox="0 0 320 141" role="img" aria-label={title}>
        <defs>
          <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="var(--wb-series)" stopOpacity=".19" />
            <stop offset="1" stopColor="var(--wb-series)" stopOpacity=".01" />
          </linearGradient>
        </defs>
        {[28, 56, 84, 112].map(y => (
          <path key={y} d={`M8 ${y}h304`} stroke="var(--wb-line)" strokeDasharray="3 4" />
        ))}
        <polygon points={`16,112 ${points} 304,112`} fill={`url(#${gradient})`} />
        <polyline points={points} fill="none" stroke="var(--wb-series)" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" />
        {rows.map(({ key, date, today, showMonth, x, y, value }) => (
          <g key={key} textAnchor="middle">
            <circle cx={x} cy={y} r="4.2" stroke="var(--wb-series)" strokeWidth="2.2"
              fill={today ? 'var(--wb-series)' : 'var(--wb-surface)'} />
            <text className="wb-chart-value" x={x} y={y - 10}>{value}</text>
            <text className="wb-chart-tick" x={x} y="134">
              {today ? t('今天') : showMonth ? dates.short.format(date) : dates.short.formatToParts(date).map(part => (
                part.type === 'day' ? part.value : <tspan className="wb-chart-month" key={part.type}>{part.value}</tspan>
              ))}
            </text>
          </g>
        ))}
      </svg>
      <div className="wb-chart-sr">
        <table aria-label={title}>
          <tbody>
            {rows.map(({ key, date, value }) => (
              <tr key={key}>
                <th scope="row"><time dateTime={key}>{dates.full.format(date)}</time></th>
                <td>{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Chart>
  )
}

/** 按钮与图表区是今日网格的两个直接子项。收起时保留控件关联，停止统计。 */
export function DashboardInsights({ capacity, tasks, now, expanded, onExpandedChange }: DashboardInsightsProps): JSX.Element {
  const { t } = useI18n()
  const id = useId()
  const plan = expanded ? dashboardCapacity(capacity) : null
  return (
    <>
      <button type="button" className="wb-chart-toggle" aria-expanded={expanded} aria-controls={id}
        onClick={() => onExpandedChange(!expanded)}>
        <ChartIcon name="chart" />{expanded ? t('收起图表') : t('展开图表')}
      </button>
      <aside className="wb-chart-rail" id={id} hidden={!expanded} aria-label={t('数据图表')}>
        {expanded && (
          <div className="wb-chart-grid">
            <Chart title={t('优先级分布')} hint={t('按计划分钟')}>
              {plan ? <PriorityRing plan={plan} /> : <EmptyChart unreadable />}
            </Chart>
            <Chart title={t('计划与容量')} hint={t('今日')}>
              {plan ? <CapacityBars plan={plan} /> : <EmptyChart unreadable />}
            </Chart>
            <CompletionTrend tasks={tasks} now={now} />
            <div className="wb-chart-note">
              <ChartIcon name="info" /><span>{t('计划投入为预排时长。结束今日投入后，已排时长保持不变。')}</span>
            </div>
          </div>
        )}
      </aside>
    </>
  )
}
