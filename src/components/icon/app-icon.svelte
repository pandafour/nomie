<svelte:options runes={true} />

<script lang="ts">
  import { iconMarkup, type IconWeight } from './app-icons'

  /** A Phosphor-style icon by name. Colour comes from currentColor. */
  const {
    name,
    size = 24,
    weight = 'duotone',
    className = '',
    style = '',
    title = undefined,
  } = $props<{ name: string; size?: number | string; weight?: IconWeight; className?: string; style?: string; title?: string }>()

  const markup = $derived(iconMarkup(name, weight))
  const px = $derived(typeof size === 'number' ? `${size}px` : size)
</script>

{#if markup}
  <svg
    class="app-icon {className}"
    {style}
    width={px}
    height={px}
    viewBox="0 0 256 256"
    fill="currentColor"
    role={title ? 'img' : undefined}
    aria-hidden={title ? undefined : 'true'}
    aria-label={title}
    xmlns="http://www.w3.org/2000/svg">{@html markup}</svg
  >
{/if}

<style global>
  .app-icon {
    display: inline-block;
    flex-shrink: 0;
    vertical-align: middle;
  }
</style>
