<script lang="ts">
  import TopAppBar from '../TopAppBar.svelte'
  import AboutSettings from './AboutSettings.svelte'
  import AppearanceSettings from './AppearanceSettings.svelte'
  import BackupSettings from './BackupSettings.svelte'
  import { groupTitle } from './catalog'
  import NotificationSettings from './NotificationSettings.svelte'
  import OwnerSettings from './OwnerSettings.svelte'
  import PlaceSettings from './PlaceSettings.svelte'
  import SyncSettings from './SyncSettings.svelte'

  /** Sous-menu des Réglages (/reglages/<id>), ouvert comme un écran enfant. */
  let { id }: { id: string } = $props()
</script>

<TopAppBar back title={groupTitle(id) || 'Réglages'} />

<section>
  {#if id === 'apparence'}
    <AppearanceSettings />
  {:else if id === 'proprietaires'}
    <OwnerSettings />
  {:else if id === 'lieux'}
    <PlaceSettings />
  {:else if id === 'notifications'}
    <NotificationSettings />
  {:else if id === 'synchronisation'}
    <SyncSettings />
  {:else if id === 'sauvegarde'}
    <BackupSettings />
  {:else if id === 'a-propos'}
    <AboutSettings />
  {/if}
</section>
