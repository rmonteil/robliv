import { describe, expect, it } from 'vitest'
import {
  borrowersOf,
  fromDateInput,
  isOverdue,
  loanDetail,
  loanedBooks,
  toDateInput,
} from './loans'
import type { Book } from './types'

const d = (y: number, m: number, day: number, h = 0) => new Date(y, m - 1, day, h).getTime()
const book = (id: string, loan?: Book['loan']): Book => ({
  id,
  title: id,
  authors: [],
  status: 'to-read',
  metaState: 'manual',
  addedAt: 0,
  updatedAt: 0,
  deleted: false,
  loan,
})

describe('prêts', () => {
  const now = d(2026, 12, 15, 14)

  it('retard seulement après le jour prévu', () => {
    expect(isOverdue({ to: 'A', since: 0, due: d(2026, 12, 15) }, now)).toBe(false)
    expect(isOverdue({ to: 'A', since: 0, due: d(2026, 12, 14) }, now)).toBe(true)
    expect(isOverdue({ to: 'A', since: 0 }, now)).toBe(false)
    expect(isOverdue(undefined, now)).toBe(false)
  })

  it('tri : retards, puis date de retour, puis prêts les plus anciens', () => {
    const list = loanedBooks(
      [
        book('home'),
        book('nodue', { to: 'A', since: d(2026, 1, 1) }),
        book('later', { to: 'A', since: d(2026, 12, 1), due: d(2027, 1, 10) }),
        book('late', { to: 'B', since: d(2026, 11, 1), due: d(2026, 12, 1) }),
        book('soon', { to: 'A', since: d(2026, 12, 1), due: d(2026, 12, 20) }),
      ],
      now,
    )
    expect(list.map((b) => b.id)).toEqual(['late', 'soon', 'later', 'nodue'])
  })

  it('emprunteurs connus sans doublon de casse, les plus fréquents d’abord', () => {
    const books = [
      book('1', { to: 'Léa', since: 0 }),
      book('2', { to: 'Paul', since: 0 }),
      book('3', { to: 'léa ', since: 0 }),
    ]
    expect(borrowersOf(books)).toEqual(['Léa', 'Paul'])
  })

  it('détail lisible', () => {
    expect(loanDetail({ to: 'A', since: d(2026, 12, 6), due: d(2026, 12, 12) }, now)).toBe(
      'depuis le 6 déc. 2026 · en retard de 3 jours',
    )
    expect(loanDetail({ to: 'A', since: d(2026, 12, 6) }, now)).toBe('depuis le 6 déc. 2026')
  })

  it('dates de formulaire en heure locale', () => {
    expect(toDateInput(d(2026, 1, 5, 23))).toBe('2026-01-05')
    expect(fromDateInput('2026-01-05')).toBe(d(2026, 1, 5))
    expect(fromDateInput('')).toBeUndefined()
  })
})

describe('rappels de prêt', () => {
  it('un rappel à 10 h le jour du retour, seulement pour les retours à venir', async () => {
    const { planLoanReminders, reminderId } = await import('./loans')
    const now = d(2026, 12, 15, 14)
    const r = planLoanReminders(
      [
        book('a', { to: 'Léa', since: d(2026, 12, 1), due: d(2026, 12, 20) }),
        book('b', { to: 'Léa', since: d(2026, 12, 1), due: d(2026, 12, 15) }),
        book('c', { to: 'Léa', since: d(2026, 12, 1) }),
      ],
      now,
    )
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ bookId: 'a', at: d(2026, 12, 20, 10), id: reminderId('a') })
    expect(r[0].body).toBe('Prêté à Léa le 1 déc. 2026.')
    expect(reminderId('a')).toBeGreaterThanOrEqual(1_000_000_000)
    expect(reminderId('a')).toBeLessThan(2 ** 31)
  })
})
