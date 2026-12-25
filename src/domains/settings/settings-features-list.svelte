<svelte:options runes={true} />

<script lang="ts">
  import IconTile from '../../components/icon/icon-tile.svelte'
  import capitalize from 'lodash/capitalize'
  import ListItem from '../../components/list-item/list-item.svelte'
  import ToggleSwitch from '../../components/toggle-switch/toggle-switch.svelte'

  import { Lang } from '../../store/lang'

  import { Interact } from '../../store/interact'

  import tick from '../../utils/tick/tick'
  import locate from '../../modules/locate/locate'

  import List from '../../components/list/list.svelte'
  import { Prefs, setDocumentTheme, type ThemeTypes } from '../preferences/Preferences'

  import ButtonGroup from '../../components/button-group/button-group.svelte'
  import Button from '../../components/button/button.svelte'
  import { Device, setFontSize } from '../../store/device-store'
  import { openPinLock } from '../pin-lock/pin-helper'
  import { showToast } from '../../components/toast/ToastStore'

  import SelectPop from '../../select-pop/select-pop.svelte'

  const themes: Array<ThemeTypes> = ['light', 'dark', 'auto']
  let hasPin: boolean = $state(false)

  $effect(() => {
    if ($Prefs.usePin) {
      hasPin = true
    }
  })

  let methods = {
    // settingChange() {
    //   UserStore.saveMeta()
    // },

    async lockToggle(change) {
      await tick(100)
      let shouldLock = change
      if (shouldLock === true) {
        hasPin = false
        let pin: any = await openPinLock({
          canClose: true,
          isMatch(pin) {
            return true
          },
        })
        if (!pin) {
          $Prefs.usePin = undefined
        } else {
          $Prefs.usePin = pin
          showToast({ message: 'Pin Enabled' })
        }
      } else {
        let confirmDisable = await Interact.confirm(' Disable Pin?')
        if (confirmDisable) {
          $Prefs.usePin = undefined
          hasPin = false
          showToast({ message: 'Pin Disabled' })
        }
      }
    },
  }
</script>

<List solo outside title="Customize">
  <ListItem bottomLine={16} title={Lang.t('settings.start-page', 'Start Page')}>
    <div slot="right">
      <SelectPop
        id="start-page"
        value={capitalize($Prefs.startPage)}
        on:change={(evt) => {
          $Prefs.startPage = evt.detail.key
        }}
        options={['track', 'dashboard', 'goals', 'timeline', 'history'].map((t) => {
          return { key: t, value: capitalize(t), selected: $Prefs.startPage == t }
        })}
      />
      <!-- <select title="Select a Start Page" class="nselect clear" bind:value={$Prefs.startPage} on:change={(event) => {}}>
        <option value={'track'}>Track Tab</option>
        <option value={'dashboard'}>Dashboard</option>
        <option value={'goals'}>Goals</option>
        <option value={'timeline'}>Timeline</option>
        <option value={'history'}>History</option>
      </select> -->
    </div>
  </ListItem>

  <ListItem bottomLine={16} title={Lang.t('settings.use-location', 'Use Location')}>
    <div slot="right" class="ml-2">
      <!-- Turning it on is the moment to ask for permission; logging never nags for it -->
      <ToggleSwitch
        title="Location Lookup"
        bind:value={$Prefs.alwaysLocate}
        on:change={(evt) => evt.detail && locate().catch(() => {})}
      />
    </div>
  </ListItem>

  <!-- Pin Code -->
  <!-- description={Lang.t('settings.require-pin-description', "Don't forget it!")} -->
  <ListItem bottomLine={16} title={Lang.t('settings.require-pin', 'Require Access Pin')}>
    <div slot="right" class="ml-2">
      {#if hasPin}
        <button
          class=" toggle-pin-button whitespace-nowrap text-primary-500 text-right"
          on:click={() => {
            methods.lockToggle(false)
          }}
        >
          {Lang.t('settings.disable', 'Disable Pin')}
        </button>
      {:else}
        <button
          class=" toggle-pin-button whitespace-nowrap text-primary-500 text-right"
          on:click={() => {
            methods.lockToggle(true)
          }}
        >
          {Lang.t('settings.set-pin', 'Set Lock Pin')}
        </button>
      {/if}
      <!-- <ToggleSwitch value={hasPin} on:change={methods.lockToggle} />
      {hasPin ? 'has pin' : 'has no pin'} -->
    </div>
  </ListItem>

  
</List>

<div class="mb-4" />
<List solo>
  <ListItem bottomLine={52} title={Lang.t('settings.theme', 'Theme')}>
    <IconTile slot="left" name="palette" color="#5856D6" />
    <div slot="right">
      <SelectPop
        id="theme"
        on:change={(evt) => {
          $Prefs.theme = evt.detail.key
          setDocumentTheme($Prefs.theme)
        }}
        value={capitalize($Prefs.theme)}
        options={themes.map((theme) => {
          return {
            key: theme,
            value: capitalize(theme),
            selected: $Prefs.theme == theme,
          }
        })}
      />
      <!-- <ButtonGroup className="h-9" style="width:170px;">
        {#each themes as theme}
          <Button
            style="padding:0 10px !important;"
            color=""
            size="sm"
            className={`${$Prefs.theme === theme ? 'active' : ''}`}
            on:click={() => {
              $Prefs.theme = theme
              setDocumentTheme(theme)
            }}
          >
            {Lang.t(`theme.${theme}`)}
          </Button>
        {/each}
      </ButtonGroup> -->
    </div>
  </ListItem>

  <ListItem bottomLine={52} title={Lang.t('settings.font-size', 'Font Size')}>
    <IconTile slot="left" name="text-aa" color="#007AFF" />
    <div slot="right">
      <ButtonGroup style="width:170px;">
        {#each ['xs', 'sm', 'md', 'lg', 'xl'] as size}
          <Button
            style="padding:0 10px !important;"
            id="font-size-{size}"
            color=""
            size="sm"
            className={`${$Device.fontSize === size ? 'active' : ''}`}
            on:click={() => {
              setFontSize(size)
            }}
          >
            {#if size == 'xs'}<div class="text-xs leading-7">A</div>{/if}
            {#if size == 'sm'}<div class="text-sm leading-7">A</div>{/if}
            {#if size == 'md'}<div class="text-base leading-7">A</div>{/if}
            {#if size == 'lg'}<div class="text-lg leading-7">A</div>{/if}
            {#if size == 'xl'}<div class="text-xl leading-7">A</div>{/if}
          </Button>
        {/each}
      </ButtonGroup>
    </div>
  </ListItem>
</List>

<div class="mb-4" />

<List solo>
  <ListItem bottomLine={52} title={Lang.t('settings.show-all-board', 'Show All Board')}>
    <IconTile slot="left" name="squares-four" color="#30B0C7" />
    <div slot="right">
      <ToggleSwitch bind:value={$Prefs.allBoard} title="Toggle People Board" />
    </div>
  </ListItem>
  <ListItem bottomLine={52} title={Lang.t('settings.show-people-board', 'Show People Board')}>
    <IconTile slot="left" name="users" color="#34C759" />
    <div slot="right">
      <ToggleSwitch bind:value={$Prefs.peopleBoard} title="Toggle People Board" />
    </div>
  </ListItem>
  <ListItem bottomLine={52} title={Lang.t('settings.show-context-board', 'Show Context Board')}>
    <IconTile slot="left" name="lightbulb" color="#FFCC00" />
    <div slot="right">
      <ToggleSwitch bind:value={$Prefs.contextBoard} title="Toggle Context Board" />
    </div>
  </ListItem>
</List>

<div class="mb-4" />
<List solo>
  <ListItem bottomLine={52} title={Lang.t('settings.small-tracker-buttons', 'Compact Trackers')}>
    <IconTile slot="left" name="rows" color="#8E8E93" />
    <div slot="right">
      <ToggleSwitch bind:value={$Prefs.compactTrackers} title="Compact Tracker Buttons" />
    </div>
  </ListItem>

  <ListItem bottomLine={52} title={Lang.t('settings.hide-backup-reminder', 'Hide Backup Reminder')}>
    <IconTile slot="left" name="floppy-disk" color="#34C759" />
    <div slot="right">
      <ToggleSwitch bind:value={$Prefs.hideBackupMessage} title="Hide Backup Message" />
    </div>
  </ListItem>

  <ListItem bottomLine={52} title={Lang.t('settings.hide-message-notifications', 'Hide Message Alerts')}>
    <IconTile slot="left" name="bell-slash" color="#FF9500" />
    <div slot="right">
      <ToggleSwitch bind:value={$Prefs.hideMessages} title="Hide Nomie Messages" />
    </div>
  </ListItem>
</List>
