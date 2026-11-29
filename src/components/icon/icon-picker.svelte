<svelte:options runes={true} />

<script lang="ts">
  import AppIcon from './app-icon.svelte'
  import { iconFor, iconValue, pickerGroups, searchIcons } from './app-icons'

  /** Grid of tracker icons with search. Hands back an "icon:<name>" value. */
  const {
    value = '',
    color = '#3b82f6',
    onSelect,
  } = $props<{ value?: string; color?: string; onSelect: (value: string) => void }>()

  let query = $state('')
  const selected = $derived(iconFor(value))
  const results = $derived(query.trim() ? searchIcons(query) : [])
  const groups = $derived(query.trim() ? [{ label: `${results.length} found`, icons: results }] : pickerGroups)
</script>

<div class="icon-picker" style="--pick-color:{color}">
  <div class="icon-picker-search">
    <input type="search" placeholder="Search icons" bind:value={query} aria-label="Search icons" />
  </div>
  {#each groups as group (group.label)}
    <h3 class="icon-picker-group">{group.label}</h3>
    <div class="icon-picker-grid">
      {#each group.icons as name (name)}
        <button
          type="button"
          class="icon-picker-cell"
          class:selected={selected === name}
          title={name.replace(/-/g, ' ')}
          aria-label={name.replace(/-/g, ' ')}
          aria-pressed={selected === name}
          on:click={() => onSelect(iconValue(name))}
        >
          <AppIcon {name} size={28} />
        </button>
      {/each}
    </div>
  {/each}
  {#if query.trim() && !results.length}
    <p class="text-center text-sm text-gray-500 py-8">No icons match "{query}"</p>
  {/if}
</div>

<style global lang="postcss">
  .icon-picker {
    @apply px-4 pb-8;
  }
  .icon-picker-search {
    @apply sticky top-0 z-10 py-3 bg-white dark:bg-gray-900;
  }
  .icon-picker-search input {
    @apply w-full rounded-xl px-4 py-2 text-base bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-gray-100;
    outline: none;
  }
  .icon-picker-group {
    @apply text-xs font-semibold uppercase tracking-wide text-gray-500 mt-3 mb-2;
  }
  .icon-picker-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(3rem, 1fr));
    gap: 0.25rem;
  }
  .icon-picker-cell {
    @apply flex items-center justify-center rounded-xl text-gray-700 dark:text-gray-300;
    aspect-ratio: 1 / 1;
    transition: background-color 120ms ease, color 120ms ease;
  }
  .icon-picker-cell:hover {
    @apply bg-gray-100 dark:bg-gray-800;
  }
  .icon-picker-cell:focus {
    outline: none;
  }
  .icon-picker-cell:focus-visible {
    outline: 2px solid var(--pick-color);
  }
  .icon-picker-cell.selected {
    color: #fff;
    background: var(--pick-color);
  }
</style>
