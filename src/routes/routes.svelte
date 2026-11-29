<svelte:options runes={true} />

<script lang="ts">
  import { Router, Route } from '../vendor/svelte-navigator'
  import FileBrowser from '../components/file-browser/file-browser.svelte'
  // import DynamicPage from '../DynamicPage.svelte'
  // import Messages from './Messages.svelte'
  import Csv from './export/csv.svelte'

  // import Goals from './Goals.svelte'
  // import Track from './track.svelte'
  import { Prefs } from '../domains/preferences/Preferences'
  import RouteControl from './RouteControl.svelte'
  import Dashboard from './dashboard.svelte'
  import Track from './track.svelte'
  import Timeline from './Timeline.svelte'
  import Goals from './Goals.svelte'
  import Analytics from './Analytics.svelte'
  import Insights from './Insights.svelte'
  import AfterNomie from './AfterNomie.svelte'
  import Tests from './tests/tests.svelte'
  import Uoms from './Uoms.svelte'
  import Awards from './Awards.svelte'
  // import Language from './tests/language.svelte'
  import Faq from './faq.svelte'
  import History from './history.svelte'
  import Settings from './settings.svelte'
  import Export from './export.svelte'
  import Setup from './setup.svelte'
  import TestAi from './test-ai.svelte'
  import NomieBlockly from './nomie-blockly.svelte'
  import SoloToday from '../domains/solo/solo-today.svelte'
  import SoloStory from '../domains/solo/solo-story.svelte'
  import SoloLog from '../domains/solo/solo-log.svelte'
  import SoloSettings from '../domains/solo/solo-settings.svelte'
  import { SoloMode } from '../domains/solo/SoloStore'
  import { TrackableStore } from '../domains/trackable/TrackableStore'
</script>

<!-- primary={false}: no automatic focus on each page's heading (iOS outlines it and taps get stuck on it) -->
<Router primary={false}>
  <RouteControl />
  <Route path="/">
    {#if $SoloMode.on}
      <SoloToday />
    {:else if !$TrackableStore.ready && $Prefs.soloMode !== 'off'}
      <!-- Trackers still loading: don't flash the classic board before the one-tracker app -->
    {:else if $Prefs.startPage === 'track'}
      <!-- <Track /> -->
      <Track />
    {:else if $Prefs.startPage === 'dashboard'}
      <Dashboard />
    {:else if $Prefs.startPage === 'timeline'}
      <Timeline />
    {:else if $Prefs.startPage === 'history'}
      <Timeline />
    {:else if $Prefs.startPage === 'goals'}
      <Goals />
    {:else}
      <!-- <Track /> -->
      <Track />
    {/if}
  </Route>
  <Route path="/story">
    <SoloStory />
  </Route>
  <Route path="/log">
    <SoloLog />
  </Route>
  <Route path="/track">
    <!-- <Track /> -->
    <Track />
  </Route>
  <Route path="/analytics">
    <Analytics />
  </Route>
  <Route path="/insights">
    <Insights />
  </Route>
  <Route path="/afternomie">
    <AfterNomie />
  </Route>
  <Route path="/nomie-blockly">
    <NomieBlockly />
  </Route>
  <Route path="/timeline">
    <Timeline />
  </Route>
  <Route path="/goals">
    <Goals />
  </Route>
  <Route path="/test">
    <Tests />
  </Route>

  <Route path="/uoms">
    <Uoms />
  </Route>
  <Route path="/awards">
    <Awards />
  </Route>

  <!-- <Route path="/lang">
    <Language />
  </Route> -->
  <Route path="/dashboard">
    <Dashboard />
  </Route>
  <Route path="/faq">
    <Faq />
  </Route>
  <Route path="/history">
    <History />
  </Route>
  <Route path="/history/:date">
    <History />
  </Route>

  <Route path="/settings">
    {#if $SoloMode.on}
      <SoloSettings />
    {:else}
      <Settings />
    {/if}
  </Route>
  <!-- The full Nomie settings, reachable from the short one -->
  <Route path="/settings/nomie">
    <Settings />
  </Route>
  <Route path="/settings/export">
    <Export />
  </Route>
  <Route path="/settings/export/csv">
    <Csv />
  </Route>
  <Route path="/files">
    <FileBrowser />
  </Route>

  <Route path="/files/*path" let:params>
    <FileBrowser path={params.path} />
  </Route>
  <Route path="/setup">
    <Setup />
  </Route>
  <Route path="/test-ai">
    <TestAi />
  </Route>
</Router>
