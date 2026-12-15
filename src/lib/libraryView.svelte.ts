import type { ReadStatus } from '../core/types'
import { library, ownersFiltered, setVisibleOwners } from './store.svelte'

export type Sort = 'recent' | 'oldest' | 'title' | 'author' | 'series' | 'status'
/** Filtre série : toutes, dans une série, sans série, à confirmer, ou l'id d'une série. */
export type SeriesFilter = 'all' | 'in' | 'none' | 'confirm' | string

const SORTS: Sort[] = ['recent', 'oldest', 'title', 'author', 'series', 'status']
const saved = localStorage.getItem('robliv.sort') as Sort | null

/**
 * État de la vue Bibliothèque, gardé le temps de la session (revenir d'une fiche ne
 * réinitialise ni la recherche ni les filtres). Le tri et l'affichage sont mémorisés.
 */
export const libraryView = $state({
  query: '',
  status: 'all' as ReadStatus | 'all',
  series: 'all' as SeriesFilter,
  /** Lieu : 'all', 'none' (non précisé) ou le nom d'un lieu. */
  location: 'all' as string,
  /** Seulement les livres prêtés. */
  loaned: false,
  sort: (saved && SORTS.includes(saved) ? saved : 'recent') as Sort,
  view: (localStorage.getItem('robliv.view') === 'grid' ? 'grid' : 'list') as 'list' | 'grid',
})

export function setSort(sort: Sort) {
  libraryView.sort = sort
  localStorage.setItem('robliv.sort', sort)
}
export function setView(view: 'list' | 'grid') {
  libraryView.view = view
  localStorage.setItem('robliv.view', view)
}
export function hasFilters(): boolean {
  return (
    libraryView.status !== 'all' ||
    ownersFiltered() ||
    libraryView.series !== 'all' ||
    libraryView.location !== 'all' ||
    libraryView.loaned
  )
}
export function clearFilters() {
  libraryView.status = 'all'
  setVisibleOwners([...library.defaultOwners])
  libraryView.series = 'all'
  libraryView.location = 'all'
  libraryView.loaned = false
}
