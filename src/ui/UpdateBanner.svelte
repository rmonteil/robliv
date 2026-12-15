<script lang="ts">
  import { appUpdate } from '../lib/appUpdate.svelte'
  import { installUpdate } from '../lib/apkUpdater'
  let dismissed = $state(false)
  /** null : rien en cours ; sinon pourcentage téléchargé. */
  let progress = $state<number | null>(null)
  let failed = $state('')

  async function update() {
    if (!appUpdate.available) return
    failed = ''
    progress = 0
    try {
      await installUpdate(appUpdate.available.url, (p) => (progress = p))
    } catch (e) {
      failed = (e as Error).message
    }
    progress = null
  }
</script>

{#if appUpdate.available && !dismissed}
  <!-- Bannière M3 : sous la barre d'application, texte puis actions texte à droite. -->
  <div class="banner" role="status">
    <p>
      {#if progress !== null}
        Téléchargement de la mise à jour… {progress} %
      {:else if failed}
        {failed}
      {:else}
        Une nouvelle version de Robliv est disponible.
      {/if}
    </p>
    {#if progress !== null}
      <progress max="100" value={progress}></progress>
    {/if}
    <div class="actions">
      {#if failed}
        <!-- Secours : téléchargement par le navigateur. -->
        <a class="button text" href={appUpdate.available.url}>Ouvrir dans le navigateur</a>
      {:else}
        <button class="text" onclick={() => (dismissed = true)}>Plus tard</button>
      {/if}
      <button class="text" disabled={progress !== null} onclick={update}>
        {failed ? 'Réessayer' : 'Mettre à jour'}
      </button>
    </div>
  </div>
{/if}

<style>
  .banner {
    margin: 8px var(--gutter);
    padding: 16px 8px 8px 16px;
    border-radius: var(--md-shape-md);
    background: var(--md-surface-container-high);
  }
  p {
    margin: 0 8px 8px 0;
    font: var(--md-body-medium);
  }
  progress {
    width: 100%;
    height: 4px;
    margin-bottom: 8px;
    accent-color: var(--md-primary);
  }
  .actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }
</style>
