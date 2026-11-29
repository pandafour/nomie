<svelte:options runes={true} />

<script lang="ts">
  import SoloShell from './solo-shell.svelte'
  import AppIcon from '../../components/icon/app-icon.svelte'
  import Avatar from '../../components/avatar/avatar.svelte'
  import { SoloData, SoloEvents, SoloMode, removeSolo, tapSolo } from './SoloStore'
  import { currentFit, lastFit, plural, recentDays, span, totalOn, whenWords } from './solo-data'
  import { haptic } from './haptic'
  import { Prefs } from '../preferences/Preferences'
  import type NLog from '../nomie-log/nomie-log'

  const trackable = $derived($SoloMode.trackable)
  const noun = $derived((trackable?.label || 'Sneeze').toLowerCase())
  const nouns = $derived(noun.endsWith('s') ? noun : `${noun}s`)

  // A clock that keeps "12 minutes ago" and the fit state honest
  let now = $state(new Date())
  $effect(() => {
    const timer = setInterval(() => (now = new Date()), 10000)
    return () => clearInterval(timer)
  })

  const events = $derived($SoloEvents)
  const fit = $derived(currentFit(events, now))
  const today = $derived(totalOn(events, now))
  const last = $derived(lastFit(events, now))
  const days = $derived(recentDays(events, now, 14))
  const dayMax = $derived(Math.max(5, ...days.map((d) => d.total)))
  const inFit = $derived(!!fit && fit.count > 1)

  const figure = $derived(inFit ? fit.count : today)
  const label = $derived(
    inFit ? `${nouns} in this fit` : `${today === 1 ? noun : nouns} today`
  )
  const detail = $derived.by(() => {
    const use24 = $Prefs.use24hour
    if (inFit) return `${span(fit.end.getTime() - fit.start.getTime())} so far, ${plural(today, noun, nouns)} today`
    if (!last) return `Tap the button whenever you ${noun}.`
    if (today) return `Last one ${whenWords(last.end, now, use24)}.`
    return last.count > 1
      ? `Your last fit was ${whenWords(last.end, now, use24)}: ${plural(last.count, noun, nouns)}.`
      : `Your last ${noun} was ${whenWords(last.end, now, use24)}.`
  })

  // One dot around the button per tap in the current fit
  const ring = $derived.by(() => {
    if (!fit) return []
    const slots = Math.max(12, fit.times.length)
    return fit.times.map((_, i) => -90 + (i * 360) / slots)
  })

  const dateLine = $derived(now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }))

  // Tapping
  let splash = $state(0)
  let lastTap: NLog | undefined = $state(undefined)
  let undoTimer: any
  const press = async () => {
    if (!trackable) return
    haptic()
    now = new Date()
    splash++
    const result = await tapSolo(trackable)
    if (result) {
      lastTap = result.log
      clearTimeout(undoTimer)
      undoTimer = setTimeout(() => (lastTap = undefined), 10000)
    }
  }
  const undo = async () => {
    if (!lastTap) return
    const log = lastTap
    lastTap = undefined
    clearTimeout(undoTimer)
    now = new Date()
    await removeSolo(log)
  }

  const reduceMotion =
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const DROPLETS = [-160, -120, -75, -30, 15, 60, 105]
</script>

<SoloShell current="today" title="Today" scroll={false}>
  <section class="today" class:in-fit={inFit}>
    <p class="today-date solo-muted">{dateLine}</p>

    <div class="today-count" aria-live="polite">
      <div class="today-figure solo-figure">{figure.toLocaleString()}</div>
      <p class="today-label">{label}</p>
      <p class="today-detail solo-muted">{$SoloData.loaded ? detail : 'Loading your history'}</p>
    </div>

    <div class="today-strip" role="img" aria-label="The last two weeks, one bar per day">
      {#each days as d, i (i)}
        <div class="strip-day" class:is-today={i === days.length - 1}>
          <div class="strip-bar-wrap">
            <div
              class="strip-bar"
              class:empty={!d.total}
              style="height:{d.total ? Math.max(8, (d.total / dayMax) * 100) : 0}%"
              title="{d.day.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}: {d.total}"
            ></div>
          </div>
          <span class="strip-letter">{d.day.toLocaleDateString([], { weekday: 'narrow' })}</span>
        </div>
      {/each}
    </div>

    <div class="today-press">
      <div class="press-frame">
        {#each ring as angle, i (i)}
          <span class="ring-dot" class:newest={i === ring.length - 1} style="--a:{angle}deg"></span>
        {/each}
        {#if !reduceMotion}
          {#key splash}
            {#if splash}
              {#each DROPLETS as a, i (i)}
                <span class="droplet" style="--a:{a}deg; --d:{i % 2 ? 1 : 0.8}"></span>
              {/each}
            {/if}
          {/key}
        {/if}
        <button type="button" class="press" on:click={press} aria-label="Log a {noun}">
          {#if trackable}
            <Avatar emoji={trackable.emoji} src={trackable.avatar} label={trackable.label} color="#ffffff" size={72} />
          {/if}
          <span class="press-word">{trackable?.label || 'Sneeze'}</span>
        </button>
      </div>
      <div class="undo-slot">
        {#if lastTap}
          <button type="button" class="undo" on:click={undo}>
            <AppIcon name="arrow-counter-clockwise" size={16} />
            Undo
          </button>
        {/if}
      </div>
    </div>
  </section>
</SoloShell>

<style global>
  .today {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    padding: 1rem 1.5rem 0.5rem;
    min-height: 0;
  }
  .today-date {
    font-size: 0.95rem;
    font-weight: 500;
  }
  .today-count {
    margin-top: 0.9rem;
  }
  .today-figure {
    font-size: clamp(6rem, 32vw, 9.5rem);
    transition: color 200ms ease;
  }
  .today.in-fit .today-figure {
    color: var(--solo-spray);
  }
  .today-label {
    margin-top: 0.6rem;
    font-size: 1.4rem;
    font-weight: 650;
    font-stretch: 90%;
    letter-spacing: -0.01em;
  }
  .today-detail {
    margin-top: 0.3rem;
    font-size: 1rem;
    line-height: 1.35;
    max-width: 22rem;
  }

  /* Two weeks at a glance */
  .today-strip {
    display: grid;
    grid-template-columns: repeat(14, 1fr);
    gap: 0.3rem;
    margin-top: 1.25rem;
  }
  .strip-day {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.3rem;
  }
  .strip-bar-wrap {
    height: 2.75rem;
    width: 100%;
    display: flex;
    align-items: flex-end;
    justify-content: center;
    position: relative;
  }
  .strip-bar-wrap::after {
    content: '';
    position: absolute;
    bottom: 0;
    left: 50%;
    width: 4px;
    height: 4px;
    margin-left: -2px;
    border-radius: 9999px;
    background: var(--solo-faint);
  }
  .strip-bar {
    width: 100%;
    max-width: 0.9rem;
    border-radius: 0.3rem;
    background: var(--solo-muted);
    opacity: 0.55;
    position: relative;
    z-index: 1;
  }
  .strip-day.is-today .strip-bar {
    background: var(--solo-spray);
    opacity: 1;
  }
  .strip-letter {
    font-size: 0.68rem;
    font-weight: 600;
    color: var(--solo-muted);
  }
  .strip-day.is-today .strip-letter {
    color: var(--solo-ink);
  }

  /* The button, where the thumb already is */
  .today-press {
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding-top: 1.75rem;
  }
  .press-frame {
    --size: clamp(10rem, min(60vw, 31vh), 17rem);
    flex-shrink: 0;
    position: relative;
    width: var(--size);
    height: var(--size);
  }
  .press {
    position: absolute;
    inset: 0;
    border-radius: 9999px;
    background: var(--solo-spray);
    color: var(--solo-on-spray);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.35rem;
    touch-action: manipulation;
    user-select: none;
    -webkit-user-select: none;
    transition: transform 90ms ease, box-shadow 90ms ease;
  }
  .solo .press,
  .solo .press:focus {
    box-shadow: inset 0 -6px 0 rgba(0, 0, 0, 0.12), 0 14px 40px -12px var(--solo-spray);
  }
  .solo .press:active {
    transform: scale(0.96);
    box-shadow: inset 0 -2px 0 rgba(0, 0, 0, 0.12), 0 6px 20px -10px var(--solo-spray);
  }
  .press .n-avatar {
    --icon-cutout: var(--solo-spray);
  }
  .press-word {
    font-size: 1.3rem;
    font-weight: 700;
    font-stretch: 85%;
    letter-spacing: 0.01em;
  }

  /* A dot per sneeze in the current fit, around the button */
  .ring-dot {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 10px;
    height: 10px;
    margin: -5px 0 0 -5px;
    border-radius: 9999px;
    background: var(--solo-spray);
    transform: rotate(var(--a)) translateX(calc(var(--size) / 2 + 16px));
  }
  .ring-dot.newest {
    animation: ring-in 320ms cubic-bezier(0.2, 0.9, 0.3, 1.3);
  }
  @keyframes ring-in {
    from {
      transform: rotate(var(--a)) translateX(calc(var(--size) / 2 - 20px)) scale(0.4);
      opacity: 0;
    }
  }

  /* The spray on each tap */
  .droplet {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 8px;
    height: 8px;
    margin: -4px 0 0 -4px;
    border-radius: 9999px;
    background: var(--solo-spray);
    opacity: 0;
    animation: spray 520ms ease-out;
    pointer-events: none;
  }
  @keyframes spray {
    0% {
      opacity: 0.9;
      transform: rotate(var(--a)) translateX(calc(var(--size) / 2 - 8px)) scale(1);
    }
    100% {
      opacity: 0;
      transform: rotate(var(--a)) translateX(calc(var(--size) / 2 + 44px * var(--d))) scale(0.4);
    }
  }

  .undo-slot {
    height: 2.5rem;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    margin-top: 1rem;
  }
  .undo {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.45rem 0.95rem;
    border-radius: 9999px;
    font-size: 0.95rem;
    font-weight: 600;
    color: var(--solo-ink);
    background: var(--solo-raised);
    box-shadow: 0 0 0 1px var(--solo-faint);
  }
</style>
