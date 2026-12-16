<script lang="ts">
  import { ME_ID, STATUS_LABELS, type Book, type ReadStatus } from '../core/types'
  import { deleteBook, updateBook } from '../db/books'
  import { autoAssignSeries, confirmSeries, setBookSeries } from '../db/series'
  import { takeCoverPhoto } from '../lib/coverPhoto'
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
  import CoverViewer from './CoverViewer.svelte'
  import Dialog from './Dialog.svelte'
  import Icon from './Icon.svelte'
  import Menu from './Menu.svelte'
  import PlaceChips from './PlaceChips.svelte'
  import { onBack } from '../lib/native.svelte'
  import TopAppBar from './TopAppBar.svelte'
  import { tick as nextFrame } from 'svelte'

  let { id }: { id: string } = $props()
  const book = $derived(library.allBooks.find((b) => b.id === id))
  const series = $derived(book ? seriesOf(book) : undefined)
  let editSeries = $state(false)
  let seriesName = $state('')
  let seriesNumber = $state('')
  let confirmDelete = $state(false)

  /**
   * Fiche en lecture par défaut (seules les infos connues sont affichées) ;
   * « Modifier » ouvre les champs. Le retour Android referme le mode Modifier.
   */
  let editing = $state(false)
  $effect(() => {
    if (!editing) return
    return onBack(() => (editing = false))
  })
  /** Champ « Où » du mode Modifier, pour y aller directement depuis la fiche. */
  let placeInput = $state<HTMLInputElement>()
  /** Texte tapé dans « Où » pas encore enregistré (null = rien de tapé depuis l'ouverture). */
  let placeDraft = $state<string | null>(null)
  async function editPlace() {
    editing = true
    await nextFrame()
    placeInput?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    placeInput?.focus({ preventScroll: true })
  }
  let descOpen = $state(false)
  /** Image de couverture affichée (pour l'ouvrir en plein écran) et visionneuse. */
  let coverSrc = $state<string>()
  let viewer = $state(false)

  function onMore(v: string) {
    if (v === 'photo') void photo()
    else if (v === 'web') void refresh()
    else if (v === 'delete') confirmDelete = true
  }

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

<TopAppBar back title={editing ? 'Modifier le livre' : ''}>
  {#snippet actions()}
    {#if book && editing}
      <button class="text done" onclick={() => (editing = false)}>Terminé</button>
    {:else if book}
      <button
        class="icon-button"
        onclick={() => (editing = true)}
        aria-label="Modifier"
        title="Modifier"
      >
        <Icon name="edit" />
      </button>
      <Menu
        label="Plus d’actions"
        items={[
          { value: 'photo', label: 'Photographier la couverture' },
          ...(book.isbn13 && !refreshing
            ? [{ value: 'web', label: 'Compléter depuis internet' }]
            : []),
          { value: 'delete', label: 'Supprimer' },
        ]}
        onselect={onMore}
      />
    {/if}
  {/snippet}
</TopAppBar>

{#if !library.ready}
  <p></p>
{:else if !book}
  <p class="page supporting-text">Ce livre n’existe plus.</p>
{:else if editing}
  <article class="page edit">
    <button
      class="cover-button change ripple"
      onclick={photo}
      aria-label="Changer la couverture"
      title="Changer la couverture"
    >
      <Cover {book} size="lg" />
      <span class="badge"><Icon name="camera" /></span>
    </button>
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
        <span>Auteurs, séparés par des virgules</span>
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
                showSnackbar(`Livre de ${ownerName(v)} : masqué par le filtre Propriétaire`)
              }
            }}
          >
            {#each library.owners as o (o.id)}<option value={o.id}>{o.name}</option>{/each}
          </select>
        </label>
      {/if}
      <div class="wide place-field">
        <label class="field">
          <span>Où</span>
          <input
            bind:this={placeInput}
            value={book.location ?? ''}
            placeholder="Ex. chez les parents"
            autocomplete="off"
            oninput={(e) => (placeDraft = e.currentTarget.value)}
            onchange={text('location')}
          />
        </label>
        <PlaceChips
          value={placeDraft ?? book.location ?? ''}
          onpick={(name) => {
            placeDraft = null
            if (placeInput) placeInput.value = name
            save({ location: name })
          }}
        />
      </div>
      <label class="field wide">
        <span>Notes</span>
        <textarea rows="4" value={book.notes ?? ''} onchange={text('notes')}></textarea>
      </label>
    </div>
    <p class="hint supporting-text">Les modifications sont enregistrées au fur et à mesure.</p>
  </article>
{:else}
  <article class="page">
    <header>
      <!-- Un seul Cover (pas de bloc #if) : le recréer réinitialiserait l'image affichée. -->
      <button
        class="cover-button zoom ripple"
        onclick={() => (viewer = true)}
        disabled={!coverSrc}
        aria-label="Agrandir la couverture"
        title={coverSrc ? 'Agrandir la couverture' : undefined}
      >
        <Cover {book} size="lg" bind:shown={coverSrc} />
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

    <!-- Série et prêt : les deux choses qu'on change souvent, en lignes d'action. -->
    <div class="rows">
      {#if editSeries}
        <form class="series-form" onsubmit={saveSeries}>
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
        <div class="row">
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
          <div class="row-actions">
            {#if book.seriesToConfirm}
              <button class="tonal" onclick={() => confirmSeries(id)}>
                <Icon name="check" size={18} />Confirmer
              </button>
            {/if}
            <button class="text" onclick={startEditSeries}>Modifier la série</button>
          </div>
        </div>
      {:else}
        <button class="list-item ripple" onclick={startEditSeries}>
          <Icon name="series" />
          <span class="text"><span class="headline">Ajouter à une série</span></span>
          <Icon name="add" />
        </button>
      {/if}

      {#if book.loan}
        {@const late = isOverdue(book.loan)}
        <div class="row">
          <div class="list-item">
            <Icon name="loan" />
            <span class="text">
              <span class="headline">Prêté à {book.loan.to}</span>
              <span class="supporting" class:late>{loanDetail(book.loan)}</span>
            </span>
          </div>
          <div class="row-actions">
            <button class="tonal" onclick={returned}>
              <Icon name="check" size={18} />Rendu
            </button>
            <button class="text" onclick={() => (loanDialog = true)}>Modifier le prêt</button>
          </div>
        </div>
      {:else}
        <button class="list-item ripple" onclick={() => (loanDialog = true)}>
          <Icon name="loan" />
          <span class="text"><span class="headline">Prêter…</span></span>
          <Icon name="add" />
        </button>
      {/if}

      <button class="list-item ripple" onclick={editPlace}>
        <Icon name="place" />
        <span class="text">
          <span class="headline">{book.location || 'Où est ce livre ?'}</span>
          {#if book.location}<span class="supporting">Où</span>{/if}
        </span>
        <Icon name="edit" />
      </button>
    </div>

    {#if book.description}
      <button class="description" class:open={descOpen} onclick={() => (descOpen = !descOpen)}>
        <span class="desc-text">{book.description}</span>
        {#if book.description.length > 220}
          <span class="more">{descOpen ? 'Moins' : 'Plus'}</span>
        {/if}
      </button>
    {/if}

    {#if book.notes}
      <h2 class="section-title">Notes</h2>
      <p class="notes">{book.notes}</p>
    {/if}

    <h2 class="section-title">Infos</h2>
    <dl class="infos">
      {#if book.publisher}<div>
          <dt>Éditeur</dt>
          <dd>{book.publisher}</dd>
        </div>{/if}
      {#if book.publishedDate}<div>
          <dt>Année</dt>
          <dd>{book.publishedDate}</dd>
        </div>{/if}
      {#if book.pages}<div>
          <dt>Pages</dt>
          <dd>{book.pages}</dd>
        </div>{/if}
      {#if library.owners.length > 1}
        <div>
          <dt>Propriétaire</dt>
          <dd>{ownerName(book.ownerId ?? ME_ID)}</dd>
        </div>
      {/if}
      {#if book.isbn13}<div>
          <dt>ISBN</dt>
          <dd>{book.isbn13}</dd>
        </div>{/if}
      <div>
        <dt>Ajouté le</dt>
        <dd>{new Date(book.addedAt).toLocaleDateString('fr-FR')}</dd>
      </div>
      {#if book.metaSources?.length}
        <div>
          <dt>Sources</dt>
          <dd>{book.metaSources.join(', ')}</dd>
        </div>
      {/if}
    </dl>
    {#if !book.publisher || !book.publishedDate || !book.pages}
      <button class="text complete" onclick={() => (editing = true)}>
        <Icon name="edit" size={18} />Compléter les infos
      </button>
    {/if}
  </article>
{/if}

{#if coverSrc && book}
  <CoverViewer bind:open={viewer} src={coverSrc} alt={book.title || 'Couverture'} />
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
  .rows {
    margin: 16px calc(-1 * var(--gutter)) 0;
  }
  .rows .list-item {
    color: var(--md-on-surface-variant);
  }
  .rows .list-item .headline {
    color: var(--md-on-surface);
  }
  .row-actions {
    display: flex;
    gap: 8px;
    padding: 0 var(--gutter) 8px 56px;
  }
  .late {
    color: var(--md-error);
  }
  .series-form {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    padding: 8px var(--gutter);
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
    display: block;
    width: 100%;
    margin: 16px 0 0;
    padding: 0;
    border: none;
    border-radius: 0;
    background: none;
    text-align: left;
    white-space: normal;
    font: var(--md-body-medium);
    color: var(--md-on-surface-variant);
  }
  .desc-text {
    display: -webkit-box;
    -webkit-line-clamp: 4;
    line-clamp: 4;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .description.open .desc-text {
    display: block;
  }
  .more {
    display: block;
    margin-top: 4px;
    font: var(--md-label-large);
    color: var(--md-primary);
  }
  .section-title {
    padding-left: 0;
    padding-right: 0;
    margin-top: 16px;
  }
  .notes {
    margin: 0;
    white-space: pre-wrap;
    font: var(--md-body-medium);
  }
  .infos {
    margin: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));
    gap: 12px 16px;
  }
  dt {
    font: var(--md-body-small);
    color: var(--md-on-surface-variant);
  }
  dd {
    margin: 0;
    font: var(--md-body-large);
    overflow-wrap: anywhere;
  }
  .complete {
    margin: 12px 0 0 -12px;
  }
  .fields {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
    gap: 16px 12px;
    margin: 16px 0;
  }
  .wide {
    grid-column: 1 / -1;
  }
  .hint {
    margin: 0;
  }
  .done {
    margin-right: 8px;
  }
  .cover-button {
    padding: 0;
    border: none;
    background: none;
    border-radius: var(--md-shape-xs);
    min-height: 0;
    align-self: flex-start;
    position: relative;
  }
  .cover-button.zoom {
    cursor: zoom-in;
  }
  /* Sans image (couverture teintée), rien à agrandir. */
  .cover-button:disabled {
    opacity: 1;
    cursor: default;
  }
  .cover-button.change {
    display: block;
    margin: 0 auto 16px;
  }
  /* Pastille appareil photo : en mode Modifier, la couverture se change d'un appui. */
  .badge {
    position: absolute;
    right: 8px;
    bottom: 8px;
    width: 40px;
    height: 40px;
    border-radius: var(--md-shape-full);
    display: grid;
    place-items: center;
    background: var(--md-primary-container);
    color: var(--md-on-primary-container);
    box-shadow: 0 1px 3px rgb(0 0 0 / 0.2);
  }
  /* Tablette et ordinateur : couverture plus grande, infos sur plusieurs colonnes. */
  @media (min-width: 840px) {
    header {
      gap: 24px;
    }
    header :global(.cover.lg) {
      width: 12rem;
    }
    h1 {
      font: var(--md-headline-medium);
    }
  }
  .place-field {
    display: grid;
  }
</style>
