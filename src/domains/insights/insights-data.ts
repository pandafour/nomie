/**
 * Insights: pure functions over one trackable's history.
 * Every event is one log's value for the trackable, at the log's local time.
 * Nothing here touches storage, so it is easy to test (insights-data.spec.ts).
 */

export type InsightEvent = { t: Date; v: number }

export type Season = 'winter' | 'spring' | 'summer' | 'fall'
export type DayPart = 'night' | 'morning' | 'afternoon' | 'evening'

export type InsightFilters = {
  years: Array<number> // empty = all years
  from?: string // YYYY-MM-DD, inclusive
  to?: string // YYYY-MM-DD, inclusive
  seasons: Array<Season> // empty = all
  weekdays: Array<number> // 0 = Sunday; empty = all
  dayParts: Array<DayPart> // empty = all
}

export const emptyFilters = (): InsightFilters => ({ years: [], seasons: [], weekdays: [], dayParts: [] })

export const SEASONS: Array<{ id: Season; label: string; months: Array<number> }> = [
  { id: 'winter', label: 'Winter', months: [11, 0, 1] },
  { id: 'spring', label: 'Spring', months: [2, 3, 4] },
  { id: 'summer', label: 'Summer', months: [5, 6, 7] },
  { id: 'fall', label: 'Fall', months: [8, 9, 10] },
]

export const DAY_PARTS: Array<{ id: DayPart; label: string; hours: [number, number] }> = [
  { id: 'night', label: 'Night', hours: [0, 5] },
  { id: 'morning', label: 'Morning', hours: [6, 11] },
  { id: 'afternoon', label: 'Afternoon', hours: [12, 17] },
  { id: 'evening', label: 'Evening', hours: [18, 23] },
]

export const pad = (n: number) => `${n}`.padStart(2, '0')
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

const seasonOf = (d: Date): Season => SEASONS.find((s) => s.months.includes(d.getMonth())).id
const dayPartOf = (d: Date): DayPart => DAY_PARTS.find((p) => d.getHours() >= p.hours[0] && d.getHours() <= p.hours[1]).id

export const applyFilters = (events: Array<InsightEvent>, f: InsightFilters): Array<InsightEvent> => {
  return events.filter((e) => {
    const k = dayKey(e.t)
    if (f.years.length && !f.years.includes(e.t.getFullYear())) return false
    if (f.from && k < f.from) return false
    if (f.to && k > f.to) return false
    if (f.seasons.length && !f.seasons.includes(seasonOf(e.t))) return false
    if (f.weekdays.length && !f.weekdays.includes(e.t.getDay())) return false
    if (f.dayParts.length && !f.dayParts.includes(dayPartOf(e.t))) return false
    return true
  })
}

export const sum = (events: Array<InsightEvent>) => events.reduce((total, e) => total + e.v, 0)

/** Total per calendar year, oldest first. Years with no events are left out. */
export const totalsByYear = (events: Array<InsightEvent>): Array<{ year: number; total: number }> => {
  const map = new Map<number, number>()
  events.forEach((e) => map.set(e.t.getFullYear(), (map.get(e.t.getFullYear()) || 0) + e.v))
  return [...map.entries()].sort((a, b) => a[0] - b[0]).map(([year, total]) => ({ year, total }))
}

/** Total per day, keyed YYYY-MM-DD */
export const totalsByDay = (events: Array<InsightEvent>): Map<string, number> => {
  const map = new Map<string, number>()
  events.forEach((e) => {
    const k = dayKey(e.t)
    map.set(k, (map.get(k) || 0) + e.v)
  })
  return map
}

const dayOfYear = (d: Date) => {
  const start = new Date(d.getFullYear(), 0, 1)
  return Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - start.getTime()) / 86400000) + 1
}

/**
 * Pace: each year's running total by day of year (index 0 = Jan 1).
 * `byToday` is each year's total up to the same month/day as `asOf`.
 */
export const paceByYear = (
  events: Array<InsightEvent>,
  asOf: Date
): Array<{ year: number; cumulative: Array<number>; byToday: number; total: number }> => {
  const todayDoy = dayOfYear(asOf)
  return totalsByYear(events).map(({ year, total }) => {
    const perDay = new Array(366).fill(0)
    events.forEach((e) => {
      if (e.t.getFullYear() === year) perDay[dayOfYear(e.t) - 1] += e.v
    })
    const cumulative: Array<number> = []
    perDay.reduce((running, v, i) => (cumulative[i] = running + v), 0)
    // Leap years: compare by calendar date, so Nov 28 lines up with Nov 28
    const sameDate = new Date(year, asOf.getMonth(), asOf.getDate())
    const doy = year === asOf.getFullYear() ? todayDoy : dayOfYear(sameDate)
    return { year, cumulative, byToday: cumulative[doy - 1] || 0, total }
  })
}

/** 24 x 12 grid: [hour][month] totals */
export const hourByMonth = (events: Array<InsightEvent>): Array<Array<number>> => {
  const grid = Array.from({ length: 24 }, () => new Array(12).fill(0))
  events.forEach((e) => (grid[e.t.getHours()][e.t.getMonth()] += e.v))
  return grid
}

/** Totals for Sunday..Saturday */
export const byWeekday = (events: Array<InsightEvent>): Array<number> => {
  const out = new Array(7).fill(0)
  events.forEach((e) => (out[e.t.getDay()] += e.v))
  return out
}

export const topDays = (events: Array<InsightEvent>, count = 10): Array<{ day: string; total: number }> => {
  return [...totalsByDay(events).entries()]
    .map(([day, total]) => ({ day, total }))
    .sort((a, b) => b.total - a.total || (a.day < b.day ? -1 : 1))
    .slice(0, count)
}

/**
 * Longest run of consecutive days without an event, between the first and last event.
 * Stretches that skip a whole calendar year are ignored: that's missing data, not a quiet spell.
 */
export const longestGap = (events: Array<InsightEvent>): { days: number; from?: string; to?: string } => {
  const days = [...totalsByDay(events).keys()].sort()
  let best = { days: 0, from: undefined, to: undefined }
  for (let i = 1; i < days.length; i++) {
    const a = new Date(`${days[i - 1]}T12:00:00`)
    const b = new Date(`${days[i]}T12:00:00`)
    const gap = Math.round((b.getTime() - a.getTime()) / 86400000) - 1
    if (b.getFullYear() - a.getFullYear() > 1) continue
    if (gap > best.days) best = { days: gap, from: days[i - 1], to: days[i] }
  }
  return best
}

/**
 * Color level 0-4 for a heatmap cell. Levels split the non-zero days into
 * quartiles, so one record day doesn't wash everything else out.
 */
export const levelScale = (values: Array<number>): ((v: number) => number) => {
  const sorted = values.filter((v) => v > 0).sort((a, b) => a - b)
  if (!sorted.length) return () => 0
  const q = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]
  const cuts = [q(0.25), q(0.5), q(0.75)]
  return (v: number) => (v <= 0 ? 0 : v <= cuts[0] ? 1 : v <= cuts[1] ? 2 : v <= cuts[2] ? 3 : 4)
}

/**
 * Weeks of one calendar year for a GitHub-style calendar: columns are weeks
 * (Sunday first), rows are weekdays. Days outside the year are null.
 */
export const yearWeeks = (year: number): Array<Array<string | null>> => {
  const first = new Date(year, 0, 1)
  const start = new Date(year, 0, 1 - first.getDay())
  const weeks: Array<Array<string | null>> = []
  const d = new Date(start)
  while (d.getFullYear() <= year) {
    const week: Array<string | null> = []
    for (let i = 0; i < 7; i++) {
      week.push(d.getFullYear() === year ? dayKey(d) : null)
      d.setDate(d.getDate() + 1)
    }
    weeks.push(week)
    if (d.getFullYear() > year) break
  }
  return weeks
}
