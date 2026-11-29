import type NLog from './nomie-log'

/**
 * Bursts: runs of quick one-tracker logs (a sneeze fit, say) that read better as
 * one card than as a card per tap. Lists keep their own order; this only groups
 * neighbours.
 */

export const BURST_GAP_MS = 5 * 60 * 1000

export type LogGroup = {
  // The tracker tag for a burst, or a per-log key for anything that stands alone
  key: string
  burst: boolean
  logs: Array<NLog>
}

/**
 * The tracker tag a log can be grouped under, or undefined when it has to stand alone:
 * pinned logs, logs with any words, and logs with more than one item keep their own card.
 */
export const burstTag = (log: NLog): string | undefined => {
  if (!log || log.pinned) return undefined
  const tokens = (log.elements || []).filter((t) => t.type !== 'line-break' && `${t.raw ?? ''}`.trim() !== '')
  if (tokens.length !== 1 || tokens[0].type !== 'tracker') return undefined
  return tokens[0].id
}

const timeOf = (log: NLog): number => new Date(log.end).getTime()

export const groupBursts = (logs: Array<NLog>, gapMs: number = BURST_GAP_MS): Array<LogGroup> => {
  const groups: Array<LogGroup> = []
  let current: LogGroup | undefined
  for (const log of logs || []) {
    const tag = burstTag(log)
    const prev = current?.logs[current.logs.length - 1]
    if (tag && current && current.key === tag && prev && Math.abs(timeOf(log) - timeOf(prev)) <= gapMs) {
      current.logs.push(log)
      current.burst = true
      continue
    }
    // Standalone logs get a key no tracker tag can have, so nothing joins them
    current = { key: tag || `\u0000${log._id}`, burst: false, logs: [log] }
    groups.push(current)
  }
  return groups
}

/** First and last time in a group, whichever order the list is in */
export const groupSpan = (group: LogGroup): { start: Date; end: Date } => {
  const times = group.logs.map(timeOf)
  return { start: new Date(Math.min(...times)), end: new Date(Math.max(...times)) }
}
