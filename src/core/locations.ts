import type { Book } from './types'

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
