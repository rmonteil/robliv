<script lang="ts">
  import { guessPreset, planTitles, TITLE_PRESETS } from '../core/seriesTitles'
  import type { Book, Series } from '../core/types'
  import { renameBooks, restoreBooks } from '../db/books'
  import { tick as haptic } from '../lib/haptics'
  import { onBack } from '../lib/native.svelte'
  import { showSnackbar } from '../lib/snackbar.svelte'
  import Icon from './Icon.svelte'
  import TopAppBar from './TopAppBar.svelte'

  /**
   * Harmoniser les titres d'une série : un modèle (« {série} - Tome {nn} : {titre} »),
   * l'aperçu de chaque titre, modifiable ligne par ligne, puis « Appliquer » (annulable).
   */
  let { series, books, onclose }: { series: Series; books: Book[]; onclose: () => void } = $props()

  $effect(() => onBack(onclose))

  // svelte-ignore state_referenced_locally
  let pattern = $state(guessPreset(books, series.name))
  /** Titres retouchés à la main, par livre ; effacés quand le modèle change. */
  let edits = $state<Record<string, string>>({})

  const plan = $derived(planTitles(books, series.name, pattern))
  const rows = $derived(
    books.map((book, i) => {
      const value = edits[book.id] ?? plan[i].to ?? book.title
      const to = value.replace(/\s+/g, ' ').trim() || book.title
      return { book, value, to, skipped: plan[i].to === null && edits[book.id] === undefined }
    }),
  )
  const changes = $derived(rows.filter((r) => r.to !== r.book.title))

  // Le modèle choisi d'office peut être hors de l'écran dans la rangée de puces.
  let chips: HTMLDivElement
  $effect(() => {
    chips.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  })

  function choose(p: string) {
    haptic()
    pattern = p
    edits = {}
  }

  async function apply() {
    const before = await renameBooks(changes.map((r) => ({ id: r.book.id, title: r.to })))
    onclose()
    const n = before.length
    showSnackbar({
      text: `${n} titre${n > 1 ? 's' : ''} modifié${n > 1 ? 's' : ''}`,
      action: 'Annuler',
      onAction: () => void restoreBooks(before),
    })
  }
</script>

<TopAppBar back close title="Harmoniser les titres">
  {#snippet actions()}
    <button class="text apply" onclick={apply} disabled={!changes.length}>Appliquer</button>
  {/snippet}
</TopAppBar>

<section class="page">
  <div class="chips" bind:this={chips} role="group" aria-label="Modèles">
    {#each TITLE_PRESETS as p (p.pattern)}
      <button
        class="chip"
        class:on={pattern === p.pattern}
        aria-pressed={pattern === p.pattern}
        onclick={() => choose(p.pattern)}
      >
        {#if pattern === p.pattern}<Icon name="check" size={18} />{/if}{p.label}
      </button>
    {/each}
  </div>
  <label class="field">
    <span>Modèle</span>
    <input
      value={pattern}
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
      enterkeyhint="done"
      oninput={(e) => {
        pattern = e.currentTarget.value
        edits = {}
      }}
    />
  </label>
  <p class="hint">
    Repères : {'{série}'}, {'{n}'} (numéro), {'{nn}'} (sur deux chiffres), {'{titre}'} (titre du tome
    sans la série ni le numéro).
  </p>
  <p class="summary">
    {#if changes.length}
      {changes.length} titre{changes.length > 1 ? 's' : ''} sur {books.length} change{changes.length >
      1
        ? 'nt'
        : ''}
    {:else}
      Tous les titres suivent déjà ce modèle
    {/if}
  </p>
</section>

<ul class="list">
  {#each rows as row (row.book.id)}
    <li class="row">
      <span class="num">{row.book.seriesNumber ?? '?'}</span>
      <div class="text">
        <textarea
          rows="1"
          class:changed={row.to !== row.book.title}
          aria-label="Titre du tome {row.book.seriesNumber ?? ''}"
          value={row.value}
          enterkeyhint="done"
          onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), e.currentTarget.blur())}
          oninput={(e) => (edits[row.book.id] = e.currentTarget.value.replace(/\n/g, ' '))}
        ></textarea>
        <span class="supporting">
          {#if row.skipped}
            Sans numéro, inchangé
          {:else if row.to !== row.book.title}
            Avant : {row.book.title}
          {:else}
            Inchangé
          {/if}
        </span>
      </div>
    </li>
  {/each}
</ul>

<style>
  .chips {
    display: flex;
    gap: 8px;
    overflow-x: auto;
    scrollbar-width: none;
    margin: 0 calc(-1 * var(--gutter)) 16px;
    padding: 0 var(--gutter);
  }
  .chip {
    flex: none;
  }
  .hint,
  .summary {
    margin: 8px 0 0;
    font: var(--md-body-small);
    color: var(--md-on-surface-variant);
  }
  .summary {
    margin: 16px 0 8px;
    font: var(--md-title-small);
    color: var(--md-primary);
  }
  .row {
    display: flex;
    align-items: flex-start;
    gap: 16px;
    padding: 8px var(--gutter);
  }
  .num {
    width: 32px;
    flex: none;
    padding-top: 16px;
    text-align: right;
    font: var(--md-title-medium);
    color: var(--md-on-surface-variant);
    font-variant-numeric: tabular-nums;
  }
  .text {
    flex: 1;
    min-width: 0;
    display: grid;
    gap: 4px;
  }
  /* Titre sur plusieurs lignes si besoin, sans barre de défilement. */
  textarea {
    resize: none;
    field-sizing: content;
    min-height: 56px;
  }
  textarea:not(.changed) {
    border-color: var(--md-outline-variant);
    color: var(--md-on-surface-variant);
  }
  .supporting {
    font: var(--md-body-small);
    color: var(--md-on-surface-variant);
    overflow-wrap: anywhere;
  }
  .apply {
    margin-right: 8px;
  }
</style>
