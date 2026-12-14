// @vitest-environment happy-dom
// Réponses réelles de la BnF et d'Open Library, récupérées le 2026-12-14.
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { guessSeries } from '../core/series'
import { bnfUrl, lookupBnf, parseBnf } from './bnf'
import { mergeMetadata } from './index'
import { parseOpenLibrary } from './openLibrary'

const root = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'real')
const read = (isbn: string, file: string) => {
  const p = join(root, isbn, file)
  return existsSync(p) ? readFileSync(p, 'utf8') : null
}

function metadata(isbn: string) {
  const xml = read(isbn, 'bnf-isbn10.xml') ?? read(isbn, 'bnf.xml')
  const bnf = xml ? parseBnf(xml) : null
  const ol = parseOpenLibrary(read(isbn, 'openlibrary.json')!, isbn)
  return mergeMetadata(isbn, { bnf, openlibrary: ol }).metadata!
}

const cases: [string, string, string, string | null, number | undefined][] = [
  // isbn, titre attendu, premier auteur, série, tome
  ['9782723488525', 'Romance dawn', 'Eiichirō Oda', 'One piece', 1],
  ['9782205049657', 'Quelque part entre les ombres', 'Juan Díaz Canales', 'Blacksad', 1],
  ['9782803603589', 'La magicienne trahie', 'Grzegorz Rosinski', 'Thorgal', 1],
  [
    '9782370730145',
    'Une jeunesse au Moyen-Orient, 1978-1984',
    'Riad Sattouf',
    "L'Arabe du futur",
    1,
  ],
  ['9782505019930', 'Ceux qui restent', 'Wilfrid Lupano', 'Les vieux fourneaux', 1],
  ['9782070624522', "Harry Potter à l'école des sorciers", 'J. K Rowling', 'Harry Potter', 1],
  ['9782070360536', 'Fondation', 'Isaac Asimov', 'Le cycle de Fondation', 1],
  ['9791032711897', 'Frieren', 'Kanehito Yamada', 'Frieren', 6],
  ['9791032713105', 'Frieren', 'Kanehito Yamada', 'Frieren', 7],
  ['9782017253709', 'Astérix en Lusitanie', 'Fabcaro', "Une aventure d'Astérix", 41],
  ['9782070360024', "L'Étranger", 'Albert Camus', null, undefined],
  ['9780441172719', 'Dune', 'Frank Herbert', null, undefined],
]

describe('notices réelles', () => {
  it.each(cases)('%s : %s', (isbn, title, author, series, number) => {
    const m = metadata(isbn)
    expect(m.title).toBe(title)
    expect(m.authors?.[0]).toBe(author)
    expect(m.subtitle).not.toBe(m.title)
    const g = guessSeries(m)
    if (series === null) expect(g).toBeNull()
    else expect(g).toMatchObject({ name: series, number })
  })

  it('garde dessinateurs et auteurs d’origine, pas les coloristes', () => {
    expect(metadata('9782205049657').authors).toEqual(['Juan Díaz Canales', 'Juanjo Guarnido'])
    expect(metadata('9782017253709').authors).toEqual([
      'Fabcaro',
      'Didier Conrad',
      'René Goscinny',
      'Albert Uderzo',
    ])
  })

  it('réessaie avec l’ISBN-10 quand la BnF ne connaît pas l’ISBN-13', async () => {
    const urls: string[] = []
    const m = await lookupBnf('9782205049657', async (url) => {
      urls.push(url)
      const file = url === bnfUrl('9782205049657') ? 'bnf.xml' : 'bnf-isbn10.xml'
      return { status: 200, text: read('9782205049657', file)! }
    })
    expect(urls[1]).toContain('2205049658')
    expect(m?.title).toBe('Quelque part entre les ombres')
  })

  it('Open Library vide pour les 979-10 récents', () => {
    expect(parseOpenLibrary(read('9791032711897', 'openlibrary.json')!, '9791032711897')).toBeNull()
  })
})
