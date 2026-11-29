import type { InsightEvent } from '../insights/insights-data'
import { dayKey } from '../insights/insights-data'

/**
 * Numbers for the one-tracker app (Today, Story, Log). Everything works off a
 * plain list of { t: Date, v: number } events, so it's easy to test.
 */

export const FIT_GAP_MS = 5 * 60 * 1000

export type Fit = { count: number; start: Date; end: Date; times: Array<Date> }

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)

export const sortEvents = (events: Array<InsightEvent>) => [...events].sort((a, b) => a.t.getTime() - b.t.getTime())

/** Group events into fits: each one less than FIT_GAP_MS after the previous joins its fit */
export const fitsOf = (events: Array<InsightEvent>, gapMs = FIT_GAP_MS): Array<Fit> => {
  const fits: Array<Fit> = []
  sortEvents(events).forEach((e) => {
    const last = fits[fits.length - 1]
    if (last && e.t.getTime() - last.end.getTime() <= gapMs) {
      last.count += e.v
      last.end = e.t
      last.times.push(e.t)
    } else {
      fits.push({ count: e.v, start: e.t, end: e.t, times: [e.t] })
    }
  })
  return fits
}

/** The fit still going on at `now` (last one less than FIT_GAP_MS ago), if any */
export const currentFit = (events: Array<InsightEvent>, now: Date, gapMs = FIT_GAP_MS): Fit | undefined => {
  const recent = events.filter((e) => e.t <= now && now.getTime() - e.t.getTime() <= gapMs * 4)
  const fits = fitsOf(recent, gapMs)
  const last = fits[fits.length - 1]
  return last && now.getTime() - last.end.getTime() <= gapMs ? last : undefined
}

/** The most recent fit that has ended by `now` (or the last fit of all, when nothing is going on) */
export const lastFit = (events: Array<InsightEvent>, now: Date): Fit | undefined => {
  const past = events.filter((e) => e.t <= now)
  // Only the tail matters; a day's worth is plenty to rebuild the last fit
  const latest = past.reduce((m, e) => (e.t > m ? e.t : m), new Date(0))
  const tail = past.filter((e) => latest.getTime() - e.t.getTime() <= 24 * 3600 * 1000)
  const fits = fitsOf(tail)
  return fits[fits.length - 1]
}

export const totalOn = (events: Array<InsightEvent>, day: Date): number => {
  const from = startOfDay(day).getTime()
  const to = addDays(startOfDay(day), 1).getTime()
  return events.reduce((sum, e) => (e.t.getTime() >= from && e.t.getTime() < to ? sum + e.v : sum), 0)
}

/** Totals for the last `days` days, oldest first, ending today */
export const recentDays = (events: Array<InsightEvent>, now: Date, days = 14): Array<{ day: Date; total: number }> => {
  const today = startOfDay(now)
  const first = addDays(today, -(days - 1))
  const byDay = new Map<string, number>()
  events.forEach((e) => {
    if (e.t >= first && e.t < addDays(today, 1)) byDay.set(dayKey(e.t), (byDay.get(dayKey(e.t)) || 0) + e.v)
  })
  return Array.from({ length: days }, (_, i) => {
    const day = addDays(first, i)
    return { day, total: byDay.get(dayKey(day)) || 0 }
  })
}

export type SeasonGrid = {
  years: Array<{ year: number; months: Array<number>; total: number }>
  max: number
  monthTotals: Array<number> // all years added up, Jan..Dec
  monthAverages: Array<number> // a typical January, February... (years with data, months that have happened)
  typicalMonth: number // average over every month with data
  peakMonth: number // 0..11, by average
  runnerUpMonth: number
}

/** Every year from the first to `now`, by month. Years with nothing logged keep an all-zero row. */
export const seasonGrid = (events: Array<InsightEvent>, now: Date): SeasonGrid => {
  const first = events.reduce((m, e) => (e.t < m ? e.t : m), now)
  const rows = new Map<number, Array<number>>()
  for (let y = first.getFullYear(); y <= now.getFullYear(); y++) rows.set(y, new Array(12).fill(0))
  events.forEach((e) => {
    const row = rows.get(e.t.getFullYear())
    if (row) row[e.t.getMonth()] += e.v
  })
  const monthTotals = new Array(12).fill(0)
  let max = 0
  const years = [...rows.entries()].map(([year, months]) => {
    months.forEach((v, m) => {
      monthTotals[m] += v
      max = Math.max(max, v)
    })
    return { year, months, total: months.reduce((a, b) => a + b, 0) }
  })
  // Only years that have any data count, and this year only up to this month
  const covered = new Array(12).fill(0)
  years.forEach((y) => {
    if (!y.total) return
    for (let m = 0; m < 12; m++) if (y.year < now.getFullYear() || m <= now.getMonth()) covered[m]++
  })
  const monthAverages = monthTotals.map((v, m) => (covered[m] ? v / covered[m] : 0))
  const monthsCovered = covered.reduce((a, b) => a + b, 0)
  const typicalMonth = monthsCovered ? monthTotals.reduce((a, b) => a + b, 0) / monthsCovered : 0
  const ranked = monthAverages.map((v, m) => ({ v, m })).sort((a, b) => b.v - a.v)
  return { years, max, monthTotals, monthAverages, typicalMonth, peakMonth: ranked[0].m, runnerUpMonth: ranked[1].m }
}

export type Records = {
  total: number
  first?: Date
  daysWith: number
  mostInDay?: { day: Date; total: number }
  bestYear?: { year: number; total: number }
}

export const records = (events: Array<InsightEvent>): Records => {
  const byDay = new Map<string, { day: Date; total: number }>()
  const byYear = new Map<number, number>()
  let total = 0
  let first: Date | undefined
  events.forEach((e) => {
    total += e.v
    if (!first || e.t < first) first = e.t
    const k = dayKey(e.t)
    const d = byDay.get(k) || { day: startOfDay(e.t), total: 0 }
    d.total += e.v
    byDay.set(k, d)
    byYear.set(e.t.getFullYear(), (byYear.get(e.t.getFullYear()) || 0) + e.v)
  })
  let mostInDay: Records['mostInDay']
  byDay.forEach((d) => {
    if (!mostInDay || d.total > mostInDay.total) mostInDay = d
  })
  let bestYear: Records['bestYear']
  byYear.forEach((t, year) => {
    if (!bestYear || t > bestYear.total) bestYear = { year, total: t }
  })
  return { total, first, daysWith: byDay.size, mostInDay, bestYear }
}

/** The same calendar day in earlier years that had any */
export const onThisDay = (events: Array<InsightEvent>, now: Date): Array<{ year: number; total: number }> => {
  const m = now.getMonth()
  const d = now.getDate()
  const byYear = new Map<number, number>()
  events.forEach((e) => {
    if (e.t.getMonth() === m && e.t.getDate() === d && e.t.getFullYear() < now.getFullYear()) {
      byYear.set(e.t.getFullYear(), (byYear.get(e.t.getFullYear()) || 0) + e.v)
    }
  })
  return [...byYear.entries()].map(([year, total]) => ({ year, total })).sort((a, b) => b.year - a.year)
}

/** The busiest stretch of `width` consecutive hours, e.g. 10 AM to noon */
export const peakHours = (hours: Array<number>, width = 2): { from: number; to: number } => {
  let best = 0
  let from = 0
  for (let h = 0; h < 24; h++) {
    let sum = 0
    for (let i = 0; i < width; i++) sum += hours[(h + i) % 24] || 0
    if (sum > best) {
      best = sum
      from = h
    }
  }
  return { from, to: (from + width) % 24 }
}

// Words

export const plural = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`

export const dayPart = (d: Date): string => {
  const h = d.getHours()
  if (h >= 5 && h < 12) return 'morning'
  if (h >= 12 && h < 17) return 'afternoon'
  if (h >= 17 && h < 21) return 'evening'
  return 'night'
}

export const hourLabel = (h: number, use24 = false): string => {
  if (use24) return `${`${h}`.padStart(2, '0')}:00`
  if (h === 0) return 'midnight'
  if (h === 12) return 'noon'
  return h < 12 ? `${h} AM` : `${h - 12} PM`
}

export const clock = (d: Date, use24 = false): string =>
  d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: !use24 })

/** "12 minutes ago", "yesterday evening", "Tuesday afternoon", "Nov 3" */
export const whenWords = (d: Date, now: Date, use24 = false): string => {
  const mins = Math.round((now.getTime() - d.getTime()) / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${plural(mins, 'minute', 'minutes')} ago`
  const days = Math.round((startOfDay(now).getTime() - startOfDay(d).getTime()) / 86400000)
  if (days === 0) return `at ${clock(d, use24)}`
  if (days === 1) return `yesterday ${dayPart(d) === 'night' ? 'night' : dayPart(d)}`
  if (days < 7) return `${d.toLocaleDateString([], { weekday: 'long' })} ${dayPart(d)}`
  const sameYear = d.getFullYear() === now.getFullYear()
  return `on ${d.toLocaleDateString([], { month: 'long', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) })}`
}

/** "45 sec", "3 min 39 sec" */
export const span = (ms: number): string => {
  const s = Math.max(1, Math.round(ms / 1000))
  if (s < 60) return `${s} sec`
  const m = Math.floor(s / 60)
  const rest = s % 60
  return rest ? `${m} min ${rest} sec` : `${m} min`
}

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
