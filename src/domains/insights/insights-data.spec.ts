import { describe, expect, it } from 'vitest'
import {
  activeDayStats,
  applyFilters,
  bursts,
  glance,
  hourOfDay,
  monthlyTotals,
  rollingAverage,
  seasonality,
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

  it('monthly totals skip years with no data and mark the break', () => {
    const months = monthlyTotals(events, new Date('2026-11-28T10:00:00'))
    expect(months[0].key).toBe('2017-01')
    expect(months.find((m) => m.key === '2017-06').total).toBe(3)
    expect(months.some((m) => m.year === 2019)).toBe(false)
    const jan26 = months.find((m) => m.key === '2026-01')
    expect(jan26.breakBefore).toBe(true)
    expect(months[months.length - 1]).toMatchObject({ key: '2026-11', partial: true, total: 1 })
    expect(months).toHaveLength(12 + 12 + 11)
  })

  it('rolling average needs a full window and stops at gaps and the running month', () => {
    const months = monthlyTotals(events, new Date('2026-11-28T10:00:00'))
    const avg = rollingAverage(months, 12)
    expect(avg[10]).toBe(null)
    expect(avg[11]).toBeCloseTo(4 / 12)
    expect(avg[23]).toBeCloseTo(4 / 12)
    // 2026 starts after a gap, so it never gets 12 full months
    expect(avg.slice(24).every((v) => v === null)).toBe(true)
  })

  it('seasonality averages per day over the years with data', () => {
    const s = seasonality(events, new Date('2026-11-28T10:00:00'))
    // January: 1 (2017) + 1 (2018) + 0 (2026) over 31 * 3 days
    expect(s[0].avgPerDay).toBeCloseTo(2 / 93)
    // February 2026 had 9 in 28 days; 2017 and 2018 had none
    expect(s[1].thisYear).toBeCloseTo(9 / 28)
    // November 2026 only counts the 28 days so far
    expect(s[10].thisYear).toBeCloseTo(1 / 28)
    expect(s[11].thisYear).toBe(null)
  })

  it('hour of day', () => {
    const h = hourOfDay(events)
    expect(h[7]).toBe(9)
    expect(h.reduce((a, b) => a + b, 0)).toBe(18)
  })

  it('bursts group logs a few minutes apart', () => {
    const fit = [
      e('2026-03-01T08:00:00'),
      e('2026-03-01T08:00:15'),
      e('2026-03-01T08:00:40'),
      e('2026-03-01T08:03:00'),
      e('2026-03-01T12:00:00'),
      e('2026-03-02T09:00:00', 2),
    ]
    const b = bursts(fit)
    expect(b.count).toBe(3)
    expect(b.biggest.size).toBe(4)
    expect(b.buckets).toEqual([1, 1, 1, 0, 0])
    expect(b.avgSize).toBeCloseTo(7 / 3)
    expect(b.multiShare).toBeCloseTo(6 / 7)
    expect(b.medianGapSeconds).toBe(25)
  })

  it('active day stats', () => {
    expect(activeDayStats(events)).toEqual({ median: 1, mean: 18 / 7, max: 9 })
  })

  it('glance: today, week, month, year, last year by now and a seasonal projection', () => {
    const g = glance(
      [
        e('2025-11-20T10:00:00', 4),
        e('2025-12-10T10:00:00', 31),
        e('2026-11-23T10:00:00'),
        e('2026-11-28T08:00:00', 2),
        e('2026-11-28T09:00:00'),
      ],
      new Date('2026-11-28T22:00:00')
    )
    expect(g).toMatchObject({ today: 3, last7: 4, month: 4, year: 4, lastYearByNow: 4 })
    // Nov 29-30 at 4/30 a day plus 31 December days at 1 a day
    expect(g.projected).toBe(Math.round(4 + 2 * (4 / 30) + 31))
    expect(g.last).toEqual(new Date('2026-11-28T09:00:00'))
  })
})
