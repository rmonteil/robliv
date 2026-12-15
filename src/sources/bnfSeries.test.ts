// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { findSetId, parseSetId, parseSetVolumes, recentVolumes, setQueryUrl } from './bnfSeries'

const dir = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'series')
const read = (f: string) => readFileSync(join(dir, f), 'utf8')

describe('BnF : tomes d’une série (notices réelles)', () => {
  it('ensemble éditorial d’un tome : Jour J t51 → 42174953', () => {
    expect(parseSetId(read('bnf-isbn-jourj-t51.xml'))).toBe('42174953')
  })

  it('Jour J 2025-2026 : le tome 52', () => {
    expect(parseSetVolumes(read('bnf-ens2bib-jourj-2025-2026.xml'), '42174953')).toEqual([
      { number: 52, title: 'Jeanne, première reine', isbn: '9782413024101', year: '2025' },
    ])
  })

  it('Axolot : tomes 2 à 6, hors-série et notice sans numéro ignorés', () => {
    const v = parseSetVolumes(read('bnf-ens2bib-axolot.xml'), '44494351')
    expect(v.map((x) => x.number)).toEqual([2, 3, 4, 5, 6])
  })

  it('requêtes : ISBN puis ensemble filtré sur deux ans', async () => {
    const urls: string[] = []
    const fetchXml = async (url: string) => {
      urls.push(decodeURIComponent(url))
      return url.includes('ens2bib')
        ? read('bnf-ens2bib-jourj-2025-2026.xml')
        : read('bnf-isbn-jourj-t51.xml')
    }
    const id = await findSetId(['9782413040972'], fetchXml)
    const v = await recentVolumes(id!, fetchXml, new Date(2026, 11, 15).getTime())
    expect(v[0].number).toBe(52)
    expect(urls[1]).toContain('bib.ens2bib all "42174953" and bib.date any "2025 2026"')
    expect(decodeURIComponent(setQueryUrl('1', [2025, 2026]))).toContain('maximumRecords=100')
  })
})
