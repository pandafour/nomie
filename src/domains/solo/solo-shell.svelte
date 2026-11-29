<svelte:options runes={true} />

<script lang="ts">
  import './solo.css'
  import SoloTabs from './solo-tabs.svelte'
  import { SoloData, SoloMode, loadSolo } from './SoloStore'

  /** Full-screen frame for Today, Story and Log: content that scrolls, tabs underneath */
  const { current, title, scroll = true } = $props<{
    current: 'today' | 'story' | 'log' | 'settings'
    title: string
    scroll?: boolean
  }>()

  const trackable = $derived($SoloMode.trackable)
  const spray = $derived(trackable?.color || '#00BCD4')

  // Load once per tracker; reload when the app comes back to the front (sync may have brought new logs)
  $effect(() => {
    if (trackable && ($SoloData.tag !== trackable.tag || !$SoloData.loaded) && !$SoloData.loading) {
      loadSolo(trackable)
    }
  })
  $effect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible' && trackable) loadSolo(trackable)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  })
</script>

<svelte:head>
  <title>{title} → Nomie</title>
</svelte:head>

<div class="solo solo-shell" style="--solo-spray:{spray}">
  <main class="solo-main" class:scrolls={scroll}>
    <slot />
  </main>
  <SoloTabs {current} />
</div>

<style global>
  /* The page scrolls (not an inner box): steadier on iOS, and tapping the status bar scrolls to the top */
  .solo-shell {
    --solo-tabs-h: calc(4.1rem + env(safe-area-inset-bottom));
    min-height: 100vh;
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
  }
  .solo-main {
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
    padding-top: env(safe-area-inset-top);
    padding-bottom: var(--solo-tabs-h);
  }
  /* Today fits one screen and never scrolls */
  .solo-main:not(.scrolls) {
    height: 100vh;
    height: 100dvh;
    overflow: hidden;
  }
  .solo-shell .solo-tabs {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 20;
  }
  body:has(.solo-shell) {
    background: #eef3f6;
  }
  html.dark body:has(.solo-shell) {
    background: #0c1a28;
  }
  .solo-main > * {
    width: 100%;
    max-width: 32rem;
    margin-left: auto;
    margin-right: auto;
  }
</style>
