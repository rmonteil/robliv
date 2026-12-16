import { liveQuery } from 'dexie'
import { ME_ID, type Book, type Owner, type Place, type Series } from '../core/types'
import { db } from '../db/db'
import { ownersFrom } from '../db/owners'

/** Propriétaires affichés par défaut (réglage propre à l'appareil, nom de clé historique). */
const DEFAULT_KEY = 'robliv.visibleOwners'

function readDefault(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(DEFAULT_KEY) ?? 'null') as unknown
    if (Array.isArray(v) && v.every((x) => typeof x === 'string') && v.length) return v
  } catch {
    /* valeur invalide : défaut */
  }
  return [ME_ID]
}

/**
 * Bibliothèque réactive : se met à jour à chaque écriture dans IndexedDB.
 * `books` ne contient que les livres des propriétaires affichés (filtre « Propriétaire » de la
 * Bibliothèque et des Séries, remis à `defaultOwners` à chaque lancement) ;
 * `allBooks` les contient tous (fiche livre, ajout, scanner).
 */
export const library = $state({
  allBooks: [] as Book[],
  books: [] as Book[],
  series: [] as Series[],
  owners: [ownersFrom([])[0]] as Owner[],
  /** Lieux créés dans les réglages (les autres lieux viennent des livres, voir placesOf). */
  places: [] as Place[],
  /** Réglage : propriétaires affichés à l'ouverture de l'app (« moi » seul, sauf choix contraire). */
  defaultOwners: readDefault(),
  /** Filtre en cours, commun à la Bibliothèque et aux Séries. */
  visibleOwners: readDefault(),
  /** Propriétaire des livres ajoutés pendant cette session (ajout, scanner). */
  addOwner: ME_ID,
  ready: false,
})

export function ownerOf(book: Book): string {
  return book.ownerId ?? ME_ID
}

function refreshVisible() {
  const shown = new Set(library.visibleOwners)
  library.books = library.allBooks.filter((b) => shown.has(ownerOf(b)))
}

liveQuery(() => db.books.toArray()).subscribe({
  next: (all) => {
    library.allBooks = all.filter((b) => !b.deleted)
    refreshVisible()
    library.ready = true
  },
  error: (e) => console.error('[robliv] lecture de la base', e),
})

liveQuery(() => db.series.toArray()).subscribe({
  next: (all) => {
    library.series = all.filter((s) => !s.deleted)
  },
  error: (e) => console.error('[robliv] lecture des séries', e),
})

liveQuery(() => db.places.toArray()).subscribe({
  next: (all) => {
    library.places = all.filter((p) => !p.deleted)
  },
  error: (e) => console.error('[robliv] lecture des lieux', e),
})

liveQuery(() => db.owners.toArray()).subscribe({
  next: (all) => {
    library.owners = ownersFrom(all)
    const ids = new Set(library.owners.map((o) => o.id))
    // Un propriétaire supprimé (ici ou sur un autre appareil) disparaît des choix.
    const keptDefault = library.defaultOwners.filter((id) => ids.has(id))
    if (keptDefault.length !== library.defaultOwners.length) setDefaultOwners(keptDefault)
    const kept = library.visibleOwners.filter((id) => ids.has(id))
    if (kept.length !== library.visibleOwners.length) setVisibleOwners(kept)
    if (!ids.has(library.addOwner)) library.addOwner = ME_ID
  },
  error: (e) => console.error('[robliv] lecture des propriétaires', e),
})

/** Filtre en cours : propriétaires dont les livres apparaissent dans la bibliothèque et les séries. */
export function setVisibleOwners(ids: string[]): void {
  library.visibleOwners = ids.length ? ids : [...library.defaultOwners]
  refreshVisible()
}

/** Réglage : propriétaires affichés par défaut ; s'applique aussi tout de suite au filtre. */
export function setDefaultOwners(ids: string[]): void {
  library.defaultOwners = ids.length ? ids : [ME_ID]
  localStorage.setItem(DEFAULT_KEY, JSON.stringify(library.defaultOwners))
  setVisibleOwners([...library.defaultOwners])
}

/** Vrai si le filtre propriétaire diffère du réglage par défaut. */
export function ownersFiltered(): boolean {
  const d = new Set(library.defaultOwners)
  return library.visibleOwners.length !== d.size || library.visibleOwners.some((id) => !d.has(id))
}

export function ownerName(id: string | undefined): string {
  return library.owners.find((o) => o.id === (id ?? ME_ID))?.name ?? ''
}

export function seriesOf(book: Book): Series | undefined {
  return book.seriesId ? library.series.find((s) => s.id === book.seriesId) : undefined
}
