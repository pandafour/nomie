import { describe, expect, it } from 'vitest'
import {
  currentFit,
  fitsOf,
  lastFit,
  onThisDay,
  peakHours,
  recentDays,
  records,
  seasonGrid,
  span,
  totalOn,
  whenWords,
} from './solo-data'

const at = (iso: string, v = 1) => ({ t: new Date(iso), v })

describe('solo data', () => {
  const events = [
    at('2026-11-24T20:00:00'),
    at('2026-11-29T10:00:00'),
    at('2026-11-29T10:00:12'),
    at('2026-11-29T10:00:30'),
    at('2026-11-29T10:30:00'),
  ]

  it('groups fits and finds the one going on now', () => {
    expect(fitsOf(events).map((f) => f.count)).toEqual([1, 3, 1])
    expect(currentFit(events, new Date('2026-11-29T10:02:00'))?.count).toBe(3)
    expect(currentFit(events, new Date('2026-11-29T10:06:00'))).toBe(undefined)
    expect(currentFit(events, new Date('2026-11-29T10:31:00'))?.count).toBe(1)
    expect(lastFit(events, new Date('2026-11-29T10:20:00'))?.count).toBe(3)
  })

  it('counts days', () => {
    expect(totalOn(events, new Date('2026-11-29T23:00:00'))).toBe(4)
    const days = recentDays(events, new Date('2026-11-29T12:00:00'), 7)
    expect(days.map((d) => d.total)).toEqual([0, 1, 0, 0, 0, 0, 4])
  })

  it('builds the season grid with empty years kept', () => {
    const grid = seasonGrid(
      [at('2017-05-01T12:00:00'), at('2017-05-02T12:00:00'), at('2019-06-01T12:00:00'), at('2019-05-09T12:00:00', 3)],
      new Date('2019-12-31T12:00:00')
    )
    expect(grid.years.map((y) => [y.year, y.total])).toEqual([
      [2017, 2],
      [2018, 0],
      [2019, 4],
    ])
    expect(grid.peakMonth).toBe(4)
    expect(grid.monthAverages[4]).toBe(2.5) // 2 in May 2017, 3 in May 2019; 2018 has no data
    expect(grid.typicalMonth).toBe(6 / 24)
    expect(grid.runnerUpMonth).toBe(5)
    expect(grid.max).toBe(3)
  })

  it('keeps records', () => {
    const r = records(events)
    expect(r.total).toBe(5)
    expect(r.daysWith).toBe(2)
    expect(r.mostInDay?.total).toBe(4)
    expect(r.bestYear).toEqual({ year: 2026, total: 5 })
    expect(onThisDay([at('2024-11-29T09:00:00', 2), at('2021-11-29T09:00:00')], new Date('2026-11-29T12:00:00'))).toEqual([
      { year: 2024, total: 2 },
      { year: 2021, total: 1 },
    ])
  })

  it('finds the busiest hours', () => {
    const hours = new Array(24).fill(0)
    hours[10] = 5
    hours[11] = 9
    hours[19] = 8
    expect(peakHours(hours)).toEqual({ from: 10, to: 12 })
  })

  it('says when, in words', () => {
    const now = new Date('2026-11-29T12:00:00')
    expect(whenWords(new Date('2026-11-29T11:59:40'), now)).toBe('just now')
    expect(whenWords(new Date('2026-11-29T11:48:00'), now)).toBe('12 minutes ago')
    expect(whenWords(new Date('2026-11-28T19:00:00'), now)).toBe('yesterday evening')
    expect(whenWords(new Date('2026-11-24T20:00:00'), now)).toMatch(/evening$/)
    expect(span(219_296)).toBe('3 min 39 sec')
    expect(span(14_000)).toBe('14 sec')
  })
})
