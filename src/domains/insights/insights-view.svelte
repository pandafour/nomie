<svelte:options runes={true} />

<script lang="ts">
  import { isHiddenTrackable } from '../trackable/trackable-utils'
  import Avatar from '../../components/avatar/avatar.svelte'
  import dayjs from 'dayjs'

  import LedgerTools from '../ledger/ledger-tools'
  import Storage from '../storage/storage'
  import NPaths from '../../paths'
  import logsToTrackableUsage from '../usage/usage-utils'
  import { TrackableStore } from '../trackable/TrackableStore'
  import type { Trackable } from '../trackable/Trackable.class'
  import { LedgerStore } from '../ledger/LedgerStore'
  import time from '../../utils/time/time'

  import {
    activeDayStats,
    applyFilters,
    BURST_BUCKETS,
    bursts,
    byWeekday,
    DAY_PARTS,
    emptyFilters,
    glance,
    hourByMonth,
    hourOfDay,
    levelScale,
    longestGap,
    monthlyTotals,
    paceByYear,
    rollingAverage,
    seasonality,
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
  const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
  const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

  // Trackers that count things (tick and value)
  const countable = $derived(
    Object.values($TrackableStore.trackables || {}).filter(
      (t: Trackable) =>
        t.type === 'tracker' && ['tick', 'value'].includes(t.tracker?.type) && !isHiddenTrackable(t)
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

  let loadId = 0
  const load = async (forTag: string) => {
    const id = ++loadId
    loading = true
    const tools = new LedgerTools(Storage, NPaths.storage.book)
    const first = dayjs(await LedgerStore.getFirstDate()).startOf('day')
    const result: any = await tools.query({ start: first, end: dayjs().endOf('day'), caller: 'insights' })
    const usage = logsToTrackableUsage(result.logs, {
      trackables: $TrackableStore.trackables,
      caller: 'insights',
    })[forTag]
    // A newer load (another tracker, or a new log) started meanwhile: let it win
    if (id !== loadId) return
    events = usage ? usage.dates.map((d, i) => ({ t: d.toDate(), v: usage.values[i] })) : []
    loading = false
  }

  $effect(() => {
    if (tag && tag !== loadedFor) {
      loadedFor = tag
      load(tag)
    }
  })

  // Reload when a log is added, edited or deleted while the page is open
  let lastHash = $LedgerStore.hash
  $effect(() => {
    if ($LedgerStore.hash !== lastHash) {
      lastHash = $LedgerStore.hash
      if (loadedFor) load(loadedFor)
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
  const filtersOn = $derived(filterCount > 0)

  const allYears = $derived(totalsByYear(events).map((y) => y.year))
  const filtered = $derived(applyFilters(events, filters))

  const now = new Date()
  const thisYear = now.getFullYear()

  // At a glance (whole history, filters don't apply)
  const g = $derived(glance(events, now))
  const allTime = $derived(sum(events))
  const vsLastYear = $derived(
    g.lastYearByNow ? Math.round(((g.year - g.lastYearByNow) / g.lastYearByNow) * 100) : undefined
  )

  // Totals
  const total = $derived(sum(filtered))
  const years = $derived(totalsByYear(filtered))
  const maxYear = $derived(Math.max(1, ...years.map((y) => y.total)))
  const activeDays = $derived(totalsByDay(filtered).size)
  const gap = $derived(longestGap(filtered))
  const dayStats = $derived(activeDayStats(filtered))

  // Trend: month bars with a 12-month average line
  const months = $derived(monthlyTotals(filtered, now))
  const rolling = $derived(rollingAverage(months, 12))
  const TW = 300
  const TH = 100
  const trend = $derived.by(() => {
    const n = months.length
    if (!n) return undefined
    const GAP = 5
    const breaks = months.filter((m) => m.breakBefore).length
    const bw = (TW - breaks * GAP) / n
    const max = Math.max(1, ...months.map((m) => m.total))
    let x = 0
    const bars = months.map((m, i) => {
      if (m.breakBefore) x += GAP
      const bar = { ...m, x, w: bw, h: (m.total / max) * TH, avg: rolling[i] }
      x += bw
      return bar
    })
    const lines: Array<string> = []
    let cur = ''
    bars.forEach((b) => {
      if (b.avg === null) {
        if (cur) lines.push(cur)
        cur = ''
        return
      }
      cur += `${cur ? 'L' : 'M'}${(b.x + b.w / 2).toFixed(1)},${(TH - (b.avg / max) * TH).toFixed(1)}`
    })
    if (cur) lines.push(cur)
    const breaksAt = bars.filter((b) => b.breakBefore).map((b) => b.x - GAP / 2)
    const yearLabels = bars.filter((b, i) => b.month === 0 || i === 0).map((b) => ({ year: b.year, left: (b.x / TW) * 100 }))
    return { bars, lines, max, breaksAt, yearLabels }
  })
  const trendNow = $derived.by(() => {
    let i = rolling.length - 1
    while (i >= 0 && rolling[i] === null) i--
    if (i < 0) return undefined
    const before = i >= 12 ? rolling[i - 12] : null
    return { avg: rolling[i], before, month: months[i] }
  })
  let pickedMonth: number | undefined = $state(undefined)

  // Month by month table
  const monthTable = $derived.by(() => {
    const byYear = new Map<number, Array<number | null>>()
    months.forEach((m) => {
      if (!byYear.has(m.year)) byYear.set(m.year, new Array(12).fill(null))
      byYear.get(m.year)[m.month] = m.total
    })
    const rows = [...byYear.entries()]
      .sort((a, b) => b[0] - a[0])
      .map(([year, cells]) => ({ year, cells, total: cells.reduce((a, b) => a + (b || 0), 0) }))
    return { rows, level: levelScale(rows.flatMap((r) => r.cells.filter((c) => c !== null))) }
  })

  // Pace
  const pace = $derived(paceByYear(filtered, now))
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

  // Seasons: average per day for each month
  const season = $derived(seasonality(filtered, now))
  const seasonMax = $derived(Math.max(0.01, ...season.map((s) => Math.max(s.avgPerDay, s.thisYear || 0))))
  const seasonRanked = $derived([...season].filter((s) => s.avgPerDay > 0).sort((a, b) => b.avgPerDay - a.avgPerDay))
  const showThisYear = $derived(filtered.some((e) => e.t.getFullYear() === thisYear))

  // Every day
  const daily = $derived(totalsByDay(filtered))
  const dayLevel = $derived(levelScale([...daily.values()]))
  const calendarYears = $derived([...years].reverse().map((y) => y.year))
  let picked: { day: string; total: number } | undefined = $state(undefined)

  // Time of day
  const hours = $derived(hourOfDay(filtered))
  const clock = $derived.by(() => {
    const max = Math.max(1, ...hours)
    const C = 100
    const R0 = 26
    const R1 = 76
    const pt = (a: number, r: number) => `${(C + r * Math.cos(a)).toFixed(2)},${(C + r * Math.sin(a)).toFixed(2)}`
    const wedges = hours.map((v, h) => {
      const a0 = (h / 24) * 2 * Math.PI - Math.PI / 2 + 0.02
      const a1 = ((h + 1) / 24) * 2 * Math.PI - Math.PI / 2 - 0.02
      const r = R0 + 2 + (v / max) * (R1 - R0 - 2)
      return {
        h,
        v,
        level: v / max,
        d: `M${pt(a0, R0)} L${pt(a0, r)} A${r},${r} 0 0 1 ${pt(a1, r)} L${pt(a1, R0)} A${R0},${R0} 0 0 0 ${pt(a0, R0)} Z`,
      }
    })
    const peak = hours.indexOf(Math.max(...hours))
    return { wedges, peak, R0, R1 }
  })
  const dayPartShares = $derived(
    DAY_PARTS.map((p) => {
      let v = 0
      for (let h = p.hours[0]; h <= p.hours[1]; h++) v += hours[h]
      return { ...p, v, share: total ? v / total : 0 }
    })
  )
  let pickedHour: number | undefined = $state(undefined)

  const hourGrid = $derived(hourByMonth(filtered))
  const hourLevel = $derived(levelScale(hourGrid.flat()))
  const weekdays = $derived(byWeekday(filtered))
  const maxWeekday = $derived(Math.max(1, ...weekdays))
  const busiest = $derived(topDays(filtered, 10))

  // Bursts
  const burst = $derived(bursts(filtered))
  const showBursts = $derived(burst.count > 0 && burst.avgSize >= 1.2)
  const maxBucket = $derived(Math.max(1, ...burst.buckets))

  const fmt = (n: number) => Math.round(n).toLocaleString()
  const fmt1 = (n: number) => (n >= 10 ? fmt(n) : (Math.round(n * 10) / 10).toLocaleString())
  const pct = (n: number) => `${Math.round(n * 100)}%`
  const perDay = (n: number) => (Math.round(n * 10) / 10).toFixed(1)
  const longDate = (k: string) => dayjs(k).format('ddd, MMM D, YYYY')
  const hourLabel = (h: number) => (h === 0 ? '12a' : h < 12 ? `${h}a` : h === 12 ? '12p' : `${h - 12}p`)
  const hourRange = (h: number) => {
    const a = dayjs().hour(h)
    const b = dayjs().hour((h + 1) % 24)
    return `${a.format(a.format('A') === b.format('A') ? 'h' : 'h A')}–${b.format('h A')}`
  }
  const seconds = (s: number) => (s < 90 ? `${Math.round(s)} seconds` : `${Math.round(s / 60)} minutes`)
  const cellOpacity = [0, 0.25, 0.5, 0.75, 1]

  // Theme classes go in markup: dark: variants don't work in this component's scoped CSS
  const CARD = 'ins-card bg-white dark:bg-gray-900'
  const FIELD = 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700'
  const CHIP = 'chip border-gray-200 dark:border-gray-700'
  const TRACK = 'ins-bar-track bg-gray-100 dark:bg-gray-800'
  const EMPTY = 'bg-gray-100 dark:bg-gray-800'
</script>

<div class="insights text-gray-900 dark:text-gray-100 px-3 pb-24 pt-3 mx-auto w-full" style="max-width: 760px; --c:{color}">
  <!-- Hero: tracker picker and where things stand right now -->
  <section class="ins-hero">
    <div class="flex items-center gap-2">
      {#if trackable}<Avatar emoji={trackable.emoji || 'icon:chart-line-up'} src={trackable.avatar} color="#ffffff" label={trackable.label} size={32} />{/if}
      <div class="relative flex-grow min-w-0">
        <select class="ins-hero-select" bind:value={tag} aria-label="Tracker">
          {#each countable as t}
            <option value={t.tag}>{t.label}</option>
          {/each}
        </select>
        <span class="ins-hero-caret" aria-hidden="true">▾</span>
      </div>
    </div>
    {#if events.length}
      <div class="mt-3">
        <div class="ins-hero-big">{fmt(allTime)}</div>
        <div class="text-sm opacity-90">
          {[
            g.first ? `all time, since ${dayjs(g.first).format('MMM YYYY')}` : 'all time',
            g.last ? `latest ${time.fromNow(g.last)}` : '',
          ]
            .filter(Boolean)
            .join(' · ')}
        </div>
      </div>
      <div class="ins-tiles">
        <div class="ins-tile">
          <div class="ins-tile-label">Today</div>
          <div class="ins-tile-num">{fmt(g.today)}</div>
        </div>
        <div class="ins-tile">
          <div class="ins-tile-label">Last 7 days</div>
          <div class="ins-tile-num">{fmt(g.last7)}</div>
        </div>
        <div class="ins-tile">
          <div class="ins-tile-label">{dayjs(now).format('MMMM')}</div>
          <div class="ins-tile-num">{fmt(g.month)}</div>
        </div>
        <div class="ins-tile">
          <div class="ins-tile-label">{thisYear}</div>
          <div class="ins-tile-num">{fmt(g.year)}</div>
        </div>
        <div class="ins-tile">
          <div class="ins-tile-label">vs {thisYear - 1}</div>
          <div class="ins-tile-num">
            {#if vsLastYear !== undefined}{vsLastYear > 0 ? '▲' : vsLastYear < 0 ? '▼' : ''}{Math.abs(vsLastYear)}%{:else}–{/if}
          </div>
          <div class="ins-tile-sub">by {dayjs(now).format('MMM D')}</div>
        </div>
        <div class="ins-tile">
          <div class="ins-tile-label">On pace</div>
          <div class="ins-tile-num">{g.projected !== undefined ? `~${fmt(g.projected)}` : '–'}</div>
          <div class="ins-tile-sub">by Dec 31</div>
        </div>
      </div>
    {:else if loading}
      <div class="mt-3 text-sm opacity-90">Reading every log…</div>
    {/if}
  </section>

  <!-- Filters -->
  <section class={CARD}>
    <div class="flex items-center justify-between">
      <button class="flex-1 text-left" onclick={() => (showFilters = !showFilters)} aria-expanded={showFilters}>
        <h2 class="ins-h mb-0">Filters {showFilters ? '▾' : '▸'}</h2>
        {#if !showFilters}
          <div class="text-xs opacity-60">
            {filtersOn ? `${filterCount} on · everything below uses them` : 'Years, seasons, weekdays, time of day, dates'}
          </div>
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

  {#if loading && !events.length}
    <div class="{CARD} text-center opacity-60">Reading every log…</div>
  {:else if !events.length}
    <div class="{CARD} text-center opacity-60">No logs for this tracker yet.</div>
  {:else if !filtered.length}
    <div class="{CARD} text-center opacity-60">Nothing matches these filters.</div>
  {:else}
    <!-- Totals -->
    <section class={CARD}>
      <h2 class="ins-h">Totals</h2>
      <div class="ins-stats mb-3">
        <div>
          <div class="ins-big">{fmt(total)}</div>
          <div class="ins-sub">{filtersOn ? 'matching filters' : 'all time'}</div>
        </div>
        <div>
          <div class="ins-mid">{fmt(activeDays)}</div>
          <div class="ins-sub">days with any</div>
        </div>
        <div>
          <div class="ins-mid">{fmt1(dayStats.median)}</div>
          <div class="ins-sub">on a typical day with any</div>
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
          <span class="w-12 flex-shrink-0 tabular-nums">{y.year}</span>
          <span class={TRACK}><span class="ins-bar" style="width:{(y.total / maxYear) * 100}%"></span></span>
          <span class="w-14 text-right tabular-nums">{fmt(y.total)}</span>
        </div>
      {/each}
    </section>

    <!-- Trend -->
    {#if trend && trend.bars.length > 2}
      <section class={CARD}>
        <h2 class="ins-h">Trend</h2>
        {#if pickedMonth !== undefined && trend.bars[pickedMonth]}
          {@const b = trend.bars[pickedMonth]}
          <p class="ins-say">
            <b>{dayjs(`${b.key}-01`).format('MMMM YYYY')}</b>: {fmt(b.total)}{b.partial ? ' so far' : ''}{#if b.avg !== null}
              · 12-month average {fmt1(b.avg)}{/if}
          </p>
        {:else if trendNow}
          <p class="ins-say">
            Averaging <b>{fmt1(trendNow.avg)}</b> a month over the last 12 months{#if trendNow.before}, vs {fmt1(trendNow.before)} the year before
              ({trendNow.avg >= trendNow.before ? 'up' : 'down'} {pct(Math.abs(trendNow.avg - trendNow.before) / trendNow.before)}){/if}.
          </p>
        {:else}
          <p class="ins-say opacity-60">Tap a month to see its total.</p>
        {/if}
        <div class="relative">
          <svg viewBox="0 0 {TW} {TH}" class="w-full block" style="height:160px" preserveAspectRatio="none" role="img" aria-label="Total per month with a 12-month average">
            {#each [0.5, 1] as f}
              <line x1="0" x2={TW} y1={TH - f * TH} y2={TH - f * TH} stroke="currentColor" stroke-opacity="0.08" vector-effect="non-scaling-stroke" />
            {/each}
            {#each trend.bars as b, i}
              <rect
                x={b.x + b.w * 0.12}
                y={TH - b.h}
                width={Math.max(0.4, b.w * 0.76)}
                height={b.h}
                rx="0.6"
                fill="var(--c)"
                opacity={pickedMonth === i ? 1 : b.partial ? 0.35 : 0.6}
              />
              <rect
                role="button"
                tabindex="-1"
                aria-label="{dayjs(`${b.key}-01`).format('MMMM YYYY')}: {b.total}"
                x={b.x}
                y="0"
                width={b.w}
                height={TH}
                fill="transparent"
                onclick={() => (pickedMonth = pickedMonth === i ? undefined : i)}
                onkeydown={() => {}}
              />
            {/each}
            {#each trend.lines as d}
              <path {d} fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke" opacity="0.85" />
            {/each}
            {#each trend.breaksAt as x}
              <line x1={x} x2={x} y1="0" y2={TH} stroke="currentColor" stroke-opacity="0.35" stroke-dasharray="3 3" vector-effect="non-scaling-stroke" />
            {/each}
          </svg>
          <div class="absolute top-0 left-0 ins-xs opacity-50 tabular-nums">{fmt(trend.max)}</div>
        </div>
        <div class="relative h-4 mt-1 ins-xs opacity-60 tabular-nums">
          {#each trend.yearLabels as l}
            <span class="absolute" style="left:{l.left}%">{l.year}</span>
          {/each}
        </div>
        <div class="flex items-center gap-4 text-xs opacity-70 mt-2">
          <span class="ins-legend"><span class="ins-key" style="background:var(--c);opacity:.6"></span>month</span>
          <span class="ins-legend"><span class="ins-key-line"></span>12-mo average</span>
          {#if trend.breaksAt.length}<span class="ins-legend"><span class="ins-key-gap"></span>no data</span>{/if}
        </div>
      </section>
    {/if}

    <!-- Month by month -->
    {#if monthTable.rows.length}
      <section class={CARD}>
        <h2 class="ins-h">Month by month</h2>
        <div class="ins-mtable ins-xs tabular-nums">
          <span></span>
          {#each MONTHS as m}<span class="text-center opacity-60">{m}</span>{/each}
          <span class="text-right opacity-60">Total</span>
          {#each monthTable.rows as r}
            <span class="font-bold text-xs self-center">{r.year}</span>
            {#each r.cells as c, m}
              {#if c === null}
                <span></span>
              {:else}
                {@const lvl = monthTable.level(c)}
                <span
                  class="ins-mcell {EMPTY}"
                  class:ins-mcell-hot={lvl >= 3}
                  title="{MONTH_NAMES[m]} {r.year}: {c}"
                  style={c ? `--o:${cellOpacity[lvl]}` : ''}
                ><span class="ins-mcell-bg" style={c ? '' : 'display:none'}></span><span class="relative">{c ? fmt(c) : '·'}</span></span>
              {/if}
            {/each}
            <span class="text-right font-bold text-xs self-center">{fmt(r.total)}</span>
          {/each}
        </div>
      </section>
    {/if}

    <!-- Pace -->
    {#if paceThis || pastPace.length}
      <section class={CARD}>
        <h2 class="ins-h">Pace by {dayjs(now).format('MMM D')}</h2>
        {#if paceThis}
          <p class="ins-say">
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
              <span class="w-12 flex-shrink-0 tabular-nums" class:font-bold={p.year === thisYear}>{p.year}</span>
              <span class="flex-1 opacity-70">by {dayjs(now).format('MMM D')}</span>
              <span class="w-14 text-right tabular-nums">{fmt(p.byToday)}</span>
            </div>
          {/each}
        </div>
      </section>
    {/if}

    <!-- Seasons -->
    {#if seasonRanked.length}
      <section class={CARD}>
        <h2 class="ins-h">Seasons</h2>
        <p class="ins-say">
          Worst month: <b>{MONTH_NAMES[seasonRanked[0].month]}</b>, {perDay(seasonRanked[0].avgPerDay)} a day.
          {#if seasonRanked.length > 1}
            Calmest: <b>{MONTH_NAMES[seasonRanked[seasonRanked.length - 1].month]}</b>, {perDay(seasonRanked[seasonRanked.length - 1].avgPerDay)} a day.
          {/if}
        </p>
        <div class="ins-season">
          {#each season as s}
            <div class="ins-season-col" title="{MONTH_NAMES[s.month]}: {perDay(s.avgPerDay)} a day on average{s.thisYear !== null ? `, ${perDay(s.thisYear)} in ${thisYear}` : ''}">
              <div class="ins-season-plot">
                <span class="ins-season-bar" style="height:{(s.avgPerDay / seasonMax) * 100}%"></span>
                {#if showThisYear && s.thisYear !== null}
                  <span class="ins-season-dot" style="bottom:calc({(s.thisYear / seasonMax) * 100}% - 4px)"></span>
                {/if}
              </div>
              <span class="ins-xs opacity-60 text-center">{MONTHS[s.month]}</span>
            </div>
          {/each}
        </div>
        <div class="flex items-center gap-4 text-xs opacity-70 mt-2">
          <span class="ins-legend"><span class="ins-key" style="background:var(--c);opacity:.55"></span>average per day, all years</span>
          {#if showThisYear}<span class="ins-legend"><span class="ins-key-dot"></span>{thisYear}</span>{/if}
        </div>
      </section>
    {/if}

    <!-- Calendar heatmap -->
    <section class={CARD}>
      <h2 class="ins-h">Every day</h2>
      {#if picked}
        <p class="ins-say"><b>{longDate(picked.day)}</b>: {fmt(picked.total)}</p>
      {:else}
        <p class="ins-say opacity-60">Tap a day to see its count.</p>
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

    <!-- Time of day -->
    <section class={CARD}>
      <h2 class="ins-h">Time of day</h2>
      <p class="ins-say">
        {#if pickedHour !== undefined}
          <b>{hourRange(pickedHour)}</b>: {fmt(hours[pickedHour])} ({pct(total ? hours[pickedHour] / total : 0)})
        {:else}
          Busiest hour: <b>{hourRange(clock.peak)}</b>, {pct(total ? hours[clock.peak] / total : 0)} of the total.
        {/if}
      </p>
      <div class="flex flex-wrap items-center gap-4">
        <svg viewBox="0 0 200 200" class="ins-clock" role="img" aria-label="Total by hour of the day">
          <circle cx="100" cy="100" r={clock.R1} fill="none" stroke="currentColor" stroke-opacity="0.08" />
          <circle cx="100" cy="100" r={clock.R0} fill="none" stroke="currentColor" stroke-opacity="0.08" />
          {#each clock.wedges as w}
            <path
              d={w.d}
              fill="var(--c)"
              opacity={pickedHour === w.h ? 1 : 0.25 + w.level * 0.7}
              role="button"
              tabindex="-1"
              aria-label="{hourRange(w.h)}: {w.v}"
              onclick={() => (pickedHour = pickedHour === w.h ? undefined : w.h)}
              onkeydown={() => {}}
            />
          {/each}
          <text x="100" y="12" text-anchor="middle" class="ins-clock-label">12a</text>
          <text x="193" y="104" text-anchor="end" class="ins-clock-label">6a</text>
          <text x="100" y="197" text-anchor="middle" class="ins-clock-label">12p</text>
          <text x="7" y="104" text-anchor="start" class="ins-clock-label">6p</text>
          <text x="100" y="104" text-anchor="middle" class="ins-clock-label">24h</text>
        </svg>
        <div class="flex-1 ins-minw">
          {#each dayPartShares as p}
            <div class="ins-row text-sm">
              <span class="w-20 flex-shrink-0">{p.label}</span>
              <span class={TRACK}><span class="ins-bar" style="width:{p.share * 100}%"></span></span>
              <span class="w-10 text-right tabular-nums">{pct(p.share)}</span>
            </div>
          {/each}
        </div>
      </div>

      <p class="text-sm mt-4 mb-2 opacity-60">Hour of the day by month</p>
      <div class="ins-hours">
        <span></span>
        {#each MONTHS as m}<span class="text-center text-xs opacity-60">{m}</span>{/each}
        {#each hourGrid as row, h}
          <span class="text-right pr-1 text-xs opacity-60 tabular-nums">{h % 3 === 0 ? hourLabel(h) : ''}</span>
          {#each row as v, m}
            <span
              class="ins-hour {EMPTY}"
              style={v ? `background:var(--c);opacity:${cellOpacity[hourLevel(v)]}` : ''}
              title="{hourLabel(h)} in {MONTH_NAMES[m]}: {v}"
            ></span>
          {/each}
        {/each}
      </div>

      <p class="text-sm mt-4 mb-2 opacity-60">Day of the week</p>
      {#each weekdays as v, i}
        <div class="ins-row text-sm">
          <span class="w-12 flex-shrink-0">{WEEKDAYS[i]}</span>
          <span class={TRACK}><span class="ins-bar" style="width:{(v / maxWeekday) * 100}%"></span></span>
          <span class="w-14 text-right tabular-nums">{fmt(v)}</span>
        </div>
      {/each}
    </section>

    <!-- Bursts -->
    {#if showBursts}
      <section class={CARD}>
        <h2 class="ins-h">Bursts</h2>
        <p class="ins-say">
          They come in bursts: <b>{pct(burst.multiShare)}</b> came within 5 minutes of another{#if burst.medianGapSeconds !== undefined},
            usually {seconds(burst.medianGapSeconds)} apart{/if}.
        </p>
        <div class="ins-stats mb-3">
          <div>
            <div class="ins-mid">{fmt(burst.count)}</div>
            <div class="ins-sub">bursts</div>
          </div>
          <div>
            <div class="ins-mid">{fmt1(burst.avgSize)}</div>
            <div class="ins-sub">per burst on average</div>
          </div>
          {#if burst.biggest}
            <div>
              <div class="ins-mid">{fmt(burst.biggest.size)}</div>
              <div class="ins-sub">biggest, {dayjs(burst.biggest.start).format('MMM D, YYYY')}</div>
            </div>
          {/if}
        </div>
        <p class="text-sm mb-2 opacity-60">Burst size</p>
        {#each BURST_BUCKETS as label, i}
          <div class="ins-row text-sm">
            <span class="w-12 flex-shrink-0 tabular-nums">{label === '1' ? 'single' : label}</span>
            <span class={TRACK}><span class="ins-bar" style="width:{(burst.buckets[i] / maxBucket) * 100}%"></span></span>
            <span class="w-14 text-right tabular-nums">{fmt(burst.buckets[i])}</span>
          </div>
        {/each}
      </section>
    {/if}

    <!-- Busiest days -->
    <section class={CARD}>
      <h2 class="ins-h">Busiest days</h2>
      {#each busiest as d, i}
        <div class="ins-row text-sm">
          <span class="ins-rank" class:ins-rank-top={i < 3}>{i + 1}</span>
          <span class="flex-1">{longDate(d.day)}</span>
          <span class="w-14 text-right tabular-nums font-bold">{fmt(d.total)}</span>
        </div>
      {/each}
    </section>
  {/if}
</div>

<style lang="postcss">
  .ins-hero {
    @apply rounded-3xl p-4 mb-3 text-white;
    background-color: var(--c);
    background-image: linear-gradient(160deg, rgba(255, 255, 255, 0.2) 0%, rgba(255, 255, 255, 0) 45%, rgba(0, 0, 0, 0.25) 100%);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.25), 0 14px 30px -18px var(--c);
  }
  .ins-hero-select {
    appearance: none;
    -webkit-appearance: none;
    background: transparent;
    color: #fff;
    font-size: 1.35rem;
    font-weight: 800;
    width: 100%;
    padding-right: 1.5rem;
    border: none;
    outline: none;
  }
  .ins-hero-select option {
    color: #000;
  }
  .ins-hero-caret {
    @apply absolute right-1 top-1/2 transform -translate-y-1/2 pointer-events-none opacity-80;
  }
  .ins-hero-big {
    font-size: 3rem;
    font-weight: 800;
    line-height: 1;
    letter-spacing: -0.03em;
    font-variant-numeric: tabular-nums;
  }
  .ins-tiles {
    @apply grid grid-cols-3 gap-2 mt-4;
  }
  .ins-tile {
    @apply rounded-2xl px-2.5 py-2;
    background: rgba(255, 255, 255, 0.16);
  }
  .ins-tile-label {
    @apply font-semibold uppercase tracking-wide opacity-80 truncate;
    font-size: 11px;
  }
  .ins-tile-num {
    @apply text-xl font-extrabold leading-tight;
    font-variant-numeric: tabular-nums;
  }
  .ins-tile-sub {
    @apply opacity-75 truncate;
    font-size: 10px;
  }
.ins-xs {
    font-size: 10px;
  }
  .ins-minw {
    min-width: 140px;
  }
  .ins-card {
    @apply rounded-2xl p-4 mb-3 shadow-sm;
  }
  .ins-h {
    @apply text-base font-bold mb-2;
  }
  .ins-say {
    @apply text-sm mb-3 leading-snug;
  }
  .ins-say :global(b) {
    color: var(--c);
  }
  .ins-stats {
    @apply grid grid-cols-2 gap-x-6 gap-y-3;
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
  .ins-date {
    @apply rounded-xl px-3 py-2 border w-full mt-1 text-sm;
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
  .ins-key {
    @apply inline-block w-3 h-3 rounded-sm;
  }
  .ins-key-line {
    @apply inline-block w-4 rounded-full;
    height: 3px;
    background: currentColor;
  }
  .ins-key-gap {
    @apply inline-block h-3;
    border-left: 1px dashed currentColor;
  }
  .ins-key-dot {
    @apply inline-block w-2.5 h-2.5 rounded-full;
    background: currentColor;
  }
  .ins-mtable {
    display: grid;
    grid-template-columns: 2.4rem repeat(12, minmax(0, 1fr)) 2.6rem;
    gap: 2px;
    align-items: stretch;
  }
  .ins-mcell {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    height: 22px;
    border-radius: 4px;
    overflow: hidden;
    letter-spacing: -0.03em;
  }
  .ins-mcell-hot {
    color: #fff;
    font-weight: 700;
    text-shadow: 0 0 3px rgba(0, 0, 0, 0.45);
  }
  .ins-legend {
    @apply flex items-center gap-1 whitespace-nowrap;
  }
  .ins-mcell-bg {
    position: absolute;
    inset: 0;
    background: var(--c);
    opacity: var(--o, 0);
  }
  .ins-season {
    display: grid;
    grid-template-columns: repeat(12, minmax(0, 1fr));
    gap: 4px;
  }
  .ins-season-col {
    @apply flex flex-col gap-1;
  }
  .ins-season-plot {
    position: relative;
    height: 120px;
  }
  .ins-season-bar {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    background: var(--c);
    opacity: 0.55;
    border-radius: 4px 4px 2px 2px;
  }
  .ins-season-dot {
    position: absolute;
    left: 50%;
    width: 8px;
    height: 8px;
    margin-left: -4px;
    border-radius: 999px;
    background: currentColor;
    box-shadow: 0 0 0 2px var(--c);
  }
  .ins-clock {
    width: 180px;
    height: 180px;
    flex-shrink: 0;
    margin: 0 auto;
  }
  .ins-clock path {
    cursor: pointer;
  }
  .ins-clock-label {
    font-size: 10px;
    fill: currentColor;
    opacity: 0.55;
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
  .ins-rank {
    @apply w-6 h-6 flex-shrink-0 rounded-full flex items-center justify-center text-xs font-bold tabular-nums;
    opacity: 0.6;
  }
  .ins-rank-top {
    opacity: 1;
    background: var(--c);
    color: #fff;
  }
</style>
