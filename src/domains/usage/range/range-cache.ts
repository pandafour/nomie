import type { TrackableUsageMap } from '../trackable-usage.class'

/**
 * Past calendar years rarely change, so the all-time count reads each one once
 * per session instead of on every tap. Anything that edits or deletes a log,
 * or saves one into a past year, clears this (see LedgerStore).
 * No imports from the ledger here, so LedgerStore can use it without a cycle.
 */
const pastYears = new Map<string, TrackableUsageMap>()

export const getCachedYear = (key: string): TrackableUsageMap | undefined => pastYears.get(key)

export const setCachedYear = (key: string, usage: TrackableUsageMap) => {
  pastYears.set(key, usage)
}

export const invalidatePastYears = () => {
  pastYears.clear()
}
