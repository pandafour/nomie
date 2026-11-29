<svelte:options runes={true} />

<script lang="ts">
  import SoloShell from './solo-shell.svelte'
  import { navigate } from '../../vendor/svelte-navigator'
  import { SoloData, SoloEvents, SoloMode } from './SoloStore'
  import { MONTHS, fitsOf, hourLabel, onThisDay, peakHours, plural, records, seasonGrid, span } from './solo-data'
  import { BURST_BUCKETS, bursts, glance, hourOfDay } from '../insights/insights-data'
  import { Prefs } from '../preferences/Preferences'

  const trackable = $derived($SoloMode.trackable)
  const noun = $derived((trackable?.label || 'Sneeze').toLowerCase())
  const nouns = $derived(noun.endsWith('s') ? noun : `${noun}s`)

  const now = new Date()
  const year = now.getFullYear()
  const events = $derived($SoloEvents)
  const has = $derived(events.length > 0)

  const g = $derived(glance(events, now))
  const vsLastYear = $derived(g.lastYearByNow !== undefined ? g.year - g.lastYearByNow : undefined)

  const grid = $derived(seasonGrid(events, now))
  const peakShare = $derived.by(() => {
    const peak = grid.monthTotals[grid.peakMonth]
    const next = grid.monthTotals[grid.runnerUpMonth]
    return next ? peak / next : undefined
  })
  // Five steps of colour; zero stays empty
  const level = (v: number) => (v <= 0 || !grid.max ? 0 : Math.min(4, Math.ceil((v / grid.max) * 4)))

  const fitSummary = $derived(bursts(events))
  const fitList = $derived(fitsOf(events))
  const typicalFit = $derived.by(() => {
    const multi = fitList.filter((f) => f.count > 1).map((f) => f.count).sort((a, b) => a - b)
    return multi.length ? multi[Math.floor(multi.length / 2)] : undefined
  })
  const biggest = $derived(fitList.reduce((b, f) => (!b || f.count > b.count ? f : b), undefined as any))
  const bucketMax = $derived(Math.max(1, ...fitSummary.buckets))

  const hours = $derived(hourOfDay(events))
  const hourMax = $derived(Math.max(1, ...hours))
  const peak = $derived(peakHours(hours, 2))
  const yearHours = $derived(hourOfDay(events.filter((e) => e.t.getFullYear() === year)))
  const yearPeak = $derived(yearHours.some((v) => v > 0) ? peakHours(yearHours, 2) : undefined)

  const rec = $derived(records(events))
  const pastYears = $derived(onThisDay(events, now))

  const fmtDay = (d: Date, withYear = true) =>
    d.toLocaleDateString([], { month: 'long', day: 'numeric', ...(withYear ? { year: 'numeric' } : {}) })
  const fmtTime = (d: Date) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: !$Prefs.use24hour })
  const n = (v: number) => Math.round(v).toLocaleString()
</script>

<SoloShell current="story" title="Story">
  <article class="story">
    {#if !$SoloData.loaded}
      <p class="story-wait solo-muted">Reading your history…</p>
    {:else if !has}
      <p class="story-wait">Your story starts with the first {noun}. Log one on Today and come back.</p>
    {:else}
      <!-- This year, against last year -->
      <section class="story-section">
        <h1 class="story-year solo-figure">{n(g.year)}</h1>
        <p class="story-lead">{nouns} so far in {year}.</p>
        {#if vsLastYear !== undefined}
          <p class="solo-muted story-text">
            {#if vsLastYear > 0}
              That's {n(vsLastYear)} more than by this date last year.
            {:else if vsLastYear < 0}
              That's {n(-vsLastYear)} fewer than by this date last year.
            {:else}
              Exactly level with this date last year.
            {/if}
            {#if g.projected}At your usual pace for the rest of the year, you'll finish around {n(g.projected)}.{/if}
          </p>
        {/if}
      </section>

      <!-- Every year by month: allergy season shows up as a stripe -->
      <section class="story-section">
        <h2 class="solo-heading">Your seasons</h2>
        <p class="solo-muted story-text">
          {MONTHS[grid.peakMonth]} is your peak: {n(grid.monthTotals[grid.peakMonth])} {nouns} across every {MONTHS[grid.peakMonth]} you've tracked{#if peakShare && peakShare >= 1.2}, {peakShare >= 1.9 ? 'about twice' : `${peakShare.toFixed(1)}×`} your next-worst month, {MONTHS[grid.runnerUpMonth]}{/if}.
        </p>
        <div class="season" role="table" aria-label="{nouns} by year and month">
          <div class="season-row season-head" role="row">
            <span role="columnheader"></span>
            {#each MONTHS as m, i (m)}
              <span role="columnheader" class:peak={i === grid.peakMonth}>{m[0]}</span>
            {/each}
            <span role="columnheader"></span>
          </div>
          {#each grid.years as y (y.year)}
            <div class="season-row" class:no-data={!y.total} role="row">
              <span class="season-year" role="rowheader">{y.year}</span>
              {#each y.months as v, i (i)}
                <span
                  class="season-cell l{level(v)}"
                  class:peak={i === grid.peakMonth}
                  role="cell"
                  title="{MONTHS[i]} {y.year}: {v}"
                ></span>
              {/each}
              <span class="season-total" role="cell">{y.total ? n(y.total) : 'no data'}</span>
            </div>
          {/each}
        </div>
      </section>

      <!-- Fits -->
      <section class="story-section">
        <h2 class="solo-heading">Fits</h2>
        <p class="solo-muted story-text">
          {Math.round(fitSummary.multiShare * 100)}% of your {nouns} came in fits of two or more{#if typicalFit}. A fit usually runs {typicalFit}{#if fitSummary.medianGapSeconds}, about {Math.round(fitSummary.medianGapSeconds)} seconds apart{/if}{/if}.
        </p>
        {#if biggest && biggest.count > 1}
          <div class="story-callout">
            <span class="solo-figure callout-figure">{biggest.count}</span>
            <span class="callout-text">
              Your biggest fit, in {span(biggest.end.getTime() - biggest.start.getTime())}.
              <span class="solo-muted">{fmtDay(biggest.start)} at {fmtTime(biggest.start)}</span>
            </span>
          </div>
        {/if}
        <div class="fit-bars" role="list" aria-label="Fits by size">
          {#each BURST_BUCKETS as label, i (label)}
            <div class="fit-bar" role="listitem">
              <span class="fit-size">{label}</span>
              <span class="fit-track"><span class="fit-fill" style="width:{(fitSummary.buckets[i] / bucketMax) * 100}%"></span></span>
              <span class="fit-count solo-muted">{n(fitSummary.buckets[i])}</span>
            </div>
          {/each}
        </div>
        <p class="story-note solo-muted">How many fits of each size, by {nouns} in the fit.</p>
      </section>

      <!-- Time of day -->
      <section class="story-section">
        <h2 class="solo-heading">Time of day</h2>
        <p class="solo-muted story-text">
          Over all the years, most often between {hourLabel(peak.from, $Prefs.use24hour)} and {hourLabel(peak.to, $Prefs.use24hour)}.{#if yearPeak && yearPeak.from !== peak.from}
            {' '}In {year} it's been {hourLabel(yearPeak.from, $Prefs.use24hour)} to {hourLabel(yearPeak.to, $Prefs.use24hour)}.{/if}
        </p>
        <div class="hours" role="img" aria-label="{nouns} by hour of the day">
          {#each hours as v, h (h)}
            <span
              class="hour"
              class:peak={h === peak.from || h === (peak.from + 1) % 24}
              style="height:{Math.max(3, (v / hourMax) * 100)}%"
            ></span>
          {/each}
        </div>
        <div class="hour-axis solo-muted">
          <span>{hourLabel(0, $Prefs.use24hour)}</span><span>{hourLabel(6, $Prefs.use24hour)}</span><span>{hourLabel(12, $Prefs.use24hour)}</span><span>{hourLabel(18, $Prefs.use24hour)}</span><span></span>
        </div>
      </section>

      <!-- Records -->
      <section class="story-section">
        <h2 class="solo-heading">Records</h2>
        <dl class="records">
          {#if rec.mostInDay}
            <div><dt>Most in one day</dt><dd><strong>{n(rec.mostInDay.total)}</strong> on {fmtDay(rec.mostInDay.day)}</dd></div>
          {/if}
          {#if rec.bestYear}
            <div><dt>{noun === 'sneeze' ? 'Sneeziest' : 'Busiest'} year</dt><dd><strong>{rec.bestYear.year}</strong> with {n(rec.bestYear.total)}</dd></div>
          {/if}
          <div><dt>All time</dt><dd><strong>{n(rec.total)}</strong>{#if rec.first}{' '}since {fmtDay(rec.first)}{/if}</dd></div>
          <div><dt>Days with a {noun}</dt><dd><strong>{n(rec.daysWith)}</strong></dd></div>
        </dl>
      </section>

      {#if pastYears.length}
        <section class="story-section">
          <h2 class="solo-heading">On {fmtDay(now, false)}</h2>
          <ul class="past-years">
            {#each pastYears as p (p.year)}
              <li><span>{p.year}</span><span class="solo-figure past-figure">{p.total}</span></li>
            {/each}
          </ul>
        </section>
      {/if}

      <section class="story-section story-more">
        <button type="button" class="story-link" on:click={() => navigate(`/insights?tag=${trackable?.tag?.replace('#', '') || ''}`)}>
          Open the full Insights page, with filters
        </button>
      </section>
    {/if}
  </article>
</SoloShell>

<style global>
  .story {
    padding: 1.5rem 1.5rem 2.5rem;
  }
  .story-wait {
    padding-top: 30vh;
    text-align: center;
    font-size: 1.05rem;
  }
  .story-section + .story-section {
    margin-top: 2.75rem;
  }
  .story-year {
    font-size: clamp(5rem, 26vw, 7.5rem);
  }
  .story-lead {
    margin-top: 0.6rem;
    font-size: 1.4rem;
    font-weight: 650;
    font-stretch: 90%;
  }
  .story-text {
    margin-top: 0.45rem;
    font-size: 1rem;
    line-height: 1.45;
    max-width: 34rem;
  }
  .story-note {
    margin-top: 0.6rem;
    font-size: 0.8rem;
  }

  /* Season grid */
  .season {
    margin-top: 1.1rem;
    display: flex;
    flex-direction: column;
    gap: 0.28rem;
  }
  .season-row {
    display: grid;
    grid-template-columns: 2.6rem repeat(12, 1fr) 3.2rem;
    gap: 0.28rem;
    align-items: center;
  }
  .season-head span {
    font-size: 0.68rem;
    font-weight: 600;
    text-align: center;
    color: var(--solo-muted);
  }
  .season-head span.peak {
    color: var(--solo-pollen);
  }
  .season-year {
    font-size: 0.78rem;
    font-weight: 600;
    color: var(--solo-muted);
    font-variant-numeric: tabular-nums;
  }
  .season-total {
    font-size: 0.78rem;
    font-weight: 600;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .season-row.no-data .season-total {
    color: var(--solo-muted);
    font-weight: 500;
    font-size: 0.7rem;
  }
  .season-cell {
    aspect-ratio: 1 / 1;
    border-radius: 0.3rem;
    background: var(--solo-faint);
    opacity: 0.6;
  }
  .season-row.no-data .season-cell {
    opacity: 0.25;
  }
  .season-cell.l1 { background: var(--solo-spray); opacity: 0.28; }
  .season-cell.l2 { background: var(--solo-spray); opacity: 0.5; }
  .season-cell.l3 { background: var(--solo-spray); opacity: 0.75; }
  .season-cell.l4 { background: var(--solo-spray); opacity: 1; }

  /* Fits */
  .story-callout {
    display: flex;
    align-items: center;
    gap: 1rem;
    margin-top: 1.1rem;
  }
  .callout-figure {
    font-size: 4.25rem;
    color: var(--solo-pollen);
  }
  .callout-text {
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
    font-size: 1rem;
    font-weight: 600;
    line-height: 1.3;
  }
  .callout-text .solo-muted {
    font-weight: 500;
    font-size: 0.9rem;
  }
  .fit-bars {
    margin-top: 1.25rem;
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }
  .fit-bar {
    display: grid;
    grid-template-columns: 2.5rem 1fr 3rem;
    align-items: center;
    gap: 0.6rem;
    font-size: 0.85rem;
  }
  .fit-size {
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  .fit-track {
    height: 0.7rem;
    border-radius: 9999px;
    background: var(--solo-faint);
    overflow: hidden;
  }
  .fit-fill {
    display: block;
    height: 100%;
    border-radius: 9999px;
    background: var(--solo-spray);
  }
  .fit-count {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }

  /* Hours */
  .hours {
    margin-top: 1.1rem;
    height: 5.5rem;
    display: grid;
    grid-template-columns: repeat(24, 1fr);
    gap: 0.18rem;
    align-items: end;
  }
  .hour {
    border-radius: 0.2rem 0.2rem 0.1rem 0.1rem;
    background: var(--solo-muted);
    opacity: 0.5;
  }
  .hour.peak {
    background: var(--solo-spray);
    opacity: 1;
  }
  .hour-axis {
    display: grid;
    grid-template-columns: repeat(4, 1fr) 0;
    margin-top: 0.35rem;
    font-size: 0.7rem;
  }

  /* Records */
  .records {
    margin-top: 0.9rem;
    display: flex;
    flex-direction: column;
  }
  .records > div {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 1rem;
    padding: 0.7rem 0;
    border-bottom: 1px solid var(--solo-faint);
  }
  .records dt {
    color: var(--solo-muted);
    font-size: 0.95rem;
  }
  .records dd {
    text-align: right;
    font-size: 0.95rem;
  }
  .records strong {
    font-weight: 750;
    font-size: 1.1rem;
  }

  .past-years {
    margin-top: 0.75rem;
    display: flex;
    flex-wrap: wrap;
    gap: 1.25rem 2rem;
  }
  .past-years li {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    font-size: 0.85rem;
    color: var(--solo-muted);
    font-weight: 600;
  }
  .past-figure {
    font-size: 2.6rem;
    color: var(--solo-ink);
  }

  .story-more {
    padding-top: 0.5rem;
  }
  .story-link {
    font-size: 0.95rem;
    font-weight: 600;
    color: var(--solo-spray);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
</style>
