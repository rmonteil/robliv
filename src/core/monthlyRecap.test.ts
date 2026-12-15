import { describe, expect, it } from 'vitest'
import { monthlyRecap, nextRecapAt, recapMessage, stampReadAt } from './monthlyRecap'
import type { Book } from './types'

const t = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime()
const book = (p: Partial<Book>): Book => ({
  id: Math.random().toString(36),
  title: 'Livre',
  authors: [],
  status: 'to-read',
  metaState: 'manual',
  addedAt: t(2026, 1, 1),
  updatedAt: 0,
  deleted: false,
  ...p,
})

describe('nextRecapAt', () => {
  it('le 1er du mois suivant à 10 h', () => {
    expect(nextRecapAt(t(2026, 11, 15))).toBe(new Date(2026, 11, 1, 10).getTime())
    expect(nextRecapAt(t(2026, 12, 20))).toBe(new Date(2027, 0, 1, 10).getTime())
  })
  it('le jour même si on est le 1er avant 10 h', () => {
    expect(nextRecapAt(t(2026, 12, 1, 9))).toBe(new Date(2026, 11, 1, 10).getTime())
    expect(nextRecapAt(t(2026, 12, 1, 11))).toBe(new Date(2027, 0, 1, 10).getTime())
  })
})

describe('stampReadAt', () => {
  it('date un livre qui passe à Lu, efface la date sinon', () => {
    expect(stampReadAt({ status: 'reading' }, { status: 'read' }, 5)).toEqual({
      status: 'read',
      readAt: 5,
    })
    expect(stampReadAt({ status: 'read' }, { status: 'to-read' }, 5)).toEqual({
      status: 'to-read',
      readAt: undefined,
    })
  })
  it('ne touche à rien sans changement de statut', () => {
    expect(stampReadAt({ status: 'read' }, { status: 'read' }, 5)).toEqual({ status: 'read' })
    expect(stampReadAt({ status: 'read' }, { rating: 4 } as never, 5)).toEqual({ rating: 4 })
  })
})

describe('monthlyRecap', () => {
  const sendAt = new Date(2026, 11, 1, 10).getTime() // résume novembre 2026
  const books = [
    book({ addedAt: t(2026, 11, 3) }),
    book({ addedAt: t(2026, 11, 30, 23) }),
    book({ addedAt: t(2026, 10, 31), status: 'read', readAt: t(2026, 11, 2), pages: 300 }),
    book({ addedAt: t(2026, 6, 1), status: 'read', readAt: t(2026, 10, 2), pages: 100 }),
    book({ addedAt: t(2026, 12, 1, 8) }),
    // Repassé à « À lire » : ne compte plus comme lu.
    book({ addedAt: t(2026, 6, 1), status: 'to-read', readAt: t(2026, 11, 2), pages: 50 }),
  ]
  it('compte les ajouts et les lectures du mois écoulé', () => {
    expect(monthlyRecap(books, sendAt)).toEqual({
      month: new Date(2026, 10, 1).getTime(),
      added: 2,
      read: 1,
      pagesRead: 300,
      total: 5,
    })
  })
  it('message en français', () => {
    expect(recapMessage(monthlyRecap(books, sendAt))).toEqual({
      title: 'Votre mois de novembre',
      body: '2 livres ajoutés, 1 livre lu (300 pages). Bibliothèque : 5 livres.',
    })
    const oct = recapMessage({ month: t(2026, 10, 1), added: 0, read: 0, pagesRead: 0, total: 1 })
    expect(oct.title).toBe('Votre mois d’octobre')
    expect(oct.body).toBe('Aucun livre ajouté ni lu ce mois-ci. Bibliothèque : 1 livre.')
  })
})
