<svelte:options runes={true} />

<script lang="ts">
  import ListItemLog from './list-item-log.svelte'
  import IonIcon from '../icon/ion-icon.svelte'
  import TrackableAvatar from '../avatar/trackable-avatar.svelte'
  import { ChevronDownOutline } from '../icon/nicons'
  import { TrackableStore } from '../../domains/trackable/TrackableStore'
  import { tokenToTrackable } from '../../modules/tokenizer/tokenToTrackable'
  import { getDateFormats } from '../../domains/preferences/Preferences'
  import { parseNumber } from '../../utils/parseNumber/parseNumber'
  import { groupBursts, groupSpan, type LogGroup } from '../../domains/nomie-log/log-bursts'
  import type NLog from '../../domains/nomie-log/nomie-log'
  import type { Trackable } from '../../domains/trackable/Trackable.class'
  import dayjs from 'dayjs'

  /**
   * A list of logs where quick runs of the same one-tap tracker collapse into one
   * card (tap to open the single logs and edit them).
   */
  const {
    logs = [],
    hideTrackables = false,
    itemClass = '',
  } = $props<{ logs?: Array<NLog>; hideTrackables?: boolean; itemClass?: string }>()

  const groups = $derived(groupBursts(logs))
  let open = $state<{ [key: string]: boolean }>({})

  const dateFormats = getDateFormats()

  const groupId = (group: LogGroup) => `${group.key}-${group.logs[0]._id}`

  type BurstInfo = {
    trackable?: Trackable
    label: string
    total: string
    count: number
    when: string
    duration: string
    dots: Array<number>
  }

  const describe = (group: LogGroup): BurstInfo => {
    const token = group.logs[0].elements.find((t) => t.type === 'tracker')
    const trackable: Trackable | undefined = token ? tokenToTrackable(token, $TrackableStore.trackables) : undefined
    const values = group.logs.map((l) => {
      const t = l.elements.find((e) => e.type === 'tracker')
      const v = parseNumber(t?.value as any)
      return v || trackable?.tracker?.default || 1
    })
    const tally = trackable ? trackable.tallyValues(values) : values.reduce((a, b) => a + b, 0)
    const { start, end } = groupSpan(group)
    const span = end.getTime() - start.getTime()
    const minutes = Math.round(span / 60000)
    const fmt = (d: Date) => dayjs(d).format(dateFormats.time)
    return {
      trackable,
      label: trackable?.label || token?.id || 'Burst',
      total: trackable ? `${trackable.formatValue(tally)}` : `${tally}`,
      count: group.logs.length,
      when: `${fmt(start)} – ${fmt(end)}`,
      duration: minutes < 1 ? `${Math.max(1, Math.round(span / 1000))} sec` : `${minutes} min`,
      // Where each log falls inside the burst, 0..1; spread evenly if they share a time
      dots: group.logs.map((l, i) =>
        span > 999 ? (new Date(l.end).getTime() - start.getTime()) / span : (i + 0.5) / group.logs.length
      ),
    }
  }
</script>

{#each groups as group (groupId(group))}
  {#if !group.burst}
    <div class={itemClass}>
      <ListItemLog log={group.logs[0]} {hideTrackables} />
    </div>
  {:else}
    {@const info = describe(group)}
    {@const id = groupId(group)}
    <div class={itemClass}>
      <div class="note-bubble log-burst" style="--burst-color:{info.trackable?.color || '#3b82f6'}">
        <button
          type="button"
          class="burst-head"
          aria-expanded={open[id] ? 'true' : 'false'}
          on:click={() => (open = { ...open, [id]: !open[id] })}
        >
          <span class="burst-avatar">
            {#if info.trackable}
              <TrackableAvatar trackable={info.trackable} size={30} />
            {/if}
          </span>
          <span class="flex-grow min-w-0 text-left">
            <span class="flex items-baseline gap-2">
              <span class="burst-label truncate">{info.label}</span>
              <span class="burst-total">{info.total}</span>
            </span>
            <span class="burst-when">{info.when} · {info.count} in {info.duration}</span>
          </span>
          <span class="burst-chevron" class:burst-chevron-open={open[id]}>
            <IonIcon icon={ChevronDownOutline} size={18} />
          </span>
        </button>
        <svg class="burst-rhythm" viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden="true">
          <line x1="0" y1="6" x2="100" y2="6" class="burst-rhythm-line" vector-effect="non-scaling-stroke" />
        </svg>
        <div class="burst-dots" aria-hidden="true">
          {#each info.dots as dot}
            <span class="burst-dot" style="left:calc({(dot * 100).toFixed(2)}% - 4px)"></span>
          {/each}
        </div>
        {#if open[id]}
          <div class="burst-logs">
            {#each group.logs as log (log._id)}
              <ListItemLog {log} {hideTrackables} className="burst-child" />
            {/each}
          </div>
        {/if}
      </div>
    </div>
  {/if}
{/each}

<style global lang="postcss">
  .log-burst {
    position: relative;
    border-left: 4px solid var(--burst-color);
  }
  .log-burst .burst-head {
    @apply flex items-center w-full gap-3;
    border-radius: 0.5rem;
  }
  .log-burst .burst-head:focus {
    outline: none;
  }
  .log-burst .burst-head:focus-visible {
    outline: 2px solid var(--burst-color);
    outline-offset: 4px;
  }
  .log-burst .burst-avatar {
    @apply flex-shrink-0 flex items-center justify-center;
  }
  .log-burst .burst-label {
    @apply font-semibold text-base text-gray-900 dark:text-gray-100;
  }
  .log-burst .burst-total {
    font-size: 1.35rem;
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1;
    color: var(--burst-color);
    font-variant-numeric: tabular-nums;
  }
  .log-burst .burst-when {
    @apply block text-xs text-gray-500 mt-0.5 truncate;
  }
  .log-burst .burst-chevron {
    @apply flex-shrink-0 flex items-center justify-center w-6 h-6 text-gray-400;
    transition: transform 160ms ease;
  }
  .log-burst .burst-chevron-open {
    transform: rotate(180deg);
  }
  .log-burst .burst-rhythm {
    display: block;
    width: 100%;
    height: 12px;
    margin-top: 0.75rem;
  }
  .log-burst .burst-rhythm-line {
    stroke: var(--burst-color);
    stroke-opacity: 0.25;
    stroke-width: 2;
  }
  .log-burst .burst-dots {
    position: relative;
    height: 0;
  }
  .log-burst .burst-dot {
    position: absolute;
    top: -10px;
    width: 8px;
    height: 8px;
    border-radius: 9999px;
    background: var(--burst-color);
    opacity: 0.55;
  }
  .log-burst .burst-logs {
    @apply mt-3;
  }
  .log-burst .note-bubble.burst-child {
    @apply bg-transparent shadow-none rounded-none px-0 py-3;
    @apply border-t border-gray-200 dark:border-gray-800;
  }
  .log-burst .note-bubble.burst-child:last-child {
    @apply pb-0;
  }
</style>
