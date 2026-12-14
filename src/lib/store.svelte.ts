import { liveQuery } from 'dexie'
import { ME_ID, type Book, type Owner, type Series } from '../core/types'
import { db } from '../db/db'
import { ownersFrom } from '../db/owners'

const VISIBLE_KEY = 'robliv.visibleOwners'

function readVisible(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(VISIBLE_KEY) ?? 'null') as unknown
    if (Array.isArray(v) && v.every((x) => typeof x === 'string') && v.length) return v
  } catch {
    /* valeur invalide : défaut */
  }
  return [ME_ID]
}

/**
 * Bibliothèque réactive : se met à jour à chaque écriture dans IndexedDB.
 * `books` ne contient que les livres des propriétaires affichés (réglage propre à l'appareil) ;
 * `allBooks` les contient tous (fiche livre, ajout, scanner).
 */
export const library = $state({
  allBooks: [] as Book[],
  books: [] as Book[],
  series: [] as Series[],
  owners: [ownersFrom([])[0]] as Owner[],
  visibleOwners: readVisible(),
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

liveQuery(() => db.owners.toArray()).subscribe({
  next: (all) => {
    library.owners = ownersFrom(all)
    const ids = new Set(library.owners.map((o) => o.id))
    // Un propriétaire supprimé (ici ou sur un autre appareil) disparaît des choix.
    const kept = library.visibleOwners.filter((id) => ids.has(id))
    if (kept.length !== library.visibleOwners.length) setVisibleOwners(kept)
    if (!ids.has(library.addOwner)) library.addOwner = ME_ID
  },
  error: (e) => console.error('[robliv] lecture des propriétaires', e),
})

/** Propriétaires dont les livres apparaissent dans la bibliothèque et les séries. */
export function setVisibleOwners(ids: string[]): void {
  library.visibleOwners = ids.length ? ids : [ME_ID]
  localStorage.setItem(VISIBLE_KEY, JSON.stringify(library.visibleOwners))
  refreshVisible()
}

export function ownerName(id: string | undefined): string {
  return library.owners.find((o) => o.id === (id ?? ME_ID))?.name ?? ''
}

export function seriesOf(book: Book): Series | undefined {
  return book.seriesId ? library.series.find((s) => s.id === book.seriesId) : undefined
}
