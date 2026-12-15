import type { Book, Loan } from './types'

const DAY = 86_400_000

/** Minuit local du jour de `t`. */
export function startOfDay(t: number): number {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

/** En retard : la date de retour est passée (le jour même n'est pas encore un retard). */
export function isOverdue(loan: Loan | undefined, now = Date.now()): boolean {
  return !!loan?.due && startOfDay(now) > startOfDay(loan.due)
}

/** Livres prêtés, les retards d'abord, puis par date de retour, puis du plus ancien prêt. */
export function loanedBooks(books: Book[], now = Date.now()): Book[] {
  return books
    .filter((b) => b.loan)
    .sort((a, b) => {
      const la = a.loan!
      const lb = b.loan!
      const oa = isOverdue(la, now) ? 0 : 1
      const ob = isOverdue(lb, now) ? 0 : 1
      if (oa !== ob) return oa - ob
      const da = la.due ?? Infinity
      const db = lb.due ?? Infinity
      if (da !== db) return da - db
      return la.since - lb.since
    })
}

/** Emprunteurs déjà connus (pour l'autocomplétion), les plus fréquents d'abord. */
export function borrowersOf(books: Book[]): string[] {
  const counts = new Map<string, { name: string; n: number }>()
  for (const b of books) {
    const name = b.loan?.to.trim()
    if (!name) continue
    const key = name.toLocaleLowerCase('fr')
    const c = counts.get(key)
    if (c) c.n++
    else counts.set(key, { name, n: 1 })
  }
  return [...counts.values()]
    .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, 'fr'))
    .map((c) => c.name)
}

const fmt = (t: number) =>
  new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })

/** « depuis le 6 déc. 2026 · à rendre le 6 janv. 2027 » ; « en retard » si dépassé. */
export function loanDetail(loan: Loan, now = Date.now()): string {
  const parts = [`depuis le ${fmt(loan.since)}`]
  if (loan.due) {
    const late = Math.round((startOfDay(now) - startOfDay(loan.due)) / DAY)
    parts.push(
      late > 0 ? `en retard de ${late} jour${late > 1 ? 's' : ''}` : `à rendre le ${fmt(loan.due)}`,
    )
  }
  return parts.join(' · ')
}

/** Valeur d'un <input type="date"> (AAAA-MM-JJ, heure locale) ↔ ms. */
export function toDateInput(t: number | undefined): string {
  if (!t) return ''
  const d = new Date(t)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
export function fromDateInput(v: string): number | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v)
  return m ? new Date(+m[1], +m[2] - 1, +m[3]).getTime() : undefined
}

export interface LoanReminder {
  id: number
  bookId: string
  at: number
  title: string
  body: string
}

/** Identifiant de notification stable par livre, hors de la plage des notifications de mise à jour. */
export function reminderId(bookId: string): number {
  let h = 0
  for (const c of bookId) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0
  return 1_000_000_000 + (Math.abs(h) % 1_000_000_000)
}

/** Rappels à programmer : le jour du retour prévu, à 10 h, pour les prêts pas encore échus. */
export function planLoanReminders(books: Book[], now = Date.now()): LoanReminder[] {
  const out: LoanReminder[] = []
  for (const b of books) {
    if (!b.loan?.due) continue
    const at = startOfDay(b.loan.due) + 10 * 3_600_000
    if (at <= now) continue
    out.push({
      id: reminderId(b.id),
      bookId: b.id,
      at,
      title: `À rendre aujourd’hui : ${b.title || 'un livre'}`,
      body: `Prêté à ${b.loan.to} le ${fmt(b.loan.since)}.`,
    })
  }
  return out
}
