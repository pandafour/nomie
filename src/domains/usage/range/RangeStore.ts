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

/**
 * Totals for board buttons that count more than today.
 * A tracker opts in with tracker.count_range = 'year' | 'all'.
 * Year is the calendar year of the board's date, so "go back in time" still works.
 */
type RangeStoreState = {
  year: TrackableUsageMap
  all: TrackableUsageMap
}

export const RangeStore = writable<RangeStoreState>({ year: {}, all: {} })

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
  if (!needYear && !needAll) return

  const date = dayjs(props.date || new Date())
  // Read books straight from storage with our own LedgerTools, not LedgerStore.query:
  // that would pull a year (or every year) of books into the in-memory ledger and
  // change its hash, which makes the board reload
  const tools = new LedgerTools(Storage, NPaths.storage.book)
  const query = async (start: Dayjs) => {
    const result: any = await tools.query({ start, end: date.endOf('day'), caller: 'range-store' })
    return logsToTrackableUsage(result.logs, { trackables: known, caller: '$RangeStore.loadRanges' })
  }

  const year = needYear ? await query(date.startOf('year')) : {}
  const all = needAll ? await query(dayjs(await LedgerStore.getFirstDate()).startOf('day')) : {}

  RangeStore.set({ year, all })
}
