<script lang="ts">
  import { addOwner, deleteOwner, renameOwner } from '../../db/owners'
  import { ME_ID, type Owner } from '../../core/types'
  import { tick } from '../../lib/haptics'
  import { showSnackbar } from '../../lib/snackbar.svelte'
  import { library, ownerOf, setDefaultOwners } from '../../lib/store.svelte'
  import Dialog from '../Dialog.svelte'
  import Icon from '../Icon.svelte'

  let ownerDialog = $state(false)
  let editing = $state<Owner | null>(null)
  let nameInput = $state('')
  let confirmDelete = $state(false)

  const countOf = (id: string) => library.allBooks.filter((b) => ownerOf(b) === id).length
  function open(o: Owner | null) {
    editing = o
    nameInput = o?.name ?? ''
    ownerDialog = true
  }
  async function save() {
    const name = nameInput.trim()
    if (!name) return
    ownerDialog = false
    if (editing) await renameOwner(editing.id, name)
    else {
      const o = await addOwner(name)
      showSnackbar(`${o.name} ajouté : choisissez-le à l’ajout d’un livre ou sur sa fiche`)
    }
  }
  async function remove() {
    if (!editing) return
    const name = editing.name
    confirmDelete = false
    ownerDialog = false
    const n = await deleteOwner(editing.id)
    showSnackbar(n ? `${name} supprimé, ${n} livre(s) repris dans les vôtres` : `${name} supprimé`)
  }
  function toggleDefault(id: string, on: boolean, input: HTMLInputElement) {
    tick()
    const next = on ? [...library.defaultOwners, id] : library.defaultOwners.filter((x) => x !== id)
    if (!next.length) {
      input.checked = true
      showSnackbar('Gardez au moins un propriétaire affiché par défaut')
      return
    }
    setDefaultOwners(next)
  }
</script>

<h2 class="section-title">Affichés par défaut</h2>
<p class="supporting-text settings-intro">
  À l’ouverture de Robliv, la Bibliothèque et les Séries ne montrent que les livres des
  propriétaires cochés. La puce « Propriétaire » permet d’en voir d’autres à tout moment.
</p>
<ul class="list owners">
  {#each library.owners as o (o.id)}
    <li>
      <!-- Appui sur la ligne : renommer ou supprimer ; interrupteur : affiché par défaut. -->
      <button class="list-item" onclick={() => open(o)} aria-label="Modifier {o.name}">
        <Icon name="person" />
        <span class="text">
          <span class="headline">{o.name}</span>
          <span class="supporting">
            {countOf(o.id)} livre{countOf(o.id) > 1 ? 's' : ''}{o.id === ME_ID
              ? ' · propriétaire principal'
              : ''}
          </span>
        </span>
      </button>
      <input
        class="switch"
        type="checkbox"
        role="switch"
        aria-label="Afficher par défaut les livres de {o.name}"
        checked={library.defaultOwners.includes(o.id)}
        onchange={(e) => toggleDefault(o.id, e.currentTarget.checked, e.currentTarget)}
      />
    </li>
  {/each}
</ul>
<div class="settings-block add">
  <button class="tonal" onclick={() => open(null)}>
    <Icon name="person-add" size={18} />Ajouter un propriétaire
  </button>
</div>

<Dialog
  bind:open={ownerDialog}
  title={editing ? 'Modifier le propriétaire' : 'Nouveau propriétaire'}
>
  <form
    id="owner-form"
    onsubmit={(e) => {
      e.preventDefault()
      void save()
    }}
  >
    <label class="field">
      <span>Prénom ou nom</span>
      <input bind:value={nameInput} enterkeyhint="done" autocomplete="off" />
    </label>
  </form>
  {#snippet actions()}
    {#if editing && editing.id !== ME_ID}
      <button class="text danger" onclick={() => (confirmDelete = true)}>Supprimer</button>
    {/if}
    <button class="text" onclick={() => (ownerDialog = false)}>Annuler</button>
    <button class="text" type="submit" form="owner-form" disabled={!nameInput.trim()}>
      {editing ? 'Renommer' : 'Ajouter'}
    </button>
  {/snippet}
</Dialog>

<Dialog bind:open={confirmDelete} title="Supprimer {editing?.name} ?">
  Ses {editing ? countOf(editing.id) : 0} livre(s) restent dans Robliv et deviennent les vôtres.
  {#snippet actions()}
    <button class="text" onclick={() => (confirmDelete = false)}>Annuler</button>
    <button class="text" onclick={remove}>Supprimer</button>
  {/snippet}
</Dialog>

<style>
  .add {
    padding-top: 8px;
  }
  .owners li {
    display: flex;
    align-items: center;
    padding-right: var(--gutter);
  }
  .owners .list-item {
    flex: 1;
    min-width: 0;
    color: var(--md-on-surface-variant);
  }
</style>
