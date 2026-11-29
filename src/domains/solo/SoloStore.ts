import { derived, get, writable } from 'svelte/store'
import dayjs from 'dayjs'
import { Prefs } from '../preferences/Preferences'
import { TrackableStore } from '../trackable/TrackableStore'
import { isHiddenTrackable, toTrackableArray } from '../trackable/trackable-utils'
import type { Trackable } from '../trackable/Trackable.class'
import NLog from '../nomie-log/nomie-log'
import { LedgerStore, saveLog } from '../ledger/LedgerStore'
import LedgerTools from '../ledger/ledger-tools'
import Storage from '../storage/storage'
import NPaths from '../../paths'
import { parseNumber } from '../../utils/parseNumber/parseNumber'
import { onTrackerTap } from '../tracker/input/TrackerInputStore'
import type { InsightEvent } from '../insights/insights-data'

/**
 * The one-tracker app: when someone tracks a single thing (Chris: sneezes),
 * Today / Story / Log replace the general Nomie tabs.
 *
 * Prefs.soloMode: undefined = automatic (on when exactly one tracker is visible),
 * 'on' or 'off' to force it.
 */

export type SoloModeState = { on: boolean; trackable?: Trackable }

const visibleTrackers = (trackables: any): Array<Trackable> =>
  toTrackableArray(trackables || {}).filter((t) => t.type === 'tracker' && !isHiddenTrackable(t))

export const SoloMode = derived([Prefs, TrackableStore], ([$Prefs, $TrackableStore]): SoloModeState => {
  const visible = visibleTrackers($TrackableStore?.trackables)
  const pref = $Prefs?.soloMode
  if (pref === 'off' || !visible.length) return { on: false }
  if (pref === 'on') {
    return { on: true, trackable: visible.find((t) => t.tracker?.count_range) || visible[0] }
  }
  return visible.length === 1 ? { on: true, trackable: visible[0] } : { on: false }
})

// Events and logs for the solo tracker

export type SoloEntry = { log: NLog; t: Date; v: number }

export type SoloDataState = {
  tag?: string
  loaded: boolean
  loading: boolean
  entries: Array<SoloEntry> // oldest first
}

export const SoloData = writable<SoloDataState>({ loaded: false, loading: false, entries: [] })

/** Plain { t, v } events, for the number crunching in solo-data */
export const SoloEvents = derived(SoloData, ($d): Array<InsightEvent> => $d.entries.map((e) => ({ t: e.t, v: e.v })))

const valueIn = (log: NLog, tag: string, trackable?: Trackable): number => {
  const id = tag.replace(/^#/, '')
  return (log.elements || [])
    .filter((t) => t.type === 'tracker' && t.id === id)
    .reduce((sum, t) => sum + (parseNumber(t.value as any) || trackable?.tracker?.default || 1), 0)
}

let loadId = 0
export const loadSolo = async (trackable: Trackable) => {
  const id = ++loadId
  SoloData.update((s) => ({ ...s, loading: true, tag: trackable.tag }))
  const tools = new LedgerTools(Storage, NPaths.storage.book)
  const first = dayjs(await LedgerStore.getFirstDate()).startOf('day')
  const result: any = await tools.query({ start: first, end: dayjs().endOf('day'), caller: 'solo' })
  if (id !== loadId) return
  const entries: Array<SoloEntry> = []
  ;(result?.logs || []).forEach((raw: any) => {
    const log = raw instanceof NLog ? raw : new NLog(raw)
    const v = valueIn(log, trackable.tag, trackable)
    if (v) entries.push({ log, t: new Date(log.end), v })
  })
  entries.sort((a, b) => a.t.getTime() - b.t.getTime())
  SoloData.set({ tag: trackable.tag, loaded: true, loading: false, entries })
}

// Reload when logs change elsewhere (sync, the log editor), but not for our own taps
let quietUntil = 0
let reloadTimer: any
let lastHash: string | undefined
LedgerStore.subscribe((s: any) => {
  if (!s?.hash || s.hash === lastHash) return
  lastHash = s.hash
  if (Date.now() < quietUntil) return
  const solo = get(SoloMode)
  if (!solo.on || !solo.trackable || !get(SoloData).loaded) return
  clearTimeout(reloadTimer)
  reloadTimer = setTimeout(() => loadSolo(solo.trackable), 1500)
})

// Taps: saved one after another so quick taps never race on the same book

let queue: Promise<any> = Promise.resolve()
const pending = new Map<string, Promise<any>>()

export type TapResult = { log: NLog } | undefined

/**
 * Log one of the solo tracker. Tally trackers save at once; anything that needs a
 * value goes through the usual input sheet.
 */
export const tapSolo = async (trackable: Trackable): Promise<TapResult> => {
  const tracker = trackable.tracker
  if (tracker && tracker.type !== 'tick' && !tracker.default) {
    await onTrackerTap(tracker, get(TrackableStore).trackables)
    return undefined
  }
  const note = tracker?.default && tracker.type !== 'tick' ? `${trackable.tag}(${tracker.default})` : trackable.tag
  const log = new NLog({ note, end: new Date() })
  const entry: SoloEntry = { log, t: new Date(log.end), v: valueIn(log, trackable.tag, trackable) || 1 }
  SoloData.update((s) => ({ ...s, entries: [...s.entries, entry] }))

  quietUntil = Date.now() + 4000
  const job = queue.then(async () => {
    quietUntil = Date.now() + 4000
    await saveLog(log, { quiet: true })
  })
  queue = job.catch((e) => console.error('solo save failed', e))
  pending.set(log._id, job)
  job.finally(() => pending.delete(log._id))
  return { log }
}

/** Take back a tap (or any solo log) */
export const removeSolo = async (log: NLog) => {
  SoloData.update((s) => ({ ...s, entries: s.entries.filter((e) => e.log._id !== log._id) }))
  quietUntil = Date.now() + 4000
  const waitFor = pending.get(log._id) || Promise.resolve()
  const job = queue.then(async () => {
    await waitFor.catch(() => {})
    quietUntil = Date.now() + 4000
    await LedgerStore.deleteLogs([log])
  })
  queue = job.catch((e) => console.error('solo delete failed', e))
  return job
}

export const setSoloMode = (mode: 'on' | 'off' | undefined) => {
  Prefs.update((p) => ({ ...p, soloMode: mode }))
}
