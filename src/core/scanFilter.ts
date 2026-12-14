import { normalizeIsbn } from './isbn'

/**
 * Filtre les lectures de la caméra : une caméra lit le même code
 * des dizaines de fois par seconde. On ne garde que les ISBN valides,
 * et un même ISBN n'est retenu qu'une fois par fenêtre de `cooldownMs`.
 */
export class ScanFilter {
  private lastSeen = new Map<string, number>()

  constructor(private cooldownMs = 3000) {}

  /** Renvoie l'ISBN-13 à traiter, ou null s'il faut ignorer cette lecture. */
  accept(raw: string, now = Date.now()): string | null {
    const isbn = normalizeIsbn(raw)
    if (!isbn) return null
    const last = this.lastSeen.get(isbn)
    this.lastSeen.set(isbn, now)
    if (last !== undefined && now - last < this.cooldownMs) return null
    return isbn
  }
}
