<svelte:options runes={true} />

<script lang="ts">
  import SoloShell from './solo-shell.svelte'
  import AppIcon from '../../components/icon/app-icon.svelte'
  import IonIcon from '../../components/icon/ion-icon.svelte'
  import { ChevronForwardOutline } from '../../components/icon/nicons'
  import Avatar from '../../components/avatar/avatar.svelte'
  import { navigate } from '../../vendor/svelte-navigator'
  import { SoloMode, setSoloMode } from './SoloStore'
  import { Prefs, setDocumentTheme, type ThemeTypes } from '../preferences/Preferences'
  import { openTrackableEditor } from '../trackable/trackable-editor/TrackableEditorStore'
  import { BackupDaysAgo, generateBackup } from '../backup/BackupStore'
  import { AppVersion } from '../../modules/app-version/app-version'
  import Storage from '../storage/storage'
  import Remote from '../../modules/remote/remote'

  /** The few settings a one-tracker app needs; everything else is one tap away */
  const trackable = $derived($SoloMode.trackable)

  // Sync: CouchDB/PouchDB keeps its remote in local storage. Read it the way the
  // sync engine does (the saved shape has `url`; older ones had `host`).
  const sync = $derived.by(() => {
    if ($Prefs.storageType !== 'pouchdb') return { on: false, where: '' }
    try {
      const remote = new Remote(Storage.local.get('pouchdb-remote'))
      const where = remote.url?.host || ''
      return { on: !!(remote.syncEnabled && where), where }
    } catch (e) {
      return { on: false, where: '' }
    }
  })

  const backupLine = $derived(
    !Number.isFinite($BackupDaysAgo) || $BackupDaysAgo >= 9000
      ? 'No backup downloaded on this device yet'
      : $BackupDaysAgo === 0
        ? 'Last downloaded today'
        : `Last downloaded ${$BackupDaysAgo} day${$BackupDaysAgo === 1 ? '' : 's'} ago`
  )

  const setTheme = (theme: ThemeTypes) => {
    $Prefs.theme = theme
    setDocumentTheme(theme)
  }

  const themes: Array<[ThemeTypes, string]> = [
    ['auto', 'Auto'],
    ['light', 'Light'],
    ['dark', 'Dark'],
  ]
  const layouts: Array<['on' | 'off' | undefined, string]> = [
    [undefined, 'Auto'],
    ['on', 'On'],
    ['off', 'Off'],
  ]
</script>

<SoloShell current="settings" title="Settings">
  <div class="sset">
    <h1 class="solo-heading sset-title">Settings</h1>

    <div class="sset-group">
      {#if trackable}
        <button type="button" class="sset-row" on:click={() => openTrackableEditor(trackable)}>
          <span class="sset-badge" style="background:{trackable.color || 'var(--solo-spray)'}">
            <Avatar emoji={trackable.emoji} src={trackable.avatar} label={trackable.label} color="#ffffff" size={24} />
          </span>
          <span class="sset-text">
            <span class="sset-label">{trackable.label}</span>
            <span class="sset-sub">Name, color, icon and how it counts</span>
          </span>
          <IonIcon icon={ChevronForwardOutline} size={18} className="sset-chevron" />
        </button>
      {/if}
      <button type="button" class="sset-row" on:click={() => navigate('/settings/nomie#data-marker')}>
        <span class="sset-dot" class:on={sync.on}></span>
        <span class="sset-text">
          <span class="sset-label">{sync.on ? 'Syncing' : sync.where ? 'Sync is off' : 'Not syncing'}</span>
          <span class="sset-sub"
            >{sync.on
              ? `With ${sync.where}`
              : sync.where
                ? `Set up with ${sync.where}, but switched off`
                : 'Your sneezes stay on this device'}</span
          >
        </span>
        <IonIcon icon={ChevronForwardOutline} size={18} className="sset-chevron" />
      </button>
      <button type="button" class="sset-row" on:click={() => generateBackup()}>
        <AppIcon name="floppy-disk" size={22} className="sset-icon" />
        <span class="sset-text">
          <span class="sset-label">Download a backup</span>
          <span class="sset-sub">{backupLine}</span>
        </span>
      </button>
    </div>

    <h2 class="sset-head">Appearance</h2>
    <div class="sset-group">
      <div class="sset-row static">
        <span class="sset-text"><span class="sset-label">Theme</span></span>
        <div class="sset-seg" role="radiogroup" aria-label="Theme">
          {#each themes as [value, label] (value)}
            <button
              type="button"
              role="radio"
              aria-checked={($Prefs.theme || 'auto') === value}
              class:on={($Prefs.theme || 'auto') === value}
              on:click={() => setTheme(value)}>{label}</button
            >
          {/each}
        </div>
      </div>
      <div class="sset-row static">
        <span class="sset-text"><span class="sset-label">24-hour clock</span></span>
        <button
          type="button"
          role="switch"
          aria-checked={!!$Prefs.use24hour}
          aria-label="24-hour clock"
          class="sset-switch"
          class:on={$Prefs.use24hour}
          on:click={() => ($Prefs.use24hour = !$Prefs.use24hour)}
        ><span></span></button>
      </div>
    </div>

    <h2 class="sset-head">Story</h2>
    <div class="sset-group">
      <div class="sset-row static">
        <span class="sset-text">
          <span class="sset-label">Show years with no data</span>
          <span class="sset-sub">Empty rows in the seasons grid, like 2019 and 2020</span>
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={!!$Prefs.soloShowEmptyYears}
          aria-label="Show years with no data"
          class="sset-switch"
          class:on={$Prefs.soloShowEmptyYears}
          on:click={() => ($Prefs.soloShowEmptyYears = !$Prefs.soloShowEmptyYears)}
        ><span></span></button>
      </div>
    </div>

    <h2 class="sset-head">Layout</h2>
    <div class="sset-group">
      <div class="sset-row static stack">
        <span class="sset-text">
          <span class="sset-label">Simple layout</span>
          <span class="sset-sub">Today, Story and Log. Auto turns it on when only one tracker is visible; Off brings back the full Nomie app.</span>
        </span>
        <div class="sset-seg" role="radiogroup" aria-label="Simple layout">
          {#each layouts as [value, label] (label)}
            <button
              type="button"
              role="radio"
              aria-checked={$Prefs.soloMode === value}
              class:on={$Prefs.soloMode === value}
              on:click={() => setSoloMode(value)}>{label}</button
            >
          {/each}
        </div>
      </div>
    </div>

    <div class="sset-group sset-last">
      <button type="button" class="sset-row" on:click={() => navigate('/settings/nomie')}>
        <AppIcon name="gear-six" size={22} className="sset-icon" />
        <span class="sset-text">
          <span class="sset-label">All Nomie settings</span>
          <span class="sset-sub">Sync setup, import, plugins, everything else</span>
        </span>
        <IonIcon icon={ChevronForwardOutline} size={18} className="sset-chevron" />
      </button>
    </div>

    <p class="sset-version solo-muted">Nomie {AppVersion}</p>
  </div>
</SoloShell>

<style global>
  .sset {
    padding: 1.5rem 1.25rem 2rem;
  }
  .sset-title {
    font-size: 2rem;
    padding: 0 0.25rem;
  }
  .sset-head {
    margin: 2rem 0.25rem 0.5rem;
    font-size: 0.95rem;
    font-weight: 700;
    color: var(--solo-muted);
  }
  .sset-group {
    margin-top: 1.25rem;
    border-radius: 1rem;
    background: var(--solo-raised);
    overflow: hidden;
  }
  .sset-head + .sset-group {
    margin-top: 0;
  }
  .sset-last {
    margin-top: 2rem;
  }
  .sset-row {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 0.85rem;
    padding: 0.85rem 1rem;
    text-align: left;
    min-height: 3.5rem;
  }
  .sset-row + .sset-row {
    border-top: 1px solid var(--solo-faint);
  }
  .sset-row.stack {
    flex-direction: column;
    align-items: stretch;
    gap: 0.75rem;
  }
  .sset-text {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
  }
  .sset-label {
    font-size: 1.02rem;
    font-weight: 600;
  }
  .sset-sub {
    font-size: 0.85rem;
    line-height: 1.35;
    color: var(--solo-muted);
  }
  .sset-badge {
    width: 2.25rem;
    height: 2.25rem;
    border-radius: 0.7rem;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .sset-icon {
    color: var(--solo-spray);
    width: 2.25rem;
  }
  .sset-dot {
    width: 2.25rem;
    display: flex;
    justify-content: center;
    flex-shrink: 0;
  }
  .sset-dot::before {
    content: '';
    width: 0.7rem;
    height: 0.7rem;
    border-radius: 9999px;
    background: var(--solo-muted);
  }
  .sset-dot.on::before {
    background: #34c759;
    box-shadow: 0 0 0 4px rgba(52, 199, 89, 0.2);
  }
  .sset-chevron {
    color: var(--solo-muted);
    flex-shrink: 0;
  }

  .sset-seg {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: 1fr;
    padding: 0.2rem;
    border-radius: 0.65rem;
    background: var(--solo-bg);
    flex-shrink: 0;
  }
  .sset-seg button {
    padding: 0.35rem 0.8rem;
    border-radius: 0.5rem;
    font-size: 0.9rem;
    font-weight: 600;
    color: var(--solo-muted);
  }
  .sset-seg button.on {
    color: var(--solo-ink);
    background: var(--solo-raised);
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.18);
  }
  .dark .sset-seg button.on {
    background: var(--solo-faint);
  }

  .sset-switch {
    position: relative;
    width: 3.1rem;
    height: 1.9rem;
    border-radius: 9999px;
    background: var(--solo-faint);
    flex-shrink: 0;
    transition: background 150ms ease;
  }
  .sset-switch span {
    position: absolute;
    top: 0.15rem;
    left: 0.15rem;
    width: 1.6rem;
    height: 1.6rem;
    border-radius: 9999px;
    background: #fff;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
    transition: transform 150ms ease;
  }
  .sset-switch.on {
    background: #34c759;
  }
  .sset-switch.on span {
    transform: translateX(1.2rem);
  }
  .sset-version {
    margin-top: 1.5rem;
    text-align: center;
    font-size: 0.8rem;
  }
</style>
