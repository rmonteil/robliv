<script lang="ts">
  import { appUpdate } from '../lib/appUpdate.svelte'
  import { installUpdate } from '../lib/apkUpdater'
  import Dialog from './Dialog.svelte'

  /** Nouveautés affichées directement dans la bannière ; le reste est dans le dialogue. */
  const PREVIEW = 3

  let dismissed = $state(false)
  let showAll = $state(false)
  const items = $derived(appUpdate.changes.flatMap((c) => c.items))
  /** null : rien en cours ; sinon pourcentage téléchargé. */
  let progress = $state<number | null>(null)
  let failed = $state('')

  async function update() {
    showAll = false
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
    {#if items.length && progress === null && !failed}
      <ul aria-label="Nouveautés">
        {#each items.slice(0, PREVIEW) as item, i (i)}
          <li>{item}</li>
        {/each}
      </ul>
      {#if items.length > PREVIEW}
        <button class="text more" onclick={() => (showAll = true)}>
          Voir toutes les nouveautés ({items.length})
        </button>
      {/if}
    {/if}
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

<Dialog bind:open={showAll} title="Nouveautés">
  {#each appUpdate.changes as version (version.build)}
    <section>
      <h3>Version 0.{version.build}</h3>
      <ul>
        {#each version.items as item, i (i)}
          <li>{item}</li>
        {/each}
      </ul>
    </section>
  {/each}
  {#snippet actions()}
    <button class="text" onclick={() => (showAll = false)}>Fermer</button>
    <button class="text" onclick={update}>Mettre à jour</button>
  {/snippet}
</Dialog>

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
  ul {
    margin: 0 8px 8px 0;
    padding-left: 20px;
    font: var(--md-body-medium);
    color: var(--md-on-surface-variant);
  }
  li + li {
    margin-top: 4px;
  }
  .more {
    margin: 0 0 4px -12px;
  }
  section + section {
    margin-top: 16px;
  }
  h3 {
    margin: 0 0 4px;
    font: var(--md-title-small);
    color: var(--md-on-surface);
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
