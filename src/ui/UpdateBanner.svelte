<script lang="ts">
  import { appUpdate } from '../lib/appUpdate.svelte'
  let dismissed = $state(false)
</script>

{#if appUpdate.available && !dismissed}
  <!-- Bannière M3 : sous la barre d'application, texte puis actions texte à droite. -->
  <div class="banner" role="status">
    <p>Une nouvelle version de Robliv est disponible.</p>
    <div class="actions">
      <button class="text" onclick={() => (dismissed = true)}>Plus tard</button>
      <!-- Lien externe : Android l'ouvre dans le navigateur, qui télécharge l'APK à installer. -->
      <a class="button text" href={appUpdate.available.url}>Mettre à jour</a>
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
  .actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }
</style>
