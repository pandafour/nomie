<svelte:options runes={true} />

<script lang="ts">
  import Avatar from '../../components/avatar/avatar.svelte'
  import ListItem from '../../components/list-item/list-item.svelte'
  import type { PluginClass } from './plugin-helpers'
  import { openPluginModal, PluginStore } from './PluginStore'

  let list = $state<Array<PluginClass>>([])

  $effect(() => {
    if ($PluginStore) {
      list = $PluginStore.filter((p) => p.addToMoreMenu && p.active)
    }
  })
</script>

{#each list as plugin}
  <ListItem detail bottomLine={16} on:click={() => openPluginModal(plugin)} title={plugin.name}>
    <Avatar slot="left" emoji={plugin.emoji || 'icon:plug'} size={24} />
  </ListItem>
{/each}
