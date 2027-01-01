/** 今日图表只读账本的分组、已排与容量。任务列表只供完成趋势使用。 */
import { capacityTodayKey, type CapacityLedger } from './capacity.js'
import type { Task } from './viewTypes.js'

const bands = ['p0', 'p1', 'p2', 'p3', 'unknown'] as const

/** null 表示不可计算。空计划仍有可投入时长，此时只省略环图。 */
export function dashboardCapacity(capacity: CapacityLedger) {
  if (!capacity.readable) return null
  const { planned, byPriority, plannedCount, capacityMinutes, total } = capacity
  let offset = 0
  const priorities = planned === 0 ? [] : bands
    .filter(band => band !== 'unknown' || (byPriority.unknown ?? 0) > 0)
    .map(band => {
      const minutes = byPriority[band] ?? 0
      const share = minutes / planned * 100
      const start = offset
      // 按完整占比定位，只在弧末留缝。小段最多让出 15%，单色整环不留缝。
      offset += share
      const gap = share === 100 ? 0 : Math.min(share * 0.15, 0.9)
      return { band, minutes, start, length: share - gap }
    })
  const bars = [
    { kind: 'planned', minutes: planned },
    { kind: 'capacity', minutes: capacityMinutes },
  ].map(row => ({ ...row, percent: row.minutes / total * 100 }))
  return { plannedCount, priorities, bars }
}

/** 按本地日历枚举七天，跨月、跨年和夏令时都不按固定毫秒数推算。 */
export function dashboardTrend(tasks: readonly Task[], now: Date) {
  const dates = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i - 6)
    return { date, key: capacityTodayKey(date), count: 0 }
  })
  const byDay = new Map(dates.map(day => [day.key, day]))
  let total = 0
  for (const { completedAt } of tasks) {
    if (!completedAt) continue
    const completed = new Date(completedAt)
    if (!Number.isFinite(completed.getTime())) continue
    const day = byDay.get(capacityTodayKey(completed))
    if (day) {
      day.count++
      total++
    }
  }
  // 样稿的 0–6 项对应 112–28，峰值更高时同比例缩放，为点上方的读数留白。
  const peak = Math.max(6, ...dates.map(day => day.count))
  const days = dates.map((day, i) => ({
    ...day, today: i === 6, showMonth: i === 0 || day.date.getDate() === 1,
    x: 16 + i * 48, y: 112 - 84 * day.count / peak,
  }))
  return { days, total }
}
