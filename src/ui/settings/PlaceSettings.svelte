<script lang="ts">
  import { restoreBooks, updateBooks } from '../../db/books'
  import { addPlace, deletePlace } from '../../db/places'
  import { placeKey, placesOf, sameLocation } from '../../core/locations'
  import { showSnackbar } from '../../lib/snackbar.svelte'
  import { library } from '../../lib/store.svelte'
  import Dialog from '../Dialog.svelte'
  import Icon from '../Icon.svelte'

  // Lieux (« Où ») : ajouter un lieu vide, renommer ou retirer un lieu sur tous ses livres.
  const places = $derived(placesOf(library.allBooks, library.places))
  /** Lieu en cours de modification ; null = nouveau lieu. */
  let editing = $state<{ name: string; count: number } | null>(null)
  let input = $state('')
  let dialog = $state(false)
  const idsOf = (name: string) =>
    library.allBooks.filter((b) => sameLocation(b.location, name)).map((b) => b.id)
  const savedAs = (name: string) => library.places.some((p) => p.id === placeKey(name))

  function open(p: { name: string; count: number } | null) {
    editing = p
    input = p?.name ?? ''
    dialog = true
  }
  async function save(e: Event) {
    e.preventDefault()
    const to = input.trim()
    dialog = false
    if (!to) return
    if (!editing) {
      const existing = places.find((p) => sameLocation(p.name, to))
      if (existing) {
        showSnackbar(`« ${existing.name} » existe déjà`)
        return
      }
      await addPlace(to)
      showSnackbar(`« ${to} » ajouté : choisissez-le dans le champ « Où » d’un livre`)
      return
    }
    const from = editing.name
    if (to === from) return
    const wasSaved = savedAs(from)
    if (wasSaved) {
      await deletePlace(from)
      await addPlace(to)
    }
    const before = await updateBooks(idsOf(from), { location: to })
    showSnackbar({
      text: `« ${from} » renommé en « ${to} »`,
      action: 'Annuler',
      onAction: async () => {
        await restoreBooks(before)
        if (wasSaved) {
          await deletePlace(to)
          await addPlace(from)
        }
      },
    })
  }
  async function remove() {
    if (!editing) return
    const from = editing.name
    dialog = false
    const wasSaved = await deletePlace(from)
    const before = await updateBooks(idsOf(from), { location: undefined })
    showSnackbar({
      text: before.length
        ? `Lieu « ${from} » retiré de ${before.length} livre(s)`
        : `Lieu « ${from} » supprimé`,
      action: 'Annuler',
      onAction: async () => {
        await restoreBooks(before)
        if (wasSaved) await addPlace(from)
      },
    })
  }
</script>

{#if places.length}
  <ul class="list places">
    {#each places as p (p.name)}
      <li>
        <button class="list-item ripple" aria-label="Modifier {p.name}" onclick={() => open(p)}>
          <Icon name="place" />
          <span class="text">
            <span class="headline">{p.name}</span>
            <span class="supporting">
              {p.count ? `${p.count} livre${p.count > 1 ? 's' : ''}` : 'Aucun livre'}
            </span>
          </span>
          <Icon name="edit" />
        </button>
      </li>
    {/each}
  </ul>
{:else}
  <div class="empty">
    <Icon name="place" size={48} />
    <p class="headline">Aucun lieu pour l’instant</p>
    <p class="supporting-text">
      Indiquez où se trouve un livre (chez les parents, maison de campagne…) dans le champ « Où » de
      sa fiche, ou pour plusieurs livres à la fois après un appui long. Vous pouvez aussi en créer
      un ici.
    </p>
  </div>
{/if}
<div class="settings-block add">
  <button class="tonal" onclick={() => open(null)}>
    <Icon name="add-location" size={18} />Ajouter un lieu
  </button>
</div>

<Dialog bind:open={dialog} title={editing ? 'Modifier le lieu' : 'Nouveau lieu'}>
  <form id="place-form" onsubmit={save}>
    <label class="field">
      <span>Nom du lieu</span>
      <input
        bind:value={input}
        placeholder="Ex. chez les parents"
        enterkeyhint="done"
        autocomplete="off"
      />
    </label>
  </form>
  {#snippet actions()}
    {#if editing}
      <button class="text" onclick={remove}>
        {editing.count ? 'Retirer des livres' : 'Supprimer'}
      </button>
    {/if}
    <button class="text" onclick={() => (dialog = false)}>Annuler</button>
    <button class="text" type="submit" form="place-form" disabled={!input.trim()}>
      {editing ? 'Renommer' : 'Ajouter'}
    </button>
  {/snippet}
</Dialog>

<style>
  .add {
    padding-top: 8px;
  }
  .places {
    padding-top: 8px;
  }
  .places .list-item {
    color: var(--md-on-surface-variant);
  }
  .empty {
    display: grid;
    justify-items: center;
    gap: 8px;
    text-align: center;
    padding: 48px 32px 16px;
    color: var(--md-on-surface-variant);
  }
  .empty .headline {
    font: var(--md-title-medium);
    color: var(--md-on-surface);
    margin: 8px 0 0;
  }
  .empty p {
    margin: 0;
  }
</style>
