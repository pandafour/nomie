<svelte:options runes={true} />

<script lang="ts">
  import AppIcon from './app-icon.svelte'
  import { iconFor } from './app-icons'
  import appConfig from '../../config/appConfig'

  /** A note's positivity score (-2..2) as a coloured face */
  const { score = 0, size = 20, className = '' } = $props<{ score?: number; size?: number; className?: string }>()

  const pos = $derived.by(() => {
    const s = Math.max(-2, Math.min(2, Math.round(typeof score === 'number' ? score : 0)))
    return appConfig.positivity.find((p) => p.score === s) || appConfig.positivity[2]
  })
</script>

<span class="score-icon inline-flex {className}" style="color:{pos.color}" title={pos.label}>
  <AppIcon name={iconFor(pos.emoji) || 'smiley-blank'} weight={pos.score === 2 ? 'fill' : 'duotone'} {size} />
</span>
