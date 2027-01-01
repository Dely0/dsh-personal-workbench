import assert from 'node:assert/strict'
import { test } from 'node:test'
import { localDateString, shiftCalendarDate, startOfWeek } from '../lib/client/format.js'

test('日历翻月保留日号，在月末按目标月夹取且不改原选中日', () => {
  for (const [y, m, d, delta, expected] of [
    [2027, 1, 31, 1, '2027-02-28'], [2024, 3, 31, -1, '2024-02-29'],
    [2026, 12, 15, 1, '2027-01-15'], [2027, 1, 1, -1, '2026-12-01'],
  ]) {
    const selected = new Date(y, m - 1, d, 15)
    const before = selected.getTime()
    const result = shiftCalendarDate(selected, 'month', delta)
    assert.equal(localDateString(result), expected)
    assert.equal(result.getHours(), 0)
    assert.equal(selected.getTime(), before)
  }
})

test('日历翻周跨年和夏令时边界仍保留星期，周一为首日', () => {
  for (const [date, delta, expected, monday] of [
    [new Date(2026, 11, 25), 1, '2027-01-01', '2026-12-28'],
    [new Date(2026, 2, 12), -1, '2026-03-05', '2026-03-02'],
    [new Date(2026, 9, 28), 1, '2026-11-04', '2026-11-02'],
  ]) {
    const next = shiftCalendarDate(date, 'week', delta)
    assert.equal(localDateString(next), expected)
    assert.equal(next.getDay(), date.getDay())
    assert.equal(next.getHours(), 0)
    assert.equal(localDateString(startOfWeek(next)), monday)
  }
})
