<svelte:options runes={true} />

<script lang="ts">
  import dayjs from 'dayjs'

  import LedgerTools from '../ledger/ledger-tools'
  import Storage from '../storage/storage'
  import NPaths from '../../paths'
  import logsToTrackableUsage from '../usage/usage-utils'
  import { TrackableStore } from '../trackable/TrackableStore'
  import type { Trackable } from '../trackable/Trackable.class'
  import { LedgerStore } from '../ledger/LedgerStore'

  import {
    applyFilters,
    byWeekday,
    DAY_PARTS,
    emptyFilters,
    hourByMonth,
    levelScale,
    longestGap,
    paceByYear,
    SEASONS,
    sum,
    topDays,
    totalsByDay,
    totalsByYear,
    yearWeeks,
    type InsightEvent,
    type InsightFilters,
  } from './insights-data'

  const MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']
  const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

  // Trackers that count things (tick and value)
  const countable = $derived(
    Object.values($TrackableStore.trackables || {}).filter(
      (t: Trackable) => t.type === 'tracker' && ['tick', 'value'].includes(t.tracker?.type)
    ) as Array<Trackable>
  )

  const params = new URLSearchParams(window.location.search)
  let tag: string = $state(params.get('tag') ? `#${params.get('tag').replace(/^#/, '')}` : '')
  $effect(() => {
    // Default to a tracker whose button counts beyond today, else the first one
    if (!tag && countable.length) {
      tag = (countable.find((t) => t.tracker?.count_range) || countable[0]).tag
    }
  })
  const trackable = $derived(countable.find((t) => t.tag === tag))
  const color = $derived(trackable?.color || '#00BCD4')

  let events: Array<InsightEvent> = $state([])
  let loading = $state(false)
  let loadedFor = ''

  const load = async (forTag: string) => {
    loading = true
    const tools = new LedgerTools(Storage, NPaths.storage.book)
    const first = dayjs(await LedgerStore.getFirstDate()).startOf('day')
    const result: any = await tools.query({ start: first, end: dayjs().endOf('day'), caller: 'insights' })
    const usage = logsToTrackableUsage(result.logs, {
      trackables: $TrackableStore.trackables,
      caller: 'insights',
    })[forTag]
    events = usage ? usage.dates.map((d, i) => ({ t: d.toDate(), v: usage.values[i] })) : []
    loading = false
  }

  $effect(() => {
    if (tag && tag !== loadedFor) {
      loadedFor = tag
      load(tag)
    }
  })

  // Filters
  let filters: InsightFilters = $state(emptyFilters())
  const toggle = <T,>(list: Array<T>, item: T): Array<T> =>
    list.includes(item) ? list.filter((i) => i !== item) : [...list, item]
  let showFilters = $state(false)
  const filterCount = $derived(
    filters.years.length +
      filters.seasons.length +
      filters.weekdays.length +
      filters.dayParts.length +
      (filters.from ? 1 : 0) +
      (filters.to ? 1 : 0)
  )
  const filtersOn = $derived(
    filters.years.length + filters.seasons.length + filters.weekdays.length + filters.dayParts.length > 0 ||
      !!filters.from ||
      !!filters.to
  )

  const allYears = $derived(totalsByYear(events).map((y) => y.year))
  const filtered = $derived(applyFilters(events, filters))

  // Panels
  const total = $derived(sum(filtered))
  const years = $derived(totalsByYear(filtered))
  const maxYear = $derived(Math.max(1, ...years.map((y) => y.total)))
  const activeDays = $derived(totalsByDay(filtered).size)
  const gap = $derived(longestGap(filtered))

  const now = new Date()
  const pace = $derived(paceByYear(filtered, now))
  const thisYear = now.getFullYear()
  const paceThis = $derived(pace.find((p) => p.year === thisYear))
  const pastPace = $derived(pace.filter((p) => p.year !== thisYear))
  const pastAvg = $derived(
    pastPace.length ? Math.round(pastPace.reduce((a, p) => a + p.byToday, 0) / pastPace.length) : 0
  )
  const paceMax = $derived(Math.max(1, ...pace.map((p) => p.total)))
  const todayIndex = $derived(
    Math.round((new Date(thisYear, now.getMonth(), now.getDate()).getTime() - new Date(thisYear, 0, 1).getTime()) / 86400000)
  )
  const pacePath = (cumulative: Array<number>, upTo?: number) => {
    const pts = cumulative
      .slice(0, upTo === undefined ? 365 : upTo + 1)
      .map((v, i) => `${((i / 364) * 300).toFixed(1)},${(100 - (v / paceMax) * 100).toFixed(1)}`)
    return pts.length ? `M${pts.join('L')}` : ''
  }

  const daily = $derived(totalsByDay(filtered))
  const dayLevel = $derived(levelScale([...daily.values()]))
  const calendarYears = $derived([...years].reverse().map((y) => y.year))

  const hourGrid = $derived(hourByMonth(filtered))
  const hourLevel = $derived(levelScale(hourGrid.flat()))
  const weekdays = $derived(byWeekday(filtered))
  const maxWeekday = $derived(Math.max(1, ...weekdays))
  const busiest = $derived(topDays(filtered, 10))

  const fmt = (n: number) => n.toLocaleString()
  const longDate = (k: string) => dayjs(k).format('ddd, MMM D, YYYY')
  const hourLabel = (h: number) => (h === 0 ? '12a' : h < 12 ? `${h}a` : h === 12 ? '12p' : `${h - 12}p`)
  const cellOpacity = [0, 0.25, 0.5, 0.75, 1]

  let picked: { day: string; total: number } | undefined = $state(undefined)

  // Theme classes go in markup: dark: variants don't work in this component's scoped CSS
  const CARD = 'ins-card bg-white dark:bg-gray-900'
  const FIELD = 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700'
  const CHIP = 'chip border-gray-200 dark:border-gray-700'
  const TRACK = 'ins-bar-track bg-gray-100 dark:bg-gray-800'
  const EMPTY = 'bg-gray-100 dark:bg-gray-800'
</script>

<div class="insights px-3 pb-24 pt-3 mx-auto w-full" style="max-width: 760px; --c:{color}">
  <!-- Tracker picker -->
  <div class="flex items-center gap-2 mb-3">
    <span class="text-3xl">{trackable?.emoji || '📈'}</span>
    <select class="ins-select {FIELD} flex-grow" bind:value={tag} aria-label="Tracker">
      {#each countable as t}
        <option value={t.tag}>{t.label}</option>
      {/each}
    </select>
  </div>

  <!-- Filters -->
  <section class={CARD}>
    <div class="flex items-center justify-between">
      <button class="flex-1 text-left" onclick={() => (showFilters = !showFilters)} aria-expanded={showFilters}>
        <h2 class="ins-h mb-0">Filters {showFilters ? '▾' : '▸'}</h2>
        {#if !showFilters}
          <div class="text-xs opacity-60">{filtersOn ? `${filterCount} on` : 'Years, seasons, weekdays, time of day, dates'}</div>
        {/if}
      </button>
      {#if filtersOn}
        <button class="ins-link" onclick={() => (filters = emptyFilters())}>Reset</button>
      {/if}
    </div>
    {#if showFilters}
    <div class="mt-3"></div>
    <div class="ins-chips">
      {#each allYears as y}
        <button class={CHIP} class:on={filters.years.includes(y)} onclick={() => (filters.years = toggle(filters.years, y))}>{y}</button>
      {/each}
    </div>
    <div class="ins-chips">
      {#each SEASONS as s}
        <button class={CHIP} class:on={filters.seasons.includes(s.id)} onclick={() => (filters.seasons = toggle(filters.seasons, s.id))}>{s.label}</button>
      {/each}
    </div>
    <div class="ins-chips">
      {#each WEEKDAYS as w, i}
        <button class={CHIP} class:on={filters.weekdays.includes(i)} onclick={() => (filters.weekdays = toggle(filters.weekdays, i))}>{w}</button>
      {/each}
    </div>
    <div class="ins-chips">
      {#each DAY_PARTS as p}
        <button class={CHIP} class:on={filters.dayParts.includes(p.id)} onclick={() => (filters.dayParts = toggle(filters.dayParts, p.id))}>{p.label}</button>
      {/each}
    </div>
    <div class="flex gap-2 items-center text-sm mt-1">
      <label class="flex-1 min-w-0">From <input class="ins-date {FIELD}" type="date" bind:value={filters.from} /></label>
      <label class="flex-1 min-w-0">To <input class="ins-date {FIELD}" type="date" bind:value={filters.to} /></label>
    </div>
    {/if}
  </section>

  {#if loading}
    <div class="{CARD} text-center opacity-60">Reading every log…</div>
  {:else if !events.length}
    <div class="{CARD} text-center opacity-60">No logs for this tracker yet.</div>
  {:else}
    <!-- Totals -->
    <section class={CARD}>
      <h2 class="ins-h">Totals</h2>
      <div class="flex items-end gap-6 mb-3 flex-wrap">
        <div>
          <div class="ins-big">{fmt(total)}</div>
          <div class="ins-sub">{filtersOn ? 'matching filters' : 'all time'}</div>
        </div>
        <div>
          <div class="ins-mid">{fmt(activeDays)}</div>
          <div class="ins-sub">days with any</div>
        </div>
        {#if gap.days > 0}
          <div>
            <div class="ins-mid">{fmt(gap.days)}</div>
            <div class="ins-sub">longest break (days)</div>
          </div>
        {/if}
      </div>
      {#each years as y}
        <div class="ins-row">
          <span class="w-12 shrink-0 tabular-nums">{y.year}</span>
          <span class={TRACK}><span class="ins-bar" style="width:{(y.total / maxYear) * 100}%"></span></span>
          <span class="w-14 text-right tabular-nums">{fmt(y.total)}</span>
        </div>
      {/each}
    </section>

    <!-- Pace -->
    {#if paceThis || pastPace.length}
      <section class={CARD}>
        <h2 class="ins-h">Pace by {dayjs(now).format('MMM D')}</h2>
        {#if paceThis}
          <p class="text-sm mb-2">
            <b>{fmt(paceThis.byToday)}</b> in {thisYear} so far{#if pastPace.length}, vs <b>{fmt(pastAvg)}</b> on average by this date in other years
              ({paceThis.byToday >= pastAvg ? 'ahead' : 'behind'} by {fmt(Math.abs(paceThis.byToday - pastAvg))}){/if}.
          </p>
        {/if}
        <svg viewBox="0 0 300 104" class="w-full" style="height:180px" preserveAspectRatio="none" role="img" aria-label="Running total by day of year">
          {#each pastPace as p}
            <path d={pacePath(p.cumulative)} fill="none" stroke="currentColor" stroke-opacity="0.25" stroke-width="1" vector-effect="non-scaling-stroke" />
          {/each}
          {#if paceThis}
            <path d={pacePath(paceThis.cumulative, todayIndex)} fill="none" stroke="var(--c)" stroke-width="3" vector-effect="non-scaling-stroke" />
          {/if}
          <line x1={(todayIndex / 364) * 300} x2={(todayIndex / 364) * 300} y1="0" y2="100" stroke="currentColor" stroke-opacity="0.3" stroke-dasharray="2 2" vector-effect="non-scaling-stroke" />
        </svg>
        <div class="flex justify-between text-xs opacity-60 mb-2"><span>Jan</span><span>Jul</span><span>Dec</span></div>
        <div class="ins-table">
          {#each [...pace].reverse() as p}
            <div class="ins-row text-sm">
              <span class="w-12 shrink-0 tabular-nums" class:font-bold={p.year === thisYear}>{p.year}</span>
              <span class="flex-1 opacity-70">by {dayjs(now).format('MMM D')}</span>
              <span class="w-14 text-right tabular-nums">{fmt(p.byToday)}</span>
            </div>
          {/each}
        </div>
      </section>
    {/if}

    <!-- Calendar heatmap -->
    <section class={CARD}>
      <h2 class="ins-h">Every day</h2>
      {#if picked}
        <p class="text-sm mb-2"><b>{longDate(picked.day)}</b>: {fmt(picked.total)}</p>
      {:else}
        <p class="text-sm mb-2 opacity-60">Tap a day to see its count.</p>
      {/if}
      {#each calendarYears as y}
        <div class="mb-3">
          <div class="text-xs font-bold mb-1 tabular-nums">{y}</div>
          <div class="ins-cal">
            {#each yearWeeks(y) as week}
              <div class="ins-week">
                {#each week as k}
                  {#if k}
                    {@const v = daily.get(k) || 0}
                    <button
                      class="ins-day {EMPTY}"
                      class:picked={picked?.day === k}
                      style={v ? `background:var(--c);opacity:${cellOpacity[dayLevel(v)]}` : ''}
                      title="{longDate(k)}: {v}"
                      aria-label="{longDate(k)}: {v}"
                      onclick={() => (picked = { day: k, total: v })}
                    ></button>
                  {:else}
                    <span class="ins-day blank"></span>
                  {/if}
                {/each}
              </div>
            {/each}
          </div>
        </div>
      {/each}
    </section>

    <!-- When -->
    <section class={CARD}>
      <h2 class="ins-h">When</h2>
      <p class="text-sm mb-2 opacity-60">Hour of the day by month</p>
      <div class="ins-hours">
        <span></span>
        {#each MONTHS as m}<span class="text-center text-xs opacity-60">{m}</span>{/each}
        {#each hourGrid as row, h}
          <span class="text-right pr-1 text-xs opacity-60 tabular-nums">{h % 3 === 0 ? hourLabel(h) : ''}</span>
          {#each row as v, m}
            <span
              class="ins-hour {EMPTY}"
              style={v ? `background:var(--c);opacity:${cellOpacity[hourLevel(v)]}` : ''}
              title="{hourLabel(h)} in {dayjs().month(m).format('MMMM')}: {v}"
            ></span>
          {/each}
        {/each}
      </div>

      <p class="text-sm mt-4 mb-2 opacity-60">Day of the week</p>
      {#each weekdays as v, i}
        <div class="ins-row text-sm">
          <span class="w-12 shrink-0">{WEEKDAYS[i]}</span>
          <span class={TRACK}><span class="ins-bar" style="width:{(v / maxWeekday) * 100}%"></span></span>
          <span class="w-14 text-right tabular-nums">{fmt(v)}</span>
        </div>
      {/each}

      <p class="text-sm mt-4 mb-2 opacity-60">Busiest days</p>
      {#each busiest as d, i}
        <div class="ins-row text-sm">
          <span class="w-6 shrink-0 opacity-60 tabular-nums">{i + 1}</span>
          <span class="flex-1">{longDate(d.day)}</span>
          <span class="w-14 text-right tabular-nums font-bold">{fmt(d.total)}</span>
        </div>
      {/each}
    </section>
  {/if}
</div>

<style lang="postcss">
  .insights {
    color: var(--color-solid, inherit);
  }
  .ins-card {
    @apply rounded-2xl p-4 mb-3 shadow-sm;
  }
  .ins-h {
    @apply text-base font-bold mb-2;
  }
  .ins-big {
    @apply text-4xl font-bold leading-none;
    color: var(--c);
    font-variant-numeric: tabular-nums;
  }
  .ins-mid {
    @apply text-2xl font-bold leading-none;
    font-variant-numeric: tabular-nums;
  }
  .ins-sub {
    @apply text-xs opacity-60 mt-1;
  }
  .ins-link {
    @apply text-sm font-semibold;
    color: var(--c);
  }
  .ins-select,
  .ins-date {
    @apply rounded-xl px-3 py-2 border text-base;
  }
  .ins-date {
    @apply w-full mt-1 text-sm;
    min-width: 0;
    max-width: 100%;
  }
  .ins-chips {
    @apply flex flex-wrap gap-1 mb-2;
  }
  .chip {
    @apply text-sm px-3 py-1 rounded-full border;
  }
  .chip.on {
    background: var(--c);
    border-color: var(--c);
    color: white;
  }
  .ins-row {
    @apply flex items-center gap-2 py-1;
  }
  .ins-bar-track {
    @apply flex-1 h-3 rounded-full overflow-hidden;
  }
  .ins-bar {
    display: block;
    height: 100%;
    background: var(--c);
    border-radius: 999px;
  }
  .ins-cal {
    display: flex;
    gap: 2px;
    overflow-x: auto;
  }
  .ins-week {
    display: flex;
    flex-direction: column;
    gap: 2px;
    flex: 1 0 4px;
    max-width: 12px;
  }
  .ins-day {
    display: block;
    aspect-ratio: 1;
    width: 100%;
    border-radius: 2px;
  }
  .ins-day.blank {
    background: transparent;
  }
  .ins-day.picked {
    outline: 2px solid var(--c);
    outline-offset: 1px;
    opacity: 1 !important;
  }
  .ins-hours {
    display: grid;
    grid-template-columns: 2.2rem repeat(12, 1fr);
    gap: 2px;
  }
  .ins-hour {
    display: block;
    height: 12px;
    border-radius: 2px;
  }
</style>
