<script lang="ts">
  import { tick } from '../lib/haptics'
  import { library, ownersFiltered, setVisibleOwners } from '../lib/store.svelte'
  import Menu from './Menu.svelte'

  /**
   * Puce « Propriétaire » de la Bibliothèque et des Séries : choix multiple, partagé entre les deux
   * onglets. À l'ouverture de l'app, elle reprend le réglage « Affichés par défaut ».
   */
  const ALL = '*'
  const allOn = $derived(library.owners.every((o) => library.visibleOwners.includes(o.id)))
  const label = $derived.by(() => {
    if (allOn) return 'Tous les propriétaires'
    const names = library.owners
      .filter((o) => library.visibleOwners.includes(o.id))
      .map((o) => o.name)
    return names.length > 1 ? `${names[0]} +${names.length - 1}` : (names[0] ?? 'Propriétaire')
  })
  const items = $derived([
    { value: ALL, label: 'Tous les propriétaires' },
    ...library.owners.map((o) => ({ value: o.id, label: o.name })),
  ])

  function toggle(id: string) {
    tick()
    if (id === ALL) {
      setVisibleOwners(allOn ? [...library.defaultOwners] : library.owners.map((o) => o.id))
      return
    }
    const on = library.visibleOwners.includes(id)
    const next = on ? library.visibleOwners.filter((x) => x !== id) : [...library.visibleOwners, id]
    // Au moins un propriétaire reste coché.
    if (next.length) setVisibleOwners(next)
  }
</script>

{#if library.owners.length > 1}
  <Menu
    chip={label}
    active={ownersFiltered()}
    label="Filtrer par propriétaire"
    selected={allOn ? [ALL, ...library.visibleOwners] : library.visibleOwners}
    {items}
    onselect={toggle}
  />
{/if}
