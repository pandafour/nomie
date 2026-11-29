<svelte:options runes={true} />

<script lang="ts">
  import { navigate } from '../../vendor/svelte-navigator'
  import AppIcon from '../../components/icon/app-icon.svelte'

  /** Bottom tabs for the one-tracker app */
  const { current = '' } = $props<{ current?: 'today' | 'story' | 'log' | 'settings' | '' }>()

  const tabs = [
    { id: 'today', label: 'Today', icon: 'sneeze', path: '/' },
    { id: 'story', label: 'Story', icon: 'chart-line-up', path: '/story' },
    { id: 'log', label: 'Log', icon: 'list-bullets', path: '/log' },
    { id: 'settings', label: 'Settings', icon: 'gear-six', path: '/settings' },
  ]
</script>

<nav class="solo-tabs" aria-label="Main">
  {#each tabs as tab (tab.id)}
    <a
      href={tab.path}
      class="solo-tab"
      class:on={current === tab.id}
      aria-current={current === tab.id ? 'page' : undefined}
      on:click|preventDefault={() => navigate(tab.path)}
    >
      <AppIcon name={tab.icon} size={26} weight={current === tab.id ? 'fill' : 'duotone'} />
      <span>{tab.label}</span>
    </a>
  {/each}
</nav>

<style global>
  .solo-tabs {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    flex-shrink: 0;
    padding: 0.35rem 0.5rem calc(0.35rem + env(safe-area-inset-bottom));
    background: var(--solo-bg);
    border-top: 1px solid var(--solo-faint);
    font-family: var(--solo-font);
  }
  .solo-tab {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.1rem;
    padding: 0.3rem 0;
    color: var(--solo-muted);
    font-size: 0.72rem;
    font-weight: 600;
    text-decoration: none;
    --icon-cutout: var(--solo-bg);
  }
  .solo-tab.on {
    color: var(--solo-ink);
  }
  .solo-tab.on .app-icon {
    color: var(--solo-spray);
  }
</style>
