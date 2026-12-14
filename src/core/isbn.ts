/**
 * Outils ISBN : nettoyage, validation des clés de contrôle et conversion
 * en ISBN-13, la forme canonique stockée dans Robliv.
 */

/** Retire espaces, tirets et autres séparateurs ; garde chiffres et X final. */
export function cleanIsbn(raw: string): string {
  return raw.toUpperCase().replace(/[^0-9X]/g, '')
}

export function isValidIsbn10(isbn: string): boolean {
  if (!/^\d{9}[\dX]$/.test(isbn)) return false
  let sum = 0
  for (let i = 0; i < 10; i++) {
    const c = isbn[i]
    const v = c === 'X' ? 10 : Number(c)
    sum += v * (10 - i)
  }
  return sum % 11 === 0
}

function isbn13CheckDigit(first12: string): number {
  let sum = 0
  for (let i = 0; i < 12; i++) sum += Number(first12[i]) * (i % 2 === 0 ? 1 : 3)
  return (10 - (sum % 10)) % 10
}

export function isValidIsbn13(isbn: string): boolean {
  if (!/^97[89]\d{10}$/.test(isbn)) return false
  return isbn13CheckDigit(isbn.slice(0, 12)) === Number(isbn[12])
}

export function isbn10To13(isbn10: string): string {
  const base = '978' + isbn10.slice(0, 9)
  return base + isbn13CheckDigit(base)
}

/**
 * Renvoie l'ISBN-13 canonique, ou null si la saisie n'est pas un ISBN valide.
 * Accepte ISBN-10 et ISBN-13, avec ou sans séparateurs.
 */
export function normalizeIsbn(raw: string): string | null {
  const isbn = cleanIsbn(raw)
  if (isbn.length === 13) return isValidIsbn13(isbn) ? isbn : null
  if (isbn.length === 10) return isValidIsbn10(isbn) ? isbn10To13(isbn) : null
  return null
}

/** ISBN-13 en 978 → ISBN-10 (les vieilles notices BnF ne sont indexées qu'ainsi). */
export function isbn13To10(isbn13: string): string | null {
  if (!/^978\d{10}$/.test(isbn13)) return null
  const core = isbn13.slice(3, 12)
  let sum = 0
  for (let i = 0; i < 9; i++) sum += Number(core[i]) * (10 - i)
  const check = (11 - (sum % 11)) % 11
  return core + (check === 10 ? 'X' : String(check))
}
