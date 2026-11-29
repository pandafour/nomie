<svelte:options runes={true} />

<script lang="ts">
  import Avatar from '../../components/avatar/avatar.svelte'
  import dayjs from 'dayjs'
  import type { Dayjs } from 'dayjs'

  import Container from '../../components/container/container.svelte'
  import Text from '../../components/text/text.svelte'
  import { Lang } from '../../store/lang'
  import { LedgerStore } from '../ledger/LedgerStore'
  import { uomSymbol } from '../uom/uom-utils'
  import { TrackableStore } from '../trackable/TrackableStore'
  import { tokenToTrackable } from '../../modules/tokenizer/tokenToTrackable'
  import { parseNumber } from '../../utils/parseNumber/parseNumber'
  import type { Token } from '../../modules/tokenizer/lite'

  /**
   * On This Day - Tracker Values
   * A table of the trackers logged on this day in earlier years.
   * Rows are trackers, columns are years, and "-" marks a year without a value.
   */

  const maxYears = 5

  const { date = new Date() } = $props<{ date?: Date | Dayjs }>()

  type YearColumn = { key: string; year: string; values: Map<string, string> }
  type TrackerRow = { tag: string; label: string; emoji?: string; color?: string; cells: Array<string> }

  let columns: Array<YearColumn> = $state([])
  let rows: Array<TrackerRow> = $state([])

  // The years are counted back from the day being viewed
  const loadColumns = async (viewed: Dayjs): Promise<Array<YearColumn>> => {
    const today = viewed
    const firstDate = await LedgerStore.getFirstDate()
    const yearsDiff = today.diff(firstDate, 'year')
    const results: Array<YearColumn> = []

    for (let y = 1; y <= Math.min(yearsDiff, maxYears); y++) {
      const day = today.subtract(y, 'year')
      const logs = await LedgerStore.getDay(day)

      // Each tracker's total for the day, added up (or averaged) the way the tracker counts
      const numbers = new Map<string, Array<number>>()
      const tokens = new Map<string, Token>()
      logs.forEach((log) => {
        log.elements.forEach((token) => {
          if (token.type !== 'tracker') return
          const trackable = tokenToTrackable(token, $TrackableStore.trackables)
          const hasValue = token.value !== undefined && token.value !== ''
          const n = hasValue ? parseNumber(token.value as any) : trackable?.tracker?.type === 'tick' ? 1 : NaN
          if (!Number.isFinite(n)) return
          numbers.set(token.id, [...(numbers.get(token.id) || []), n])
          if (!tokens.has(token.id)) tokens.set(token.id, token)
        })
      })
      const values = new Map<string, string>()
      numbers.forEach((nums, tag) => {
        const token = tokens.get(tag)
        const trackable = tokenToTrackable(token, $TrackableStore.trackables)
        const symbol = uomSymbol(token.uom)
        values.set(
          tag,
          trackable?.type === 'tracker'
            ? `${trackable.formatValue(trackable.tallyValues(nums))}`
            : `${nums.reduce((a, b) => a + b, 0)}${symbol ? ` ${symbol}` : ''}`
        )
      })

      // Years without any tracker values are left out of the table
      if (values.size) {
        results.push({ key: day.format('YYYY-MM-DD'), year: day.format('YYYY'), values })
      }
    }
    return results
  }

  /**
   * One row per tracker used in any of the years, with a cell per year
   */
  const buildRows = (cols: Array<YearColumn>): Array<TrackerRow> => {
    const tags = new Set<string>()
    cols.forEach((col) => col.values.forEach((_, tag) => tags.add(tag)))
    return [...tags].sort().map((tag) => {
      const trackable = $TrackableStore.trackables?.[`#${tag}`]
      return {
        tag,
        label: trackable?.label || `#${tag}`,
        emoji: trackable?.emoji,
        color: trackable?.color,
        cells: cols.map((col) => col.values.get(tag) ?? '-'),
      }
    })
  }

  // Reload whenever the viewed day changes; ignore results from days already left
  let latestLoad = 0
  $effect(() => {
    const viewed = dayjs(date)
    const load = ++latestLoad
    loadColumns(viewed).then((cols) => {
      if (load !== latestLoad) return
      columns = cols
      rows = buildRows(cols)
    })
  })
</script>

{#if rows.length}
  <section class="mt-3 bg-primary-500 bg-opacity-20">
    <Container className="px-4 pb-4">
      <div class="py-3 text-center text-gray-900 dark:text-gray-100">
        <Text bold className="text-gray-900 dark:text-gray-100">{Lang.t('on-this-day.trackers', 'This day in past years')}</Text>
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-sm text-gray-900 dark:text-gray-100">
          <thead>
            <tr>
              <th class="text-left font-medium py-2 pr-2">Tracker</th>
              {#each columns as col (col.key)}
                <th class="text-right font-medium py-2 pl-2 whitespace-nowrap">{col.year}</th>
              {/each}
            </tr>
          </thead>
          <tbody>
            {#each rows as row (row.tag)}
              <tr class="border-t border-black border-opacity-10">
                <td class="py-2 pr-2 text-left whitespace-nowrap">
                  <span class="inline-flex items-center gap-1.5">{#if row.emoji}<Avatar emoji={row.emoji} color={row.color} size={18} />{/if}{row.label}</span>
                </td>
                {#each row.cells as cell}
                  <td class="py-2 pl-2 text-right font-medium whitespace-nowrap">{cell}</td>
                {/each}
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </Container>
  </section>
{/if}
