import type { Book, Place } from './types'

/** Lieux (« Où ») utilisés dans la bibliothèque, du plus fréquent au moins fréquent. */
export function locationsOf(books: Book[]): { name: string; count: number }[] {
  const counts = new Map<string, { name: string; count: number }>()
  for (const b of books) {
    const name = b.location?.trim()
    if (!name) continue
    const key = name.toLocaleLowerCase('fr')
    const e = counts.get(key)
    if (e) e.count++
    else counts.set(key, { name, count: 1 })
  }
  return [...counts.values()].sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name, 'fr'),
  )
}

/** Même lieu, sans tenir compte de la casse ni des espaces autour. */
export function sameLocation(a: string | undefined, b: string | undefined): boolean {
  return (a?.trim().toLocaleLowerCase('fr') ?? '') === (b?.trim().toLocaleLowerCase('fr') ?? '')
}

/** Clé d'un lieu : nom sans casse ni espaces autour. */
export function placeKey(name: string): string {
  return name.trim().toLocaleLowerCase('fr')
}

/**
 * Lieux des livres, puis lieux créés dans les réglages et encore vides (0 livre),
 * triés par nom.
 */
export function placesOf(books: Book[], saved: Place[]): { name: string; count: number }[] {
  const used = locationsOf(books)
  const keys = new Set(used.map((p) => placeKey(p.name)))
  const empty = saved
    .filter((p) => !p.deleted && p.name.trim() && !keys.has(placeKey(p.name)))
    .map((p) => ({ name: p.name.trim(), count: 0 }))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
  return [...used, ...empty]
}
