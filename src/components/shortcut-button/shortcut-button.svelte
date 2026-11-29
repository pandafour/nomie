<svelte:options runes={true} />

<script lang="ts">
  import AppIcon from '../icon/app-icon.svelte'
  import IonIcon from './../icon/ion-icon.svelte'
  import { createEventDispatcher } from 'svelte'
  import is from '../../utils/is/is'
  import Avatar from '../avatar/avatar.svelte'
  import Button from '../button/button.svelte'
  import TimeBalls from '../time-balls/time-balls.svelte'

  import { MoreVertical } from '../icon/nicons'

  const {
    title,
    subtitle,
    value,
    valueLabel = undefined,
    spark = undefined,
    tapLabel = undefined,
    color,
    emoji,
    avatar,
    style,
    id,
    hideMore,
    hideValue,
    className,
    compact,
    hero = false,
    moreIcon = MoreVertical,
    oneTap,
    hoursUsed,
  } = $props()

  let clickSkip = $state(undefined)

  const dispatch = createEventDispatcher()

  let emojiSize = $derived(hero ? 76 : compact ? 30 : 36)

  // Sparkline: daily totals (oldest first) drawn as a soft area along the bottom
  const showSpark = $derived(!compact && Array.isArray(spark) && spark.some((v: number) => v > 0))
  const sparkPaths = $derived.by(() => {
    if (!showSpark) return { line: '', area: '' }
    const max = Math.max(...spark)
    const step = 100 / (spark.length - 1)
    const pts = spark.map((v: number, i: number) => [i * step, 30 - (v / max) * 26])
    // Smooth with a simple cardinal curve
    let line = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1]
      const [x1, y1] = pts[i]
      const cx = (x0 + x1) / 2
      line += ` C${cx.toFixed(1)},${y0.toFixed(1)} ${cx.toFixed(1)},${y1.toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`
    }
    return { line, area: `${line} L100,32 L0,32 Z` }
  })

  // A little "+1" that floats up when a one-tap tracker logs
  let bumps = $state(0)

  async function more() {
    dispatch('more')
  }
</script>

<div class="button-wrapper relative w-full flex-grow flex-shrink  {compact ? 'compact' : 'normal'} {hero ? 'hero' : ''}">
  {#if !hideMore}
    <button
      type="button"
      aria-label="More about this Trackable"
      class="more {is.truthy(value) ? 'has-value text-white' : 'no-value text-gray-500 dark:text-white'}"
      on:click={(evt) => {
        evt.preventDefault()
        evt.stopPropagation()
        more()
      }}
    >
      <IonIcon icon={moreIcon} size={20} />
    </button>
  {/if}

  <Button
    {id}
    ariaLabel={title || 'button'}
    title={title || 'button'}
    color="clear"
    className="w-full {className} {compact ? 'compact' : 'normal'} {hero ? 'hero' : ''} shortcut-button {is.truthy(value)
      ? 'has-value'
      : 'no-value bg-white dark:bg-black'}
  {compact ? 'compact' : ''}"
    style={[style, `--tracker-color:${color};`, value ? `background-color:${color};` : ``].join('')}
    on:longpress={() => {
      dispatch('longpress')
      clickSkip = true
    }}
    on:click={() => {
      if (!clickSkip) {
        if (tapLabel) bumps++
        dispatch('click')
      }
      clickSkip = undefined
    }}
  >
    {#if showSpark}
      <svg class="spark" viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true">
        <path class="spark-area" d={sparkPaths.area} />
        <path class="spark-line" d={sparkPaths.line} vector-effect="non-scaling-stroke" />
      </svg>
    {/if}
    <div class="emoji-holder" style={is.truthy(value) ? 'color:#FFF' : `color:${color}`}>
      {#if emoji || avatar || title}
        {#key emoji || avatar || title}
          <Avatar label={title} {emoji} src={avatar} size={emojiSize} />
        {/key}
      {/if}
      <slot name="emoji" />
    </div>

    <div class="subtitle-slot"><slot name="subtitle" /></div>

    <slot />
    <div class="title-value">
      {#if title}
        <div class="title {title.length > 15 ? 'long' : ''} {compact ? 'line-clamp-1' : 'line-clamp-2'}">{title}</div>
      {/if}
      <div class="value-sub">
        {#if value && !hideValue && !compact && !`${id}`.includes('habit')}
          <span class="value">{value}</span>
          {#if valueLabel}<span class="value-label">{valueLabel}</span>{/if}
        {:else if value && !hideValue}
          {#if id.includes('habit')}
            {#if value < -0.5}
            <span class="value"><AppIcon name="thumbs-down" size="0.9em" /></span>
            {:else if value <0.3}
            <span class="value"><AppIcon name="hand" size="0.9em" /></span>
            {:else}
            <span class="value"><AppIcon name="thumbs-up" size="0.9em" /></span>
            {/if}
          
          {:else}
          <span class="value">{value}</span>
          {/if}
        {/if}
        {#if subtitle && compact}
          <span class="subtitle">{subtitle}</span>
        {/if}
      </div>
      {#if subtitle && !compact}
        <div class="subtitle subtitle-line">{subtitle}</div>
      {/if}
    </div>
    <!-- highlight: hours used today, unless the sparkline already shows activity -->
    {#if !showSpark}
      <div class="highlight {oneTap ? 'one-tap' : ''}">
        <TimeBalls color="#FFF" hours={hoursUsed} />
      </div>
    {/if}
    {#key bumps}
      {#if bumps && tapLabel}
        <span class="plus-one" aria-hidden="true">{tapLabel}</span>
      {/if}
    {/key}
  </Button>
</div>

<style global lang="postcss">
  .shortcut-button {
    @apply rounded-2xl;
    @apply shadow-md;
    @apply overflow-visible;
    @apply text-black dark:text-white;
    overflow:hidden;
  }
  .shortcut-button.normal {
    @apply h-32;
  }
  .shortcut-button {
    transition: transform 140ms ease;
  }
  .shortcut-button:active {
    transform: scale(0.965);
  }
  /* Depth: a soft light-to-dark sheen over the tracker color and a glow in that color */
  .shortcut-button.has-value {
    background-image: linear-gradient(160deg, rgba(255, 255, 255, 0.18) 0%, rgba(255, 255, 255, 0) 42%, rgba(0, 0, 0, 0.2) 100%);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.25), 0 10px 22px -12px var(--tracker-color), 0 2px 6px -2px rgba(0, 0, 0, 0.25);
  }
  .shortcut-button .spark {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    width: 100%;
    height: 46%;
    pointer-events: none;
  }
  .shortcut-button .spark-area {
    fill: currentColor;
    opacity: 0.13;
  }
  .shortcut-button .spark-line {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.5;
    opacity: 0.4;
  }
  .shortcut-button.has-value .spark {
    color: #fff;
  }
  .shortcut-button.no-value .spark {
    color: var(--tracker-color);
  }
  .shortcut-button .plus-one {
    position: absolute;
    right: 0.85rem;
    top: 2.6rem;
    font-weight: 800;
    font-size: 1.35rem;
    color: #fff;
    pointer-events: none;
    text-shadow: 0 1px 6px rgba(0, 0, 0, 0.25);
    animation: sb-float 900ms ease-out forwards;
    z-index: 30;
  }
  @keyframes sb-float {
    0% {
      opacity: 0;
      transform: translateY(10px) scale(0.7);
    }
    20% {
      opacity: 1;
      transform: translateY(0) scale(1.15);
    }
    100% {
      opacity: 0;
      transform: translateY(-30px) scale(1);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .shortcut-button:active {
      transform: none;
    }
    .shortcut-button .plus-one {
      animation-duration: 1ms;
    }
  }
  .shortcut-button.compact {
    @apply h-14;
  }

  /* Hero: the only tracker on a board gets the whole row and a bigger everything */
  .shortcut-button.normal.hero {
    /* Most of a phone screen, without pushing the add link off the bottom */
    height: clamp(20rem, 60vh, 34rem);
    border-radius: 2rem;
  }
  .shortcut-button.hero .emoji-holder {
    top: 1.4rem;
    left: 1.4rem;
  }
  /* Text sits above the 30-day wave instead of on top of it */
  .shortcut-button.hero .title-value {
    @apply px-6 pb-0;
    bottom: 31%;
  }
  .shortcut-button.normal.hero .title {
    font-size: 1.5rem;
  }
  .shortcut-button.normal.hero .value-sub {
    @apply mt-1;
    gap: 0.5rem;
  }
  .shortcut-button.normal.hero .value-sub .value {
    font-size: 5.25rem;
    letter-spacing: -0.04em;
  }
  .shortcut-button.hero .value-label {
    font-size: 1.1rem;
  }
  .shortcut-button.hero .subtitle-line {
    font-size: 1.1rem;
    margin-top: 0.5rem;
  }
  .shortcut-button.hero .spark {
    height: 30%;
  }
  .shortcut-button.hero .plus-one {
    font-size: 3rem;
    right: 1.8rem;
    top: 5.5rem;
  }
  .button-wrapper.hero .more {
    top: 0.9rem;
    right: 0.9rem;
    @apply w-12 h-12;
  }
  .shortcut-button .title-value {
    @apply leading-tight;
  }
  .shortcut-button.compact .title-value {
    @apply text-black dark:text-white;
    @apply absolute;
    @apply left-12 right-3 top-0 bottom-0;
    @apply text-base;
    @apply p-0;

    @apply flex flex-col justify-center justify-items-center;
  }
  .shortcut-button .title {
    @apply font-semibold;
    @apply leading-tight;
  }
  .shortcut-button .title.long {
    font-size: .825rem;
  }
  .shortcut-button.normal .emoji-holder {
    @apply absolute top-2.5 left-2.5;
    @apply text-black dark:text-white;
  }
  .shortcut-button.compact .emoji-holder {
    @apply absolute top-0 bottom-0 left-2;
    @apply flex items-center;
  }
  .button-wrapper .more {
    @apply absolute top-0 right-0 flex items-center justify-center z-40 w-10 h-10 rounded-full;
  }
  .shortcut-button .title-value {
    @apply absolute;
    @apply left-0 right-0 bottom-0;
    @apply px-3 pb-2.5;
    z-index: 1;
  }
  .shortcut-button.normal .title {
    font-size: 0.95rem;
  }
  .shortcut-button .subtitle {
    @apply text-sm;
    @apply opacity-60;
  }
  .shortcut-button.has-value,
  .shortcut-button.has-value .title {
    color: #fff !important;
  }

  .shortcut-button .value-sub {
    @apply text-black dark:text-white;
    @apply line-clamp-1;
    @apply leading-none;
  }

  .shortcut-button.normal .value-sub {
    @apply flex;
    @apply items-baseline;
    @apply gap-1.5;
    @apply mt-0.5;
  }

  .shortcut-button.normal .value-sub .value {
    @apply whitespace-nowrap;
    font-size: 1.65rem;
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }
  .shortcut-button .value-label {
    @apply text-xs font-semibold whitespace-nowrap;
    opacity: 0.75;
  }
  .shortcut-button .subtitle-line {
    @apply text-xs mt-1 truncate;
    opacity: 0.8;
  }
  .shortcut-button.has-value .subtitle-line {
    color: #fff;
  }
  .shortcut-button.normal .value-sub .subtitle {
    @apply whitespace-nowrap;
    @apply line-clamp-1;
  }

  .shortcut-button.has-value .value-sub {
    @apply text-white;
  }
  .shortcut-button .value-sub .value {
    @apply leading-tight;
    @apply font-semibold;
  }
  .shortcut-button .n-counter {
    @apply text-sm;
    @apply flex justify-center;
  }
  .shortcut-button .subtitle-slot {
    @apply absolute top-4 left-12;
    @apply pl-1;
  }
  .shortcut-button.compact .subtitle-slot {
    top: auto;
    @apply absolute -bottom-1 right-8 left-8;
    @apply z-40;
    @apply text-center;
    @apply justify-center;
  }

  .shortcut-button.has-value .subtitle-slot .letter-ticker {
    color: #fff;
  }
  .shortcut-button.compact .n-counter {
    @apply text-xs;
    @apply bg-white dark:bg-black;
    @apply z-40;
    @apply border border-black dark:border-white border-opacity-20 dark:border-opacity-40;
    @apply rounded-full;
    @apply shadow-md;
    @apply block;
  }

  .button-wrapper.compact .more {
    @apply w-7;
    @apply opacity-50;
    @apply h-full;
    @apply top-auto;
    @apply z-40;
    @apply rounded-l-none rounded-r-2xl;
  }
  .shortcut-button.in-note {
    @apply ring-2 ring-primary-500 ring-offset-4 ring-offset-gray-300 dark:ring-offset-gray-600;
    @apply animate-pulse;
  }
  .shortcut-button .highlight {
    @apply rounded-full;
    @apply h-1;
    @apply absolute bottom-1 left-3 right-3;
  }
  .shortcut-button .highlight.one-tap {
    @apply bg-gray-300 dark:bg-gray-800 bg-opacity-40;
  }

  .shortcut-button.has-value .highlight.one-tap {
    @apply bg-white bg-opacity-20;
  }

  .shortcut-button.compact .highlight {
    @apply hidden;
  }
</style>
