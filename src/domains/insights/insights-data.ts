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

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
const daysInMonth = (year: number, month: number) => new Date(year, month + 1, 0).getDate()

/** Every calendar year that has at least one event */
const yearsWithData = (events: Array<InsightEvent>) => new Set(events.map((e) => e.t.getFullYear()))

export type MonthTotal = {
  key: string // YYYY-MM
  year: number
  month: number // 0-11
  total: number
  partial: boolean // the month asOf falls in, still running
  breakBefore: boolean // whole years with no data were skipped right before this month
}

/**
 * Month totals, oldest first, from January of the first year with data through the last year
 * with data (stopping at the month of `asOf` if that's this year).
 * Years with no events at all are left out (that's missing data, not a quiet year);
 * the month after such a gap is marked breakBefore.
 */
export const monthlyTotals = (events: Array<InsightEvent>, asOf: Date): Array<MonthTotal> => {
  if (!events.length) return []
  const sums = new Map<string, number>()
  events.forEach((e) => {
    const k = `${e.t.getFullYear()}-${pad(e.t.getMonth() + 1)}`
    sums.set(k, (sums.get(k) || 0) + e.v)
  })
  const years = [...yearsWithData(events)].sort((a, b) => a - b)
  const lastYear = years[years.length - 1]
  const out: Array<MonthTotal> = []
  let skipped = false
  for (let y = years[0]; y <= lastYear; y++) {
    if (!years.includes(y)) {
      skipped = true
      continue
    }
    const lastMonth = y === asOf.getFullYear() ? asOf.getMonth() : 11
    for (let m = 0; m <= lastMonth; m++) {
      const key = `${y}-${pad(m + 1)}`
      out.push({
        key,
        year: y,
        month: m,
        total: sums.get(key) || 0,
        partial: y === asOf.getFullYear() && m === asOf.getMonth(),
        breakBefore: skipped && m === 0,
      })
      skipped = false
    }
  }
  return out
}

/**
 * Trailing average of the last `window` months. Null until a full window is available,
 * and the window never reaches across a data gap or includes a partial month.
 */
export const rollingAverage = (months: Array<MonthTotal>, window = 12): Array<number | null> => {
  const out: Array<number | null> = []
  let run: Array<number> = []
  months.forEach((m) => {
    if (m.breakBefore) run = []
    if (m.partial) {
      out.push(null)
      return
    }
    run.push(m.total)
    if (run.length > window) run.shift()
    out.push(run.length === window ? run.reduce((a, b) => a + b, 0) / window : null)
  })
  return out
}

/**
 * Seasonality: average per day for each calendar month, over every year with data
 * (for the current year only the days so far count). `thisYear` is the same figure
 * for asOf's year alone, null for months that haven't started.
 */
export const seasonality = (
  events: Array<InsightEvent>,
  asOf: Date
): Array<{ month: number; avgPerDay: number; thisYear: number | null }> => {
  const years = yearsWithData(events)
  const nowYear = asOf.getFullYear()
  const totals = Array.from({ length: 12 }, () => 0)
  const days = Array.from({ length: 12 }, () => 0)
  const mine = Array.from({ length: 12 }, () => 0)
  events.forEach((e) => {
    const t = startOfDay(e.t)
    if (t > asOf) return
    totals[e.t.getMonth()] += e.v
    if (e.t.getFullYear() === nowYear) mine[e.t.getMonth()] += e.v
  })
  years.forEach((y) => {
    for (let m = 0; m < 12; m++) {
      if (y < nowYear) days[m] += daysInMonth(y, m)
      else if (y === nowYear && m < asOf.getMonth()) days[m] += daysInMonth(y, m)
      else if (y === nowYear && m === asOf.getMonth()) days[m] += asOf.getDate()
    }
  })
  return totals.map((total, m) => {
    let thisYear: number | null = null
    if (years.has(nowYear) && m <= asOf.getMonth()) {
      thisYear = mine[m] / (m === asOf.getMonth() ? asOf.getDate() : daysInMonth(nowYear, m))
    }
    return { month: m, avgPerDay: days[m] ? total / days[m] : 0, thisYear }
  })
}

/** Totals for each hour of the day, 0-23 */
export const hourOfDay = (events: Array<InsightEvent>): Array<number> => {
  const out = new Array(24).fill(0)
  events.forEach((e) => (out[e.t.getHours()] += e.v))
  return out
}

export const BURST_BUCKETS = ['1', '2–3', '4–5', '6–9', '10+']
const burstBucket = (size: number) => (size <= 1 ? 0 : size <= 3 ? 1 : size <= 5 ? 2 : size <= 9 ? 3 : 4)

export type BurstSummary = {
  count: number // bursts, including single logs
  avgSize: number
  biggest?: { size: number; start: Date }
  buckets: Array<number> // how many bursts fall in each BURST_BUCKETS size
  multiShare: number // share of the total that came in bursts of 2 or more
  medianGapSeconds?: number // typical time between logs inside a burst
}

/**
 * Bursts: logs less than `gapMinutes` after the previous one join its burst.
 * Sneezes, for instance, mostly come in fits a few seconds apart.
 */
export const bursts = (events: Array<InsightEvent>, gapMinutes = 5): BurstSummary => {
  const sorted = [...events].sort((a, b) => a.t.getTime() - b.t.getTime())
  const sizes: Array<{ size: number; start: Date }> = []
  const gaps: Array<number> = []
  sorted.forEach((e, i) => {
    const gap = i ? (e.t.getTime() - sorted[i - 1].t.getTime()) / 1000 : Infinity
    if (gap <= gapMinutes * 60) {
      sizes[sizes.length - 1].size += e.v
      gaps.push(gap)
    } else {
      sizes.push({ size: e.v, start: e.t })
    }
  })
  const total = sizes.reduce((a, b) => a + b.size, 0)
  const buckets = new Array(BURST_BUCKETS.length).fill(0)
  let biggest: { size: number; start: Date } | undefined
  let multi = 0
  sizes.forEach((s) => {
    buckets[burstBucket(s.size)]++
    if (s.size > 1) multi += s.size
    if (!biggest || s.size > biggest.size) biggest = s
  })
  gaps.sort((a, b) => a - b)
  return {
    count: sizes.length,
    avgSize: sizes.length ? total / sizes.length : 0,
    biggest,
    buckets,
    multiShare: total ? multi / total : 0,
    medianGapSeconds: gaps.length ? gaps[Math.floor(gaps.length / 2)] : undefined,
  }
}

/** Days that had any: median and mean of their totals */
export const activeDayStats = (events: Array<InsightEvent>): { median: number; mean: number; max: number } => {
  const values = [...totalsByDay(events).values()].sort((a, b) => a - b)
  if (!values.length) return { median: 0, mean: 0, max: 0 }
  const mid = Math.floor(values.length / 2)
  const median = values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2
  return { median, mean: values.reduce((a, b) => a + b, 0) / values.length, max: values[values.length - 1] }
}

export type Glance = {
  today: number
  last7: number
  month: number
  year: number
  lastYearByNow?: number // last year's total up to the same date, if last year has data
  projected?: number // this year's total by Dec 31 at the usual pace for the rest of the year
  last?: Date
  first?: Date
}

/**
 * Current numbers, always from the whole history (filters don't apply).
 * The projection adds, for each day left this year, the average per day that
 * month has had in other years, so allergy season counts as allergy season.
 */
export const glance = (events: Array<InsightEvent>, asOf: Date): Glance => {
  const today = startOfDay(asOf)
  const y = asOf.getFullYear()
  const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
  const weekStart = addDays(today, -6)
  const tomorrow = addDays(today, 1)
  const lastYearCut = new Date(y - 1, asOf.getMonth(), asOf.getDate(), 23, 59, 59)
  let t = 0, w = 0, m = 0, yr = 0, ly = 0
  let last: Date | undefined
  let first: Date | undefined
  const hasLastYear = events.some((e) => e.t.getFullYear() === y - 1)
  events.forEach((e) => {
    if (e.t >= tomorrow) return
    const d = startOfDay(e.t)
    if (d.getTime() === today.getTime()) t += e.v
    if (d >= weekStart) w += e.v
    if (e.t.getFullYear() === y && e.t.getMonth() === asOf.getMonth()) m += e.v
    if (e.t.getFullYear() === y) yr += e.v
    if (e.t.getFullYear() === y - 1 && e.t <= lastYearCut) ly += e.v
    if (!last || e.t > last) last = e.t
    if (!first || e.t < first) first = e.t
  })

  // Projection from other years' seasonality
  const others = events.filter((e) => e.t.getFullYear() !== y)
  let projected: number | undefined
  if (others.length) {
    const season = seasonality(others, new Date(y - 1, 11, 31))
    let rest = 0
    for (let d = tomorrow; d.getFullYear() === y; d = addDays(d, 1)) {
      rest += season[d.getMonth()].avgPerDay
    }
    projected = Math.round(yr + rest)
  }

  return {
    today: t,
    last7: w,
    month: m,
    year: yr,
    lastYearByNow: hasLastYear ? ly : undefined,
    projected,
    last,
    first,
  }
}
