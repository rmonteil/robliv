<script lang="ts">
  import { normalizeIsbn } from './core/isbn'

  let input = $state('')
  const isbn = $derived(normalizeIsbn(input))
</script>

<main>
  <h1>Robliv</h1>
  <p class="tagline">Vos livres, simplement.</p>

  <label>
    <span>ISBN</span>
    <input bind:value={input} inputmode="numeric" placeholder="978…" autocomplete="off" />
  </label>
  {#if input.trim()}
    <p class:ok={isbn} class="result">
      {isbn ? `ISBN-13 valide : ${isbn}` : 'ISBN invalide'}
    </p>
  {/if}
</main>

<style>
  main {
    max-width: 36rem;
    margin: 0 auto;
    padding: 3rem 1.5rem;
  }
  h1 {
    margin: 0;
    font-size: 2rem;
    letter-spacing: -0.02em;
  }
  .tagline {
    margin: 0.25rem 0 2rem;
    color: var(--muted);
  }
  label {
    display: grid;
    gap: 0.4rem;
    font-size: 0.85rem;
    color: var(--muted);
  }
  input {
    font: inherit;
    font-size: 1.1rem;
    padding: 0.7rem 0.9rem;
    border: 1px solid color-mix(in srgb, var(--fg) 15%, transparent);
    border-radius: var(--radius);
    background: transparent;
    color: var(--fg);
  }
  input:focus {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }
  .result {
    color: var(--accent);
  }
  .result.ok {
    color: var(--muted);
  }
</style>
