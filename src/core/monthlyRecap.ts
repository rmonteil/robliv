import type { Book } from './types'

/**
 * Bilan mensuel : notification le 1er du mois à 10 h avec les chiffres du mois écoulé
 * (livres ajoutés, livres lus et leurs pages). La date de lecture (`readAt`) est notée quand
 * un livre passe à « Lu ».
 */

/** Identifiant de la notification du bilan (hors des plages prêts, mises à jour et séries). */
export const RECAP_NOTIFICATION_ID = 800_000_001

/** Ajoute ou retire `readAt` selon le changement de statut (un livre qui passe à « Lu » est daté). */
export function stampReadAt<T extends Partial<Pick<Book, 'status' | 'readAt'>>>(
  before: Pick<Book, 'status'>,
  changes: T,
  at: number,
): T {
  if (!changes.status || changes.status === before.status || 'readAt' in changes) return changes
  return { ...changes, readAt: changes.status === 'read' ? at : undefined }
}

export interface MonthlyRecap {
  /** Premier jour du mois résumé (ms, heure locale). */
  month: number
  added: number
  read: number
  pagesRead: number
  total: number
}

/** Prochain envoi : le 1er du mois à 10 h (aujourd'hui si on est le 1er avant 10 h). */
export function nextRecapAt(now = Date.now()): number {
  const d = new Date(now)
  const thisMonth = new Date(d.getFullYear(), d.getMonth(), 1, 10).getTime()
  return now < thisMonth ? thisMonth : new Date(d.getFullYear(), d.getMonth() + 1, 1, 10).getTime()
}

/** Chiffres du mois qui précède `sendAt` (le mois que la notification résume). */
export function monthlyRecap(books: Book[], sendAt: number): MonthlyRecap {
  const s = new Date(sendAt)
  const start = new Date(s.getFullYear(), s.getMonth() - 1, 1).getTime()
  const end = new Date(s.getFullYear(), s.getMonth(), 1).getTime()
  const inMonth = (t: number | undefined) => t !== undefined && t >= start && t < end
  const read = books.filter((b) => b.status === 'read' && inMonth(b.readAt))
  return {
    month: start,
    added: books.filter((b) => inMonth(b.addedAt)).length,
    read: read.length,
    pagesRead: read.reduce((n, b) => n + (b.pages ?? 0), 0),
    total: books.filter((b) => b.addedAt < end).length,
  }
}

const plural = (n: number, word: string, many = `${word}s`) =>
  `${n.toLocaleString('fr-FR')} ${n > 1 ? many : word}`

/** Titre et texte de la notification. */
export function recapMessage(r: MonthlyRecap): { title: string; body: string } {
  const month = new Date(r.month).toLocaleDateString('fr-FR', { month: 'long' })
  const of = /^[aeiou]/i.test(month) ? 'd’' : 'de '
  const parts: string[] = []
  if (r.added) parts.push(`${plural(r.added, 'livre ajouté', 'livres ajoutés')}`)
  if (r.read)
    parts.push(
      `${plural(r.read, 'livre lu', 'livres lus')}${r.pagesRead ? ` (${plural(r.pagesRead, 'page')})` : ''}`,
    )
  const head = parts.length ? `${parts.join(', ')}.` : 'Aucun livre ajouté ni lu ce mois-ci.'
  return {
    title: `Votre mois ${of}${month}`,
    body: `${head} Bibliothèque : ${plural(r.total, 'livre')}.`,
  }
}
