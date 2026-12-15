<script lang="ts" module>
  export const SYNC_STATUS: Record<string, string> = {
    idle: 'À jour',
    syncing: 'Synchronisation…',
    offline: 'Hors ligne : reprise automatique au retour du réseau',
    'needs-auth': 'Session Google expirée',
    error: 'Échec de la dernière synchronisation',
  }
</script>

<script lang="ts">
  import { connectDrive, disconnectDrive, sync, syncNow } from '../../lib/sync.svelte'
  import Dialog from '../Dialog.svelte'
  import Icon from '../Icon.svelte'

  let confirmDisconnect = $state(false)
  function ago(t: number): string {
    if (!t) return 'jamais'
    const min = Math.round((Date.now() - t) / 60000)
    if (min < 1) return 'à l’instant'
    if (min < 60) return `il y a ${min} min`
    return new Date(t).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })
  }
</script>

<h2 class="section-title">Google Drive</h2>
<div class="settings-block">
  {#if !sync.available}
    <p class="supporting-text">
      La synchronisation n’est pas encore activée sur cette version de Robliv.
    </p>
  {:else if !sync.connected}
    <p class="supporting-text">
      Retrouvez la même bibliothèque sur tous vos appareils. Robliv range un seul fichier dans un
      dossier caché de votre Drive et ne voit aucun de vos autres fichiers.
    </p>
    <button class="primary" onclick={connectDrive}>Se connecter avec Google</button>
  {:else}
    <p class="status">
      <span class="headline">{SYNC_STATUS[sync.status] ?? ''}</span>
      <span class="supporting-text">
        Dernière synchro {ago(sync.lastSync)}{sync.pending
          ? ` · ${sync.pending} modification${sync.pending > 1 ? 's' : ''} en attente`
          : ''}
      </span>
    </p>
    {#if sync.error}<p class="error-text">{sync.error}</p>{/if}
    <div class="settings-actions">
      <button
        class={sync.status === 'needs-auth' ? 'primary' : 'tonal'}
        disabled={sync.status === 'syncing'}
        onclick={() => syncNow(true)}
      >
        <Icon name="sync" size={18} />
        {sync.status === 'needs-auth' ? 'Se reconnecter' : 'Synchroniser maintenant'}
      </button>
      <button class="text" onclick={() => (confirmDisconnect = true)}>Se déconnecter</button>
    </div>
  {/if}
  {#if !sync.connected && sync.error}<p class="error-text">{sync.error}</p>{/if}
</div>

<Dialog bind:open={confirmDisconnect} title="Se déconnecter de Google Drive ?">
  Les livres restent sur cet appareil et dans Drive ; seule la synchronisation s’arrête.
  {#snippet actions()}
    <button class="text" onclick={() => (confirmDisconnect = false)}>Annuler</button>
    <button
      class="text"
      onclick={async () => {
        confirmDisconnect = false
        await disconnectDrive()
      }}
    >
      Se déconnecter
    </button>
  {/snippet}
</Dialog>

<style>
  .status {
    display: grid;
    gap: 2px;
  }
  .headline {
    font: var(--md-body-large);
  }
</style>
