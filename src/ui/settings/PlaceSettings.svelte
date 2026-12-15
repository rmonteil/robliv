<script lang="ts">
  import { restoreBooks, updateBooks } from '../../db/books'
  import { locationsOf, sameLocation } from '../../core/locations'
  import { showSnackbar } from '../../lib/snackbar.svelte'
  import { library } from '../../lib/store.svelte'
  import Dialog from '../Dialog.svelte'
  import Icon from '../Icon.svelte'

  // Lieux (« Où ») : renommer ou retirer un lieu sur tous ses livres.
  const places = $derived(locationsOf(library.allBooks))
  let editing = $state<string | null>(null)
  let input = $state('')
  let dialog = $state(false)
  const idsOf = (name: string) =>
    library.allBooks.filter((b) => sameLocation(b.location, name)).map((b) => b.id)
  async function rename(e: Event) {
    e.preventDefault()
    const from = editing
    const to = input.trim()
    dialog = false
    if (!from || !to || to === from) return
    const before = await updateBooks(idsOf(from), { location: to })
    showSnackbar({
      text: `« ${from} » renommé en « ${to} »`,
      action: 'Annuler',
      onAction: () => void restoreBooks(before),
    })
  }
  async function remove() {
    const from = editing
    dialog = false
    if (!from) return
    const before = await updateBooks(idsOf(from), { location: undefined })
    showSnackbar({
      text: `Lieu « ${from} » retiré de ${before.length} livre(s)`,
      action: 'Annuler',
      onAction: () => void restoreBooks(before),
    })
  }
</script>

{#if places.length}
  <ul class="list places">
    {#each places as p (p.name)}
      <li>
        <button
          class="list-item ripple"
          aria-label="Modifier {p.name}"
          onclick={() => {
            editing = p.name
            input = p.name
            dialog = true
          }}
        >
          <Icon name="place" />
          <span class="text">
            <span class="headline">{p.name}</span>
            <span class="supporting">{p.count} livre{p.count > 1 ? 's' : ''}</span>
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
      sa fiche, ou pour plusieurs livres à la fois après un appui long.
    </p>
  </div>
{/if}

<Dialog bind:open={dialog} title="Modifier le lieu">
  <form id="place-form" onsubmit={rename}>
    <label class="field">
      <span>Nom du lieu</span>
      <input bind:value={input} autocomplete="off" />
    </label>
  </form>
  {#snippet actions()}
    <button class="text" onclick={remove}>Retirer des livres</button>
    <button class="text" onclick={() => (dialog = false)}>Annuler</button>
    <button class="text" type="submit" form="place-form" disabled={!input.trim()}>
      Renommer
    </button>
  {/snippet}
</Dialog>

<style>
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
    padding: 64px 32px;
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
