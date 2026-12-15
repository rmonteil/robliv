<script lang="ts">
  import { ME_ID, STATUS_LABELS, type Book, type ReadStatus } from '../core/types'
  import { deleteBook, updateBook } from '../db/books'
  import { autoAssignSeries, confirmSeries, setBookSeries } from '../db/series'
  import { takeCoverPhoto } from '../lib/coverPhoto'
  import { locationsOf } from '../core/locations'
  import { isOverdue, loanDetail } from '../core/loans'
  import { askReminderPermission } from '../lib/loanReminders.svelte'
  import LoanDialog from './LoanDialog.svelte'
  import { enrich } from '../lib/enrich'
  import { back } from '../lib/router.svelte'
  import { library, ownerName, seriesOf } from '../lib/store.svelte'
  import { tick } from '../lib/haptics'
  import { showSnackbar } from '../lib/snackbar.svelte'
  import BookMeta from './BookMeta.svelte'
  import Cover from './Cover.svelte'
  import Dialog from './Dialog.svelte'
  import Icon from './Icon.svelte'
  import TopAppBar from './TopAppBar.svelte'

  let { id }: { id: string } = $props()
  const book = $derived(library.allBooks.find((b) => b.id === id))
  const series = $derived(book ? seriesOf(book) : undefined)
  let editSeries = $state(false)
  let seriesName = $state('')
  let seriesNumber = $state('')
  let confirmDelete = $state(false)

  function startEditSeries() {
    seriesName = series?.name ?? ''
    seriesNumber = book?.seriesNumber?.toString() ?? ''
    editSeries = true
  }

  async function saveSeries(e: Event) {
    e.preventDefault()
    const n = Number(seriesNumber.replace(',', '.'))
    await setBookSeries(
      id,
      seriesName.trim() || null,
      seriesNumber && Number.isFinite(n) ? n : undefined,
    )
    editSeries = false
  }
  let refreshing = $state(false)

  let loanDialog = $state(false)
  function saveLoan(loan: NonNullable<Book['loan']>) {
    const first = !book?.loan
    save({ loan })
    if (loan.due) void askReminderPermission()
    showSnackbar(first ? `Prêté à ${loan.to}` : 'Prêt modifié')
  }
  function returned() {
    const before = book?.loan
    if (!before) return
    tick()
    save({ loan: undefined })
    showSnackbar({
      text: `Rendu par ${before.to}`,
      action: 'Annuler',
      onAction: () => save({ loan: before }),
    })
  }

  function save(changes: Partial<Book>) {
    void updateBook(id, changes)
  }

  const text = (key: keyof Book) => (e: Event) =>
    save({ [key]: (e.currentTarget as HTMLInputElement).value.trim() || undefined })

  async function refresh() {
    if (!book) return
    refreshing = true
    showSnackbar('Recherche des infos en ligne…')
    await enrich(book, { force: true })
    refreshing = false
    const after = library.allBooks.find((b) => b.id === id)
    showSnackbar(after?.metaState === 'not-found' ? 'Aucune info trouvée en ligne' : 'Fiche à jour')
  }

  async function photo() {
    try {
      const cover = await takeCoverPhoto()
      if (!cover) return
      await updateBook(id, { coverUrl: cover })
      showSnackbar('Couverture enregistrée')
    } catch (e) {
      showSnackbar(`Photo impossible : ${(e as Error).message}`)
    }
  }

  async function remove() {
    confirmDelete = false
    const title = book?.title
    await deleteBook(id)
    showSnackbar(title ? `« ${title} » supprimé` : 'Livre supprimé')
    back()
  }
</script>

<TopAppBar back>
  {#snippet actions()}
    {#if book?.isbn13}
      <button
        class="icon-button"
        onclick={refresh}
        disabled={refreshing}
        aria-label="Compléter depuis internet"
        title="Compléter depuis internet"
      >
        <Icon name="web" />
      </button>
    {/if}
    {#if book}
      <button
        class="icon-button"
        onclick={photo}
        aria-label="Photographier la couverture"
        title="Photographier la couverture"
      >
        <Icon name="camera" />
      </button>
      <button
        class="icon-button"
        onclick={() => (confirmDelete = true)}
        aria-label="Supprimer"
        title="Supprimer"
      >
        <Icon name="delete" />
      </button>
    {/if}
  {/snippet}
</TopAppBar>

{#if !library.ready}
  <p></p>
{:else if !book}
  <p class="page supporting-text">Ce livre n’existe plus.</p>
{:else}
  <article class="page">
    <header>
      <button
        class="cover-button ripple"
        onclick={photo}
        aria-label="Photographier la couverture"
        title="Photographier la couverture"
      >
        <Cover {book} size="lg" />
      </button>
      <div class="head">
        <h1>{book.title || 'Sans titre'}</h1>
        {#if book.subtitle}<p class="subtitle">{book.subtitle}</p>{/if}
        <p class="meta"><BookMeta {book} /></p>
        <div class="rating" role="group" aria-label="Note">
          {#each [1, 2, 3, 4, 5] as n (n)}
            <button
              class="icon-button"
              class:on={(book.rating ?? 0) >= n}
              aria-label="{n} sur 5"
              aria-pressed={(book.rating ?? 0) >= n}
              onclick={() => {
                tick()
                save({ rating: book.rating === n ? undefined : n })
              }}
            >
              <Icon name={(book.rating ?? 0) >= n ? 'star-fill' : 'star'} />
            </button>
          {/each}
        </div>
      </div>
    </header>

    <div class="segmented status" role="radiogroup" aria-label="Statut de lecture">
      {#each Object.entries(STATUS_LABELS) as [key, label] (key)}
        <button
          role="radio"
          aria-checked={book.status === key}
          class:on={book.status === key}
          onclick={() => {
            tick()
            save({ status: key as ReadStatus })
          }}
        >
          {#if book.status === key}<Icon name="check" size={18} />{/if}
          {label}
        </button>
      {/each}
    </div>

    <div class="series">
      {#if editSeries}
        <form onsubmit={saveSeries}>
          <label class="field grow">
            <span>Série (vide = aucune)</span>
            <input bind:value={seriesName} list="series-names" />
          </label>
          <label class="field number">
            <span>Tome</span>
            <input bind:value={seriesNumber} inputmode="decimal" />
          </label>
          <div class="form-actions">
            <button type="button" class="text" onclick={() => (editSeries = false)}>
              Annuler
            </button>
            <button class="primary" type="submit">Enregistrer</button>
          </div>
          <datalist id="series-names">
            {#each library.series as s (s.id)}<option value={s.name}></option>{/each}
          </datalist>
        </form>
      {:else if series}
        <a class="list-item ripple" href="#/serie/{series.id}">
          <Icon name="series" />
          <span class="text">
            <span class="headline">{series.name}</span>
            <span class="supporting">
              {book.seriesNumber !== undefined ? `Tome ${book.seriesNumber}` : 'Tome inconnu'}
              {#if book.seriesToConfirm}· détectée automatiquement{/if}
            </span>
          </span>
          <Icon name="chevron" />
        </a>
        <div class="series-actions">
          {#if book.seriesToConfirm}
            <button class="tonal" onclick={() => confirmSeries(id)}>
              <Icon name="check" size={18} />Confirmer
            </button>
          {/if}
          <button class="text" onclick={startEditSeries}>Modifier la série</button>
        </div>
      {:else}
        <button class="text add-series" onclick={startEditSeries}>
          <Icon name="add" size={18} />Ajouter à une série
        </button>
      {/if}
    </div>

    <div class="loan">
      {#if book.loan}
        {@const late = isOverdue(book.loan)}
        <div class="list-item">
          <Icon name="loan" />
          <span class="text">
            <span class="headline">Prêté à {book.loan.to}</span>
            <span class="supporting" class:late>{loanDetail(book.loan)}</span>
          </span>
        </div>
        <div class="series-actions">
          <button class="tonal" onclick={returned}>
            <Icon name="check" size={18} />Rendu
          </button>
          <button class="text" onclick={() => (loanDialog = true)}>Modifier le prêt</button>
        </div>
      {:else}
        <button class="text add-series" onclick={() => (loanDialog = true)}>
          <Icon name="loan" size={18} />Prêter…
        </button>
      {/if}
    </div>

    {#if book.description}<p class="description">{book.description}</p>{/if}

    <div class="fields">
      <label class="field wide">
        <span>Titre</span>
        <input
          value={book.title}
          onchange={async (e) => {
            await updateBook(id, { title: e.currentTarget.value.trim() })
            await autoAssignSeries(id)
          }}
        />
      </label>
      <label class="field wide">
        <span>Sous-titre</span>
        <input value={book.subtitle ?? ''} onchange={text('subtitle')} />
      </label>
      <label class="field wide">
        <span>Auteurs</span>
        <input
          value={book.authors.join(', ')}
          onchange={(e) =>
            save({
              authors: e.currentTarget.value
                .split(',')
                .map((a) => a.trim())
                .filter(Boolean),
            })}
        />
      </label>
      <label class="field">
        <span>Éditeur</span>
        <input value={book.publisher ?? ''} onchange={text('publisher')} />
      </label>
      <label class="field">
        <span>Année</span>
        <input
          value={book.publishedDate ?? ''}
          inputmode="numeric"
          onchange={text('publishedDate')}
        />
      </label>
      <label class="field">
        <span>Pages</span>
        <input
          type="number"
          inputmode="numeric"
          min="0"
          value={book.pages ?? ''}
          onchange={(e) => save({ pages: Number(e.currentTarget.value) || undefined })}
        />
      </label>
      {#if library.owners.length > 1}
        <label class="field">
          <span>Propriétaire</span>
          <select
            value={book.ownerId ?? ME_ID}
            onchange={(e) => {
              const v = e.currentTarget.value
              save({ ownerId: v === ME_ID ? undefined : v })
              if (!library.visibleOwners.includes(v)) {
                showSnackbar(
                  `Livre de ${ownerName(v)} : masqué dans la bibliothèque (voir Réglages)`,
                )
              }
            }}
          >
            {#each library.owners as o (o.id)}<option value={o.id}>{o.name}</option>{/each}
          </select>
        </label>
      {/if}
      <label class="field">
        <span>Où</span>
        <input
          value={book.location ?? ''}
          list="book-places"
          placeholder="Ex. chez les parents"
          autocomplete="off"
          onchange={text('location')}
        />
        <datalist id="book-places">
          {#each locationsOf(library.allBooks) as p (p.name)}<option value={p.name}></option>{/each}
        </datalist>
      </label>
      <label class="field wide">
        <span>Notes</span>
        <textarea rows="3" value={book.notes ?? ''} onchange={text('notes')}></textarea>
      </label>
    </div>

    <p class="footer">
      {#if book.isbn13}ISBN {book.isbn13} ·{/if}
      Ajouté le {new Date(book.addedAt).toLocaleDateString('fr-FR')}
      {#if book.metaSources?.length}· Infos : {book.metaSources.join(', ')}{/if}
    </p>
  </article>
{/if}

<LoanDialog
  bind:open={loanDialog}
  loan={book?.loan}
  title={book?.loan ? 'Modifier le prêt' : 'Prêter ce livre'}
  onsave={saveLoan}
/>

<Dialog bind:open={confirmDelete} title="Supprimer ce livre ?">
  {book?.title ? `« ${book.title} » sera retiré` : 'Ce livre sera retiré'} de votre bibliothèque, sur
  tous vos appareils.
  {#snippet actions()}
    <button onclick={() => (confirmDelete = false)}>Annuler</button>
    <button class="danger" onclick={remove}>Supprimer</button>
  {/snippet}
</Dialog>

<style>
  header {
    display: flex;
    gap: 16px;
    align-items: flex-start;
    padding-top: 8px;
  }
  .head {
    flex: 1;
    min-width: 0;
  }
  h1 {
    font: var(--md-headline-small);
    margin-bottom: 4px;
    overflow-wrap: anywhere;
  }
  .subtitle {
    margin: 0 0 4px;
    font: var(--md-body-large);
    color: var(--md-on-surface-variant);
  }
  .meta {
    margin: 0 0 8px;
    font: var(--md-body-medium);
  }
  .rating {
    display: flex;
    margin-left: -12px;
  }
  .rating .icon-button {
    margin: 0;
    width: 40px;
    height: 48px;
  }
  .status {
    margin-top: 24px;
  }
  .series {
    margin: 16px calc(-1 * var(--gutter)) 0;
  }
  .loan {
    margin: 8px calc(-1 * var(--gutter)) 0;
  }
  .loan .add-series {
    margin-left: calc(var(--gutter) + 4px);
  }
  .late {
    color: var(--md-error);
  }
  .series .list-item {
    color: var(--md-on-surface-variant);
  }
  .series-actions {
    display: flex;
    gap: 8px;
    padding: 0 var(--gutter);
  }
  .add-series {
    margin-left: 4px;
  }
  .series form {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    padding: 0 var(--gutter);
  }
  .grow {
    flex: 1;
    min-width: 12rem;
  }
  .number {
    flex: 0 0 6rem;
  }
  .form-actions {
    width: 100%;
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }
  .description {
    margin: 24px 0 0;
    font: var(--md-body-medium);
    color: var(--md-on-surface-variant);
  }
  .fields {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
    gap: 16px 12px;
    margin: 24px 0;
  }
  .wide {
    grid-column: 1 / -1;
  }
  .footer {
    font: var(--md-body-small);
    color: var(--md-on-surface-variant);
    margin: 0;
  }
  .cover-button {
    padding: 0;
    border: none;
    background: none;
    border-radius: var(--md-shape-xs);
    min-height: 0;
    align-self: flex-start;
  }
</style>
