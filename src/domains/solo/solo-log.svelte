<svelte:options runes={true} />

<script lang="ts">
  import SoloShell from './solo-shell.svelte'
  import AppIcon from '../../components/icon/app-icon.svelte'
  import { SoloData, SoloMode, removeSolo, type SoloEntry } from './SoloStore'
  import { FIT_GAP_MS, plural, span } from './solo-data'
  import { dayKey } from '../insights/insights-data'
  import { openLogEditor } from '../nomie-log/LogEditorStore'
  import { Interact } from '../../store/interact'
  import { Prefs } from '../preferences/Preferences'

  const trackable = $derived($SoloMode.trackable)
  const noun = $derived((trackable?.label || 'Sneeze').toLowerCase())
  const nouns = $derived(noun.endsWith('s') ? noun : `${noun}s`)

  type Group = { key: string; entries: Array<SoloEntry>; count: number; start: Date; end: Date }
  type Day = { key: string; day: Date; total: number; groups: Array<Group> }

  // Newest day first; inside a day, newest fit first
  const days = $derived.by((): Array<Day> => {
    const out: Array<Day> = []
    const entries = [...$SoloData.entries].reverse()
    entries.forEach((e) => {
      const k = dayKey(e.t)
      let day = out[out.length - 1]
      if (!day || day.key !== k) {
        day = { key: k, day: new Date(e.t.getFullYear(), e.t.getMonth(), e.t.getDate()), total: 0, groups: [] }
        out.push(day)
      }
      day.total += e.v
      const g = day.groups[day.groups.length - 1]
      if (g && g.start.getTime() - e.t.getTime() <= FIT_GAP_MS) {
        g.entries.push(e)
        g.count += e.v
        g.start = e.t
      } else {
        day.groups.push({ key: e.log._id, entries: [e], count: e.v, start: e.t, end: e.t })
      }
    })
    return out
  })

  let shown = $state(30)
  let open = $state<Record<string, boolean>>({})

  const now = new Date()
  const dayLabel = (d: Date) => {
    const diff = Math.round(
      (new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - d.getTime()) / 86400000
    )
    if (diff === 0) return 'Today'
    if (diff === 1) return 'Yesterday'
    if (diff < 7) return d.toLocaleDateString([], { weekday: 'long' })
    return d.toLocaleDateString([], {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
    })
  }
  const time = (d: Date, seconds = false) =>
    d.toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
      ...(seconds ? { second: '2-digit' } : {}),
      hour12: !$Prefs.use24hour,
    })

  const remove = async (entry: SoloEntry) => {
    const ok = await Interact.confirm(`Delete this ${noun}?`, `${time(entry.t, true)}. This can't be undone.`, 'Delete')
    if (ok) await removeSolo(entry.log)
  }
</script>

<SoloShell current="log" title="Log">
  <div class="log">
    <header class="log-head">
      <h1 class="solo-heading log-title">Log</h1>
      {#if $SoloData.loaded && $SoloData.entries.length}
        <p class="solo-muted">
          {plural($SoloData.entries.reduce((s, e) => s + e.v, 0), noun, nouns)} since
          {$SoloData.entries[0].t.toLocaleDateString([], { month: 'long', year: 'numeric' })}
        </p>
      {/if}
    </header>

    {#if !$SoloData.loaded}
      <p class="solo-muted log-empty">Reading your history…</p>
    {:else if !days.length}
      <p class="log-empty">Nothing logged yet. Each {noun} you log on Today shows up here.</p>
    {:else}
      {#each days.slice(0, shown) as day (day.key)}
        <section class="log-day">
          <h2 class="log-day-head">
            <span>{dayLabel(day.day)}</span>
            <span class="solo-figure log-day-total">{day.total}</span>
          </h2>
          <ul class="log-groups">
            {#each day.groups as g (g.key)}
              {@const isFit = g.entries.length > 1}
              <li class="log-group" class:open={open[g.key]}>
                <button
                  type="button"
                  class="log-row"
                  aria-expanded={open[g.key] ? 'true' : 'false'}
                  on:click={() => (open = { ...open, [g.key]: !open[g.key] })}
                >
                  <span class="log-when">{time(g.start)}</span>
                  <span class="log-what">
                    {#if isFit}
                      <strong>{g.count}</strong>&nbsp;in {span(g.end.getTime() - g.start.getTime())}
                    {:else}
                      <span class="solo-muted">{g.count === 1 ? `1 ${noun}` : plural(g.count, noun, nouns)}</span>
                    {/if}
                  </span>
                  <AppIcon name="caret-down" size={16} className="log-caret" />
                  {#if isFit}
                    {@const fitSpan = Math.max(1, g.end.getTime() - g.start.getTime())}
                    <span class="log-rhythm" aria-hidden="true">
                      {#each g.entries as e, i (i)}
                        <span style="left:{((e.t.getTime() - g.start.getTime()) / fitSpan) * 100}%"></span>
                      {/each}
                    </span>
                  {/if}
                </button>
                {#if open[g.key]}
                  <ul class="log-items">
                    {#each [...g.entries].reverse() as e (e.log._id)}
                      <li class="log-item">
                        <span class="log-item-time">{time(e.t, true)}</span>
                        {#if e.log.note && e.log.note.trim() !== trackable?.tag}
                          <span class="log-item-note solo-muted">{e.log.note}</span>
                        {/if}
                        <span class="log-item-actions">
                          <button type="button" aria-label="Edit" on:click={() => openLogEditor(e.log)}>
                            <AppIcon name="pencil-simple" size={20} />
                          </button>
                          <button type="button" aria-label="Delete" on:click={() => remove(e)}>
                            <AppIcon name="trash-simple" size={20} />
                          </button>
                        </span>
                      </li>
                    {/each}
                  </ul>
                {/if}
              </li>
            {/each}
          </ul>
        </section>
      {/each}
      {#if days.length > shown}
        <button type="button" class="log-more" on:click={() => (shown += 30)}>Show earlier days</button>
      {/if}
    {/if}
  </div>
</SoloShell>

<style global>
  .log {
    padding: 1.5rem 1.25rem 2.5rem;
  }
  .log-head {
    padding: 0 0.25rem;
  }
  .log-title {
    font-size: 2rem;
  }
  .log-head p {
    margin-top: 0.2rem;
    font-size: 0.95rem;
  }
  .log-empty {
    padding: 25vh 1rem 0;
    text-align: center;
  }
  .log-day {
    margin-top: 1.75rem;
  }
  .log-day-head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    padding: 0 0.25rem 0.5rem;
    font-size: 1.05rem;
    font-weight: 700;
    font-stretch: 90%;
    border-bottom: 1px solid var(--solo-faint);
  }
  .log-day-total {
    font-size: 1.6rem;
  }
  .log-group {
    border-bottom: 1px solid var(--solo-faint);
  }
  .log-row {
    width: 100%;
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: 0.9rem;
    padding: 0.8rem 0.25rem;
    text-align: left;
    font-size: 0.95rem;
  }
  .log-when {
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .log-what {
    text-align: right;
    white-space: nowrap;
  }
  .log-what strong {
    font-weight: 750;
  }
  /* Each sneeze in the fit, placed by time from first to last */
  .log-rhythm {
    grid-column: 1 / -1;
    position: relative;
    height: 8px;
    margin: 0.15rem 4px 0.1rem;
  }
  .log-rhythm::before {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    top: 3px;
    height: 2px;
    border-radius: 2px;
    background: var(--solo-spray);
    opacity: 0.25;
  }
  .log-rhythm span {
    position: absolute;
    top: 0;
    width: 8px;
    height: 8px;
    margin-left: -4px;
    border-radius: 9999px;
    background: var(--solo-spray);
    opacity: 0.85;
  }
  .log-caret {
    color: var(--solo-muted);
    transition: transform 150ms ease;
  }
  .log-group.open .log-caret {
    transform: rotate(180deg);
  }
  .log-items {
    padding: 0 0 0.6rem 0.25rem;
  }
  .log-item {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.3rem 0;
    font-size: 0.9rem;
  }
  .log-item-time {
    font-variant-numeric: tabular-nums;
    color: var(--solo-muted);
  }
  .log-item-note {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .log-item-actions {
    margin-left: auto;
    display: flex;
    gap: 0.25rem;
  }
  .log-item-actions button {
    width: 2.5rem;
    height: 2.5rem;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 9999px;
    color: var(--solo-muted);
  }
  .log-item-actions button:active {
    background: var(--solo-faint);
  }
  .log-more {
    display: block;
    margin: 1.75rem auto 0;
    padding: 0.6rem 1.2rem;
    border-radius: 9999px;
    font-weight: 600;
    background: var(--solo-raised);
    box-shadow: 0 0 0 1px var(--solo-faint);
  }
</style>
