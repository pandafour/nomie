import { describe, expect, it } from 'vitest'
import {
  applyFilters,
  byWeekday,
  emptyFilters,
  hourByMonth,
  levelScale,
  longestGap,
  paceByYear,
  sum,
  topDays,
  totalsByYear,
  yearWeeks,
  type InsightEvent,
} from './insights-data'

const e = (iso: string, v = 1): InsightEvent => ({ t: new Date(iso), v })

const events = [
  e('2017-01-01T09:00:00'),
  e('2017-06-15T14:30:00', 3),
  e('2018-01-01T23:10:00'),
  e('2018-11-28T08:00:00', 2),
  e('2018-12-31T12:00:00'),
  e('2026-02-02T07:00:00', 9),
  e('2026-11-27T20:00:00'),
]

describe('insights data', () => {
  it('totals by year, oldest first', () => {
    expect(totalsByYear(events)).toEqual([
      { year: 2017, total: 4 },
      { year: 2018, total: 4 },
      { year: 2026, total: 10 },
    ])
  })

  it('filters by year, season, weekday, part of day and date range', () => {
    expect(sum(applyFilters(events, { ...emptyFilters(), years: [2018] }))).toBe(4)
    expect(sum(applyFilters(events, { ...emptyFilters(), seasons: ['winter'] }))).toBe(1 + 1 + 1 + 9)
    expect(sum(applyFilters(events, { ...emptyFilters(), dayParts: ['morning'] }))).toBe(1 + 2 + 9)
    // 2017-01-01 was a Sunday
    expect(sum(applyFilters(events, { ...emptyFilters(), weekdays: [0] }))).toBe(1)
    expect(sum(applyFilters(events, { ...emptyFilters(), from: '2018-01-01', to: '2018-12-30' }))).toBe(3)
  })

  it('pace compares each year up to the same date', () => {
    const pace = paceByYear(events, new Date('2026-11-28T10:00:00'))
    expect(pace.map((p) => [p.year, p.byToday, p.total])).toEqual([
      [2017, 4, 4],
      [2018, 3, 4],
      [2026, 10, 10],
    ])
  })

  it('hour by month, weekdays, top days, gaps', () => {
    expect(hourByMonth(events)[7][1]).toBe(9)
    expect(byWeekday(events).reduce((a, b) => a + b, 0)).toBe(18)
    expect(topDays(events, 1)).toEqual([{ day: '2026-02-02', total: 9 }])
    expect(longestGap([e('2020-01-01T10:00:00'), e('2020-01-05T10:00:00')]).days).toBe(3)
    // 2018 -> 2021 skips whole years with no data, so it isn't a gap
    expect(longestGap([e('2018-12-30T10:00:00'), e('2021-01-01T10:00:00'), e('2021-01-03T10:00:00')]).days).toBe(1)
  })

  it('heatmap levels and calendar weeks', () => {
    const level = levelScale([1, 2, 3, 4, 100])
    expect(level(0)).toBe(0)
    expect(level(1)).toBe(1)
    expect(level(100)).toBe(4)
    const weeks = yearWeeks(2017)
    expect(weeks[0][0]).toBe('2017-01-01') // a Sunday
    expect(weeks.flat().filter(Boolean)).toHaveLength(365)
    expect(yearWeeks(2024).flat().filter(Boolean)).toHaveLength(366)
  })
})
