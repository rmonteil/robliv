// @vitest-environment happy-dom
import 'fake-indexeddb/auto'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { RoblivDB } from '../db/db'
import { bnfUrl, parseBnf } from './bnf'
import { parseGoogleBooks } from './googleBooks'
import type { FetchText } from './http'
import { isFrenchIsbn, lookupIsbn, mergeMetadata } from './index'
import { parseOpenLibrary } from './openLibrary'

const here = dirname(fileURLToPath(import.meta.url))
const fixture = (name: string) => readFileSync(join(here, 'fixtures', name), 'utf8')

describe('BnF', () => {
  it('construit la requête SRU', () => {
    expect(bnfUrl('9782012101401')).toContain('bib.isbn%20all%20%229782012101401%22')
  })

  it('lit une notice UNIMARC de BD', () => {
    const m = parseBnf(fixture('bnf-asterix.xml'))!
    expect(m.title).toBe('Astérix aux jeux olympiques')
    expect(m.authors).toEqual(['René Goscinny', 'Albert Uderzo'])
    expect(m.publisher).toBe('Hachette')
    expect(m.publishedDate).toBe('2004')
    expect(m.pages).toBe(48)
    expect(m.language).toBe('fre')
    expect(m.seriesHints).toEqual([
      { name: "Une aventure d'Astérix", number: 12, source: 'bnf-200' },
      { name: 'Astérix', number: 12, source: 'bnf-461' },
      { name: "Une aventure d'Astérix le Gaulois", number: 12, source: 'bnf-225' },
    ])
  })

  it('renvoie null sans notice', () => {
    expect(parseBnf(fixture('bnf-empty.xml'))).toBeNull()
  })
})

describe('Google Books', () => {
  it('lit un volume et passe la couverture en https', () => {
    const m = parseGoogleBooks(fixture('google-asterix.json'))!
    expect(m.title).toBe('Astérix aux jeux olympiques')
    expect(m.publishedDate).toBe('2004')
    expect(m.coverUrl).toMatch(/^https:\/\/books\.google\.com/)
    expect(m.coverUrl).not.toContain('edge=curl')
  })

  it('renvoie null sans résultat', () => {
    expect(parseGoogleBooks('{"totalItems":0}')).toBeNull()
  })
})

describe('Open Library', () => {
  it('lit une notice', () => {
    const m = parseOpenLibrary(fixture('openlibrary-dune.json'), '9780441172719')!
    expect(m).toMatchObject({
      title: 'Dune',
      authors: ['Frank Herbert'],
      publisher: 'Ace',
      publishedDate: '1990',
      pages: 535,
      coverUrl: 'https://covers.openlibrary.org/b/id/1-M.jpg',
    })
  })

  it('renvoie null pour un ISBN absent', () => {
    expect(parseOpenLibrary('{}', '9780441172719')).toBeNull()
  })
})

describe('fusion', () => {
  it('reconnaît les ISBN français', () => {
    expect(isFrenchIsbn('9782012101401')).toBe(true)
    expect(isFrenchIsbn('9791032700006')).toBe(true)
    expect(isFrenchIsbn('9780441172719')).toBe(false)
  })

  it('donne la priorité à la BnF pour un ISBN français, la couverture à Google', () => {
    const r = mergeMetadata('9782012101401', {
      bnf: {
        title: 'Titre BnF',
        publisher: 'Hachette',
        seriesHints: [{ name: 'S', source: 'bnf-461' }],
      },
      google: { title: 'Titre Google', coverUrl: 'https://g/c.jpg', description: 'D' },
      openlibrary: null,
    })
    expect(r.sources).toEqual(['bnf', 'google'])
    expect(r.metadata).toMatchObject({
      title: 'Titre BnF',
      publisher: 'Hachette',
      description: 'D',
      coverUrl: 'https://g/c.jpg',
    })
    expect(r.metadata?.seriesHints).toHaveLength(1)
  })

  it('donne la priorité à Google pour un ISBN étranger', () => {
    const r = mergeMetadata('9780441172719', {
      bnf: { title: 'Dune (BnF)' },
      google: { title: 'Dune' },
    })
    expect(r.metadata?.title).toBe('Dune')
  })

  it('renvoie null si aucune source ne trouve', () => {
    expect(mergeMetadata('9780441172719', { bnf: null, google: null })).toEqual({
      metadata: null,
      sources: [],
    })
  })
})

describe('lookupIsbn', () => {
  const fake =
    (calls: string[], olStatus = 200, headers: Record<string, string>[] = []): FetchText =>
    async (url, h) => {
      calls.push(url)
      if (h) headers.push(h)
      if (url.includes('bnf.fr')) return { status: 200, text: fixture('bnf-asterix.xml') }
      if (url.includes('googleapis')) return { status: 200, text: fixture('google-asterix.json') }
      return { status: olStatus, text: '{}' }
    }

  it('envoie le Referer autorisé à Google Books (app Android)', async () => {
    const db = new RoblivDB(`t-${Math.random()}`)
    const headers: Record<string, string>[] = []
    await lookupIsbn('9782012101401', { fetchText: fake([], 200, headers), db })
    expect(headers).toContainEqual({ Referer: 'https://robliv.robinmonteil.fr/' })
  })

  it('tolère une panne sans mettre en cache, pour réessayer plus tard', async () => {
    const db = new RoblivDB(`t-${Math.random()}`)
    const calls: string[] = []
    const r = await lookupIsbn('9782012101401', { fetchText: fake(calls, 503), db })
    expect(r.sources).toEqual(['bnf', 'google'])
    await lookupIsbn('9782012101401', { fetchText: fake(calls, 503), db })
    expect(calls).toHaveLength(6)
  })

  it('interroge les sources et met en cache', async () => {
    const db = new RoblivDB(`t-${Math.random()}`)
    const calls: string[] = []
    const r = await lookupIsbn('9782012101401', { fetchText: fake(calls), db })
    expect(calls).toHaveLength(3)
    expect(r.sources).toEqual(['bnf', 'google'])
    expect(r.metadata?.title).toBe('Astérix aux jeux olympiques')

    const again = await lookupIsbn('9782012101401', { fetchText: fake(calls), db })
    expect(calls).toHaveLength(3)
    expect(again.metadata?.title).toBe('Astérix aux jeux olympiques')
  })

  it('échoue si aucune source ne répond (hors ligne)', async () => {
    const db = new RoblivDB(`t-${Math.random()}`)
    const offline: FetchText = async () => {
      throw new TypeError('Failed to fetch')
    }
    await expect(lookupIsbn('9782012101401', { fetchText: offline, db })).rejects.toThrow()
  })
})
