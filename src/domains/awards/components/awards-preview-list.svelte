<svelte:options runes={true} />

<script lang="ts">
  import IconTile from '../../../components/icon/icon-tile.svelte'
  import ListItem from '../../../components/list-item/list-item.svelte'

  import List from '../../../components/list/list.svelte'

  import { AwardStore } from '../AwardsStore'

  let awardsToShow = $derived($AwardStore.awards
    .sort((a, b) => (b.timestamp > a.timestamp ? 1 : -1))
    .filter((a, index) => index < 4))
</script>


  <ListItem title="Awards" detail to="/awards">
    <IconTile slot="left" name="medal" color="#FFCC00" />
    <div slot="right" class="flex items-center space-x-1">
      {#if awardsToShow.length}
        {#each awardsToShow as award, index}
          <img alt="award" src={`/images/awards/${award.id}.svg`} class="h-4 w-4" />
        {/each}
      {:else}
        None
      {/if}
    </div>
  </ListItem>
