<svelte:options runes={true} />

<script lang="ts">
  import AppIcon from '../../icon/app-icon.svelte'
  import { iconFor } from '../../icon/app-icons'

  const { emojis, size, className } = $props()
</script>

<div class="many-emoji {className}" style="--size:{size}px">
  {#each emojis as emoji}
    <span class="flex items-center justify-center">{#if iconFor(emoji)}<AppIcon name={iconFor(emoji)} size={Math.round(size * 0.34)} />{:else}{emoji}{/if}</span>
  {/each}
</div>

<style lang="postcss" global>
  .many-emoji {
    width: var(--size);
    height: var(--size);
    @apply overflow-hidden;
    @apply leading-tight;
    @apply gap-1;
    font-size: calc(var(--size) * 0.3);
    @apply justify-center items-center;
    @apply grid grid-cols-2;
  }
</style>
