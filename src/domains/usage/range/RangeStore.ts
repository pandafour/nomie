import type { Dayjs } from 'dayjs'
import dayjs from 'dayjs'

import { writable } from 'svelte/store'

import type { ITrackables } from '../../ledger/ledger-tools'
import LedgerTools from '../../ledger/ledger-tools'
import { LedgerStore } from '../../ledger/LedgerStore'
import NPaths from '../../../paths'
import Storage from '../../storage/storage'

import logsToTrackableUsage from '../usage-utils'
import type { TrackableUsageMap } from '../trackable-usage.class'
import type { Trackable } from '../../trackable/Trackable.class'
import { getCachedYear, setCachedYear } from './range-cache'

/**
 * Totals for board buttons that count more than today.
 * A tracker opts in with tracker.count_range = 'year' | 'all'.
 * Year is the calendar year of the board's date, so "go back in time" still works.
 */
type RangeStoreState = {
  year: TrackableUsageMap
  all: TrackableUsageMap
  // Daily totals for the last RECENT_DAYS days (oldest first), for the button sparkline
  recent: { [tag: string]: Array<number> }
}

export const RECENT_DAYS = 30

export const RangeStore = writable<RangeStoreState>({ year: {}, all: {}, recent: {} })

type LoadRangesProps = {
  date?: Dayjs | Date | number
  knownTrackables: ITrackables
}

export const rangeOf = (trackable?: Trackable): 'day' | 'year' | 'all' => {
  const r = trackable?.tracker?.count_range
  return r === 'year' || r === 'all' ? r : 'day'
}

export const loadRanges = async (props: LoadRangesProps) => {
  const known = props.knownTrackables || {}
  const ranges = new Set(Object.values(known).map((t: Trackable) => rangeOf(t)))
  const needYear = ranges.has('year')
  const needAll = ranges.has('all')

  const date = dayjs(props.date || new Date())
  // Read books straight from storage with our own LedgerTools, not LedgerStore.query:
  // that would pull a year (or every year) of books into the in-memory ledger and
  // change its hash, which makes the board reload
  const tools = new LedgerTools(Storage, NPaths.storage.book)
  const query = async (start: Dayjs, end: Dayjs): Promise<TrackableUsageMap> => {
    const result: any = await tools.query({ start, end, caller: 'range-store' })
    return logsToTrackableUsage(result.logs, { trackables: known, caller: '$RangeStore.loadRanges' })
  }

  // Last few weeks, day by day, for the sparkline on every button
  const recentStart = date.subtract(RECENT_DAYS - 1, 'day').startOf('day')
  const recentUsage = await query(recentStart, date.endOf('day'))
  const recent: RangeStoreState['recent'] = {}
  Object.keys(recentUsage).forEach((tag) => {
    const usage = recentUsage[tag]
    const perDay: Array<Array<number>> = Array.from({ length: RECENT_DAYS }, () => [])
    usage.dates.forEach((d, i) => {
      const index = d.startOf('day').diff(recentStart, 'day')
      if (index >= 0 && index < RECENT_DAYS) perDay[index].push(usage.values[i])
    })
    recent[tag] = perDay.map((values) => (values.length ? usage.trackable.tallyValues(values) : 0))
  })

  if (!needYear && !needAll) {
    RangeStore.set({ year: {}, all: {}, recent })
    return
  }

  // This year so far (also the newest piece of all-time)
  const year = await query(date.startOf('year'), date.endOf('day'))

  let all: TrackableUsageMap = {}
  if (needAll) {
    // Finished years come from the session cache; the key includes the tracker list,
    // since the usage map depends on which trackers are known
    const trackersKey = Object.keys(known).sort().join(',')
    const firstYear = dayjs(await LedgerStore.getFirstDate()).year()
    const pieces: Array<TrackableUsageMap> = []
    for (let y = firstYear; y < date.year(); y++) {
      const key = `${y}|${trackersKey}`
      let usage = getCachedYear(key)
      if (!usage) {
        const start = dayjs(`${y}-01-01`).startOf('year')
        usage = await query(start, start.endOf('year'))
        setCachedYear(key, usage)
      }
      pieces.push(usage)
    }
    pieces.push(year)
    all = mergeUsage(pieces)
  }

  RangeStore.set({ year: needYear ? year : {}, all, recent })
}

/**
 * Combine per-year usage into one total per trackable.
 * Only what the board button reads (values and displayValue) is combined.
 */
const mergeUsage = (pieces: Array<TrackableUsageMap>): TrackableUsageMap => {
  const values: { [tag: string]: Array<number> } = {}
  const firsts: TrackableUsageMap = {}
  pieces.forEach((usage) => {
    Object.keys(usage).forEach((tag) => {
      values[tag] = (values[tag] || []).concat(usage[tag].values)
      firsts[tag] = firsts[tag] || usage[tag]
    })
  })
  const merged: TrackableUsageMap = {}
  Object.keys(values).forEach((tag) => {
    const trackable = firsts[tag].trackable
    merged[tag] = Object.assign(Object.create(Object.getPrototypeOf(firsts[tag])), firsts[tag], {
      values: values[tag],
      displayValue: trackable.formatValue(trackable.tallyValues(values[tag])),
    })
  })
  return merged
}
