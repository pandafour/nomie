<svelte:options runes={true} />

<script lang="ts">
  import Layout from '../domains/layout/layout.svelte'
  import Toolbar from '../components/toolbar/toolbar.svelte'
  import InsightsView from '../domains/insights/insights-view.svelte'
</script>

<Layout pageTitle="Insights">
  <Toolbar slot="header">
    <h1 class="ntitle w-full" style="text-align: center;">Insights</h1>
  </Toolbar>
  <InsightsView />
</Layout>
