<svelte:options runes={true} />

<script lang="ts">
  import { createEventDispatcher } from 'svelte'

  import { LedgerStore } from '../ledger/LedgerStore'

  import ShortcutButton from '../../components/shortcut-button/shortcut-button.svelte'

  import Counter from '../../components/counter/counter.svelte'

  import time from '../../utils/time/time'

  import type { Trackable } from '../trackable/Trackable.class'
  import { Prefs } from '../preferences/Preferences'
  import { loadToday, TodayStore } from '../usage/today/TodayStore'
  import { loadRanges, rangeOf, RangeStore } from '../usage/range/RangeStore'
  import { TrackableStore } from '../trackable/TrackableStore'

  import { UsageLast } from '../usage/UsageStore'
  import { removePrefix } from '../../utils/text/text'
  import IonIcon from '../../components/icon/ion-icon.svelte'
  import AddIcon from '../../n-icons/AddIcon.svelte'

  const { trackables = [], hideMore = false, hideAdd = false, searching = false } = $props<{
    trackables?: Array<Trackable>
    hideMore?: boolean
    hideAdd?: boolean
    searching?: boolean
  }>()

  const dispatch = createEventDispatcher()

  let lastLedgerHash = $state('')
  let isLoading = $state(false)

  $effect(() => {
    if ($LedgerStore.hash !== lastLedgerHash && !isLoading) {
      isLoading = true
      lastLedgerHash = $LedgerStore.hash
      Promise.resolve().then(() => {
        loadToday({ knownTrackables: $TrackableStore.trackables, date: $TodayStore.date })
        loadRanges({ knownTrackables: $TrackableStore.trackables, date: $TodayStore.date })
        isLoading = false
      })
    }
  })

  // Reload range totals when a tracker's count setting changes (no new log needed)
  let lastRangeKey = ''
  $effect(() => {
    const key = Object.values($TrackableStore.trackables || {})
      .map((t: Trackable) => `${t.tag}:${rangeOf(t)}`)
      .join(',')
    if (key !== lastRangeKey) {
      lastRangeKey = key
      loadRanges({ knownTrackables: $TrackableStore.trackables, date: $TodayStore.date })
    }
  })

  // Trackers set to count this year or all time show that total instead of today's
  const buttonValue = (trackable: Trackable) => {
    const range = rangeOf(trackable)
    const usage = range === 'day' ? $TodayStore.usage : $RangeStore[range]
    const value = usage[trackable.tag] ? usage[trackable.tag].displayValue : undefined
    // Big totals read better with separators: 5281 -> 5,281
    return range !== 'day' && /^\d{4,}$/.test(`${value}`) ? Number(value).toLocaleString() : value
  }

  // Small label next to the number, so a year or all-time total isn't mistaken for today
  const buttonValueLabel = (trackable: Trackable) => {
    const range = rangeOf(trackable)
    if (range === 'year') return `in ${$TodayStore.date.year()}`
    if (range === 'all') return 'all time'
    return undefined
  }

  const buttonSubtitle = (trackable: Trackable) => {
    const range = rangeOf(trackable)
    const ago = $UsageLast[trackable.tag] ? time.fromNow($UsageLast[trackable.tag]?.d) : undefined
    if (range === 'day') return ago
    const today = $TodayStore.usage[trackable.tag]?.displayValue
    const isToday = $TodayStore.date.isSame(new Date(), 'day')
    const todayText = today ? `${today} ${isToday ? 'today' : $TodayStore.date.format('MMM D')}` : undefined
    return [todayText, ago].filter(Boolean).join(' · ') || undefined
  }

  // A board with a single tracker shows it as one big button across the row
  const hero = $derived(
    !searching && !$Prefs.compactTrackers && trackables.filter((t: Trackable) => t && t.tag).length === 1
  )

  // What floats up from the button when a one-tap tracker logs
  const buttonTapLabel = (trackable: Trackable) => {
    const tracker = trackable.tracker
    if (trackable.type !== 'tracker' || !tracker?.one_tap) return undefined
    if (tracker.type === 'tick') return '+1'
    return tracker.default ? `+${trackable.formatValue(tracker.default)}` : undefined
  }
</script>

<!-- Short Cut Button Style -->
{#if !trackables.length}
  <slot name="no-results" />
{/if}
<div class="item-grid" class:hero-grid={hero}>
  {#each trackables as trackable, index}
    {#if trackable && trackable.tag}
      <ShortcutButton
        compact={$Prefs.compactTrackers}
        {hero}
        id="{trackable.type}-{`${trackable.tag}`.replace(/(\#|\@|\+)/gi, '')}"
        title={trackable.label}
        hoursUsed={$TodayStore.usage[trackable.tag] ? $TodayStore.usage[trackable.tag].hours : []}
        subtitle={buttonSubtitle(trackable)}
        emoji={trackable.emoji}
        avatar={trackable.avatar}
        value={buttonValue(trackable)}
        valueLabel={buttonValueLabel(trackable)}
        spark={$RangeStore.recent[trackable.tag]}
        tapLabel={buttonTapLabel(trackable)}
        oneTap={trackable.tracker?.one_tap}
        color={trackable.color}
        on:longpress={() => {
          dispatch('longpress', trackable)
        }}
        className="{trackable.type}-{removePrefix(trackable.tag)} tracker-board-button"
        {hideMore}
        on:click={() => {
          dispatch('tap', trackable)
        }}
        on:more={() => {
          dispatch('more', trackable)
        }}
      >
        <div slot="subtitle">
          {#if trackable.tracker?.started}
            <Counter initialDuration={trackable.tracker.timeTracked} started={trackable.tracker.started} color={trackable.tracker.color} />
          {/if}
        </div>
      </ShortcutButton>
    {/if}
  {/each}

  {#if !hideAdd && !searching && hero}
    <button
      class="hero-add"
      on:click={() => {
        dispatch('add')
      }}
    >
      <IonIcon icon={AddIcon} size={16} />
      <span>Add a tracker</span>
    </button>
  {:else if !hideAdd && !searching}
    <button
      class="addButton filler border border-gray-500 rounded-2xl flex items-center justify-center opacity-25 hover:opacity-100 {$Prefs.compactTrackers
        ? 'h-14'
        : 'h-32'}"
      on:click={() => {
        dispatch('add')
      }}
    >
      <IonIcon className="text-gray-500" icon={AddIcon} />
    </button>
  {/if}
</div>

<style lang="postcss" global>
  .item-grid.hero-grid {
    grid-template-columns: minmax(0, 1fr) !important;
    max-width: 34rem;
    margin-left: auto;
    margin-right: auto;
    @apply px-3 pt-3;
  }
  .item-grid.hero-grid .hero-add {
    @apply flex items-center justify-center gap-1.5 mx-auto mt-2 px-4 py-2 rounded-full;
    @apply text-sm font-medium text-gray-500;
    @apply opacity-70 hover:opacity-100 focus:outline-none;
  }
  .tracker-list-item.in-note .tracker-label {
    font-weight: bold;
    color: var(--tracker-color);
  }
  .tracker-list-item .highlight {
    position: absolute;
    left: 3px;
    top: 6px;
    bottom: 6px;
    width: 3px;
    border-radius: 2px;
  }
  .tracker-list-item.no-value {
    background-color: transparent;
  }
  .tracker-list-item.no-value .highlight {
    display: none;
  }
</style>
