<svelte:options runes={true} />

<script lang="ts">
  import AppIcon from './app-icon.svelte'

  /** A settings-style rounded square: white glyph on a colour */
  const {
    name,
    color = '#8E8E93',
    size = 30,
    className = '',
  } = $props<{ name: string; color?: string; size?: number; className?: string }>()
</script>

<span
  class="icon-tile {className}"
  style="--tile-color:{color}; --icon-cutout:{color}; width:{size}px; height:{size}px; border-radius:{Math.round(size * 0.27)}px"
>
  <AppIcon {name} weight="fill" size={Math.round(size * 0.62)} />
</span>

<style global>
  .icon-tile {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    color: #fff;
    background: var(--tile-color);
    box-shadow: inset 0 0 0 0.5px rgba(255, 255, 255, 0.12);
  }
</style>
