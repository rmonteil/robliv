<script lang="ts">
  import { appUpdate } from '../lib/appUpdate.svelte'
  let dismissed = $state(false)
</script>

{#if appUpdate.available && !dismissed}
  <div class="banner" role="status">
    <span>Une nouvelle version de Robliv est disponible.</span>
    <!-- Lien externe : Android l'ouvre dans le navigateur, qui télécharge l'APK à installer. -->
    <a class="button primary" href={appUpdate.available.url}>Mettre à jour</a>
    <button class="close" onclick={() => (dismissed = true)} aria-label="Plus tard">✕</button>
  </div>
{/if}

<style>
  .banner {
    display: flex;
    align-items: center;
    gap: 0.7rem;
    margin: 0.5rem 0;
    padding: 0.6rem 0.8rem;
    border-radius: var(--radius);
    background: var(--accent-soft);
    font-size: 0.88rem;
  }
  span {
    flex: 1;
  }
  .button {
    padding: 0.4rem 0.8rem;
  }
  .close {
    border: none;
    padding: 0.3rem;
    background: none;
    color: var(--muted);
  }
</style>
