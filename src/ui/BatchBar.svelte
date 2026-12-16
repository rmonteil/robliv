<script lang="ts">
  import { ME_ID, STATUS_LABELS, type Book, type ReadStatus } from '../core/types'
  import { restoreBooks, updateBooks } from '../db/books'
  import { setBookSeries } from '../db/series'
  import { tick } from '../lib/haptics'
  import { onBack } from '../lib/native.svelte'
  import type { Selection } from '../lib/selection.svelte'
  import { showSnackbar } from '../lib/snackbar.svelte'
  import { library, ownerName } from '../lib/store.svelte'
  import Dialog from './Dialog.svelte'
  import LoanDialog from './LoanDialog.svelte'
  import { askReminderPermission } from '../lib/loanReminders.svelte'
  import { placesOf } from '../core/locations'
  import Icon from './Icon.svelte'
  import Menu from './Menu.svelte'
  import TopAppBar from './TopAppBar.svelte'

  /**
   * Barre contextuelle du mode sélection (remplace la barre d'application) :
   * fermer, compteur, tout sélectionner, statut, propriétaire, autres actions.
   */
  let { selection, all }: { selection: Selection; all: string[] } = $props()

  let seriesDialog = $state(false)
  let seriesName = $state('')
  let deleteDialog = $state(false)
  let placeDialog = $state(false)
  let placeName = $state('')
  const places = $derived(placesOf(library.allBooks, library.places))

  async function clearPlace() {
    placeDialog = false
    await apply({ location: undefined }, `${plural(n)} : lieu retiré`)
  }
  async function submitPlace(e: Event) {
    e.preventDefault()
    const name = placeName.trim()
    if (!name) return
    placeDialog = false
    await apply({ location: name }, `${plural(n)} : ${name}`)
  }

  // Le retour Android quitte le mode sélection au lieu de changer d'écran.
  $effect(() => {
    if (!selection.active) return
    return onBack(() => selection.clear())
  })

  const n = $derived(selection.ids.length)
  const plural = (k: number) => `${k} livre${k > 1 ? 's' : ''}`

  async function apply(changes: Partial<Omit<Book, 'id' | 'addedAt'>>, text: string) {
    const ids = [...selection.ids]
    tick()
    const before = await updateBooks(ids, changes)
    selection.clear()
    showSnackbar({ text, action: 'Annuler', onAction: () => void restoreBooks(before) })
  }

  async function setStatus(v: string) {
    await apply({ status: v as ReadStatus }, `${plural(n)} : ${STATUS_LABELS[v as ReadStatus]}`)
  }

  async function setOwner(v: string) {
    const name = ownerName(v)
    const hidden = !library.visibleOwners.includes(v)
    await apply(
      { ownerId: v === ME_ID ? undefined : v },
      `${plural(n)} pour ${name}${hidden ? ' (masqués ici)' : ''}`,
    )
  }

  async function addToSeries(e: Event) {
    e.preventDefault()
    const name = seriesName.trim()
    if (!name) return
    seriesDialog = false
    const ids = [...selection.ids]
    for (const id of ids) {
      const book = library.allBooks.find((b) => b.id === id)
      await setBookSeries(id, name, book?.seriesNumber)
    }
    selection.clear()
    showSnackbar(`${plural(ids.length)} ajouté${ids.length > 1 ? 's' : ''} à « ${name} »`)
  }

  let loanDialog = $state(false)
  const anyLoaned = $derived(
    selection.ids.some((id) => library.allBooks.find((b) => b.id === id)?.loan),
  )
  async function lend(loan: NonNullable<Book['loan']>) {
    if (loan.due) void askReminderPermission()
    await apply({ loan }, `${plural(n)} prêté${n > 1 ? 's' : ''} à ${loan.to}`)
  }
  async function returned() {
    const k = n
    await apply({ loan: undefined }, `${plural(k)} rendu${k > 1 ? 's' : ''}`)
  }

  async function remove() {
    deleteDialog = false
    const k = n
    await apply({ deleted: true }, `${plural(k)} supprimé${k > 1 ? 's' : ''}`)
  }
</script>

<TopAppBar back close title="{n} sélectionné{n > 1 ? 's' : ''}">
  {#snippet actions()}
    <button
      class="icon-button"
      onclick={() => selection.toggleAll(all)}
      aria-label="Tout sélectionner"
      title="Tout sélectionner"
    >
      <Icon name="select-all" />
    </button>
    <Menu
      icon="bookmark"
      label="Changer le statut"
      items={Object.entries(STATUS_LABELS).map(([value, label]) => ({ value, label }))}
      onselect={(v) => void setStatus(v)}
    />
    {#if library.owners.length > 1}
      <Menu
        icon="person"
        label="Changer le propriétaire"
        items={library.owners.map((o) => ({ value: o.id, label: o.name }))}
        onselect={(v) => void setOwner(v)}
      />
    {/if}
    <Menu
      icon="more"
      label="Autres actions"
      items={[
        { value: 'lend', label: 'Prêter…' },
        ...(anyLoaned ? [{ value: 'return', label: 'Marquer comme rendus' }] : []),
        { value: 'place', label: 'Changer le lieu…' },
        { value: 'series', label: 'Ajouter à une série…' },
        { value: 'delete', label: 'Supprimer…' },
      ]}
      onselect={(v) => {
        if (v === 'series') {
          seriesName = ''
          seriesDialog = true
        } else if (v === 'lend') {
          loanDialog = true
        } else if (v === 'return') {
          void returned()
        } else if (v === 'place') {
          placeName = ''
          placeDialog = true
        } else deleteDialog = true
      }}
    />
  {/snippet}
</TopAppBar>

<Dialog bind:open={seriesDialog} title="Ajouter à une série">
  <form id="batch-series" onsubmit={addToSeries}>
    <label class="field">
      <span>Nom de la série</span>
      <input bind:value={seriesName} list="batch-series-names" autocomplete="off" />
    </label>
    <datalist id="batch-series-names">
      {#each library.series as s (s.id)}<option value={s.name}></option>{/each}
    </datalist>
  </form>
  {#snippet actions()}
    <button class="text" onclick={() => (seriesDialog = false)}>Annuler</button>
    <button class="text" type="submit" form="batch-series" disabled={!seriesName.trim()}>
      Ajouter
    </button>
  {/snippet}
</Dialog>

<Dialog bind:open={placeDialog} title="Où sont ces livres ?">
  <form id="batch-place" onsubmit={submitPlace}>
    <label class="field">
      <span>Lieu</span>
      <input
        bind:value={placeName}
        list="batch-places"
        placeholder="Ex. maison de campagne"
        autocomplete="off"
      />
    </label>
    <datalist id="batch-places">
      {#each places as p (p.name)}<option value={p.name}></option>{/each}
    </datalist>
  </form>
  {#snippet actions()}
    <button class="text" onclick={clearPlace}>Retirer</button>
    <button class="text" onclick={() => (placeDialog = false)}>Annuler</button>
    <button class="text" type="submit" form="batch-place" disabled={!placeName.trim()}>
      Enregistrer
    </button>
  {/snippet}
</Dialog>

<LoanDialog bind:open={loanDialog} title="Prêter {plural(n)}" onsave={(l) => void lend(l)} />

<Dialog bind:open={deleteDialog} title="Supprimer {plural(n)} ?">
  Vous pourrez annuler juste après.
  {#snippet actions()}
    <button class="text" onclick={() => (deleteDialog = false)}>Annuler</button>
    <button class="text" onclick={remove}>Supprimer</button>
  {/snippet}
</Dialog>
