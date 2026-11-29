import { describe, expect, it } from 'vitest'
import NLog from './nomie-log'
import { burstTag, groupBursts, groupSpan } from './log-bursts'

const log = (note: string, iso: string, extra: any = {}) =>
  new NLog({ _id: `${note}-${iso}`, note, end: new Date(iso), ...extra })

describe('log bursts', () => {
  it('only plain one-tracker logs can join a burst', () => {
    expect(burstTag(log('#sneeze', '2026-06-04T20:00:00'))).toBe('sneeze')
    expect(burstTag(log('#sneeze(3)', '2026-06-04T20:00:00'))).toBe('sneeze')
    expect(burstTag(log('#sneeze big one', '2026-06-04T20:00:00'))).toBe(undefined)
    expect(burstTag(log('#sneeze #cough', '2026-06-04T20:00:00'))).toBe(undefined)
    expect(burstTag(log('#sneeze', '2026-06-04T20:00:00', { pinned: true }))).toBe(undefined)
    expect(burstTag(log('@mom', '2026-06-04T20:00:00'))).toBe(undefined)
  })

  it('groups neighbours a few minutes apart, in either order', () => {
    const asc = [
      log('#sneeze', '2026-06-04T20:00:00'),
      log('#sneeze', '2026-06-04T20:00:20'),
      log('#sneeze', '2026-06-04T20:04:00'),
      log('#sneeze', '2026-06-04T20:30:00'),
      log('#cough', '2026-06-04T20:31:00'),
      log('#sneeze with a note', '2026-06-04T20:31:30'),
      log('#sneeze', '2026-06-04T20:32:00'),
    ]
    const groups = groupBursts(asc)
    expect(groups.map((g) => [g.key.replace('\u0000', '!').split('-')[0], g.logs.length, g.burst])).toEqual([
      ['sneeze', 3, true],
      ['sneeze', 1, false],
      ['cough', 1, false],
      ['!#sneeze with a note', 1, false],
      ['sneeze', 1, false],
    ])
    expect(groupBursts([...asc].reverse()).map((g) => g.logs.length)).toEqual([1, 1, 1, 1, 3])

    const span = groupSpan(groups[0])
    expect(span.start).toEqual(new Date('2026-06-04T20:00:00'))
    expect(span.end).toEqual(new Date('2026-06-04T20:04:00'))
  })
})
