<svelte:options runes={true} />

<script lang="ts">
  import './solo.css'
  import SoloTabs from './solo-tabs.svelte'
  import { SoloData, SoloMode, loadSolo } from './SoloStore'

  /** Full-screen frame for Today, Story and Log: content that scrolls, tabs underneath */
  const { current, title, scroll = true } = $props<{
    current: 'today' | 'story' | 'log'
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
  .solo-shell {
    position: fixed;
    inset: 0;
    display: flex;
    flex-direction: column;
    z-index: 10;
  }
  .solo-main {
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
    padding-top: env(safe-area-inset-top);
  }
  .solo-main.scrolls {
    overflow-y: auto;
    -webkit-overflow-scrolling: touch;
  }
  .solo-main > * {
    width: 100%;
    max-width: 32rem;
    margin-left: auto;
    margin-right: auto;
  }
</style>
