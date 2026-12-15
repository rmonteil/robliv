import { describe, expect, it } from 'vitest'
import { guessPreset, planTitles, renderTitle, volumeTitle } from './seriesTitles'

const PICSOU = 'La Grande épopée de Picsou'
const picsou = [
  {
    id: 'a',
    seriesNumber: 1,
    title: 'La Grande épopée de Picsou - Tome 01: La Jeunesse de Picsou - 1/2',
  },
  {
    id: 'b',
    seriesNumber: 2,
    title: 'La Grande épopée de Picsou - Tome 02: La Jeunesse de Picsou - 2/2',
  },
  {
    id: 'c',
    seriesNumber: 3,
    title: 'La Grande épopée de Picsou - Tome 03: Le Fils du soleil et autres histoires',
  },
  { id: 'd', seriesNumber: 4, title: 'La Trésor sous cloche et autres histoires' },
]

describe('volumeTitle', () => {
  it('retire la série et le numéro', () => {
    expect(volumeTitle(picsou[1], PICSOU)).toBe('La Jeunesse de Picsou - 2/2')
    expect(volumeTitle(picsou[3], PICSOU)).toBe('La Trésor sous cloche et autres histoires')
  })

  it('reconnaît les formes courantes', () => {
    const t = (title: string, n?: number, series = 'Thorgal') =>
      volumeTitle({ title, seriesNumber: n }, series)
    expect(t('Thorgal, Tome 3 : Les Trois Vieillards du pays d’Aran', 3)).toBe(
      'Les Trois Vieillards du pays d’Aran',
    )
    expect(t('Thorgal T03 - Les Trois Vieillards', 3)).toBe('Les Trois Vieillards')
    expect(t('Thorgal - 3 - Les Trois Vieillards', 3)).toBe('Les Trois Vieillards')
    expect(t('Thorgal 3. Les Trois Vieillards', 3)).toBe('Les Trois Vieillards')
    expect(t('Les Trois Vieillards (Thorgal, tome 3)', 3)).toBe('Les Trois Vieillards')
    expect(t('Les Trois Vieillards - Tome 3', 3)).toBe('Les Trois Vieillards')
    expect(t('Thorgal - Tome IV : La Galère noire', 4)).toBe('La Galère noire')
    expect(t('Le Tome 1 de ma vie', 1, 'Mémoires')).toBe('Le Tome 1 de ma vie')
  })

  it('ne coupe pas un titre qui commence comme la série', () => {
    expect(volumeTitle({ title: 'Astérix le Gaulois', seriesNumber: 1 }, 'Astérix')).toBe(
      'Astérix le Gaulois',
    )
    expect(volumeTitle({ title: 'Dune', seriesNumber: 1 }, 'Dune messie')).toBe('Dune')
  })

  it('prend le sous-titre si le titre n’est que la série', () => {
    expect(
      volumeTitle({ title: 'Astérix', subtitle: 'Le Tour de Gaule', seriesNumber: 5 }, 'Astérix'),
    ).toBe('Le Tour de Gaule')
    expect(volumeTitle({ title: 'Astérix 5', seriesNumber: 5 }, 'Astérix')).toBe('')
  })

  it('garde le point final', () => {
    expect(volumeTitle({ title: 'Et autres histoires...' }, 'Picsou')).toBe(
      'Et autres histoires...',
    )
  })
})

describe('renderTitle', () => {
  it('remplace les repères', () => {
    expect(
      renderTitle('{série} - Tome {nn} : {titre}', {
        series: 'Picsou',
        number: 4,
        title: 'Trésor',
      }),
    ).toBe('Picsou - Tome 04 : Trésor')
    expect(renderTitle('{serie} {n} - {titre}', { series: 'X', number: 12, title: 'Y' })).toBe(
      'X 12 - Y',
    )
    expect(renderTitle('{série} T{nn}', { series: 'X', number: 1.5, title: '' })).toBe('X T01.5')
  })

  it('nettoie les séparateurs quand le titre est vide', () => {
    expect(
      renderTitle('{série} - Tome {nn} : {titre}', { series: 'X', number: 2, title: '' }),
    ).toBe('X - Tome 02')
  })

  it('ne change rien sans numéro ou sans résultat', () => {
    expect(renderTitle('{série} {n}', { series: 'X', title: 'Y' })).toBeNull()
    expect(renderTitle('{titre}', { series: 'X', title: '' })).toBeNull()
  })
})

describe('planTitles / guessPreset', () => {
  it('harmonise la série de la capture', () => {
    const plan = planTitles(picsou, PICSOU, '{série} - Tome {nn} : {titre}')
    expect(plan.map((c) => c.to)).toEqual([
      'La Grande épopée de Picsou - Tome 01 : La Jeunesse de Picsou - 1/2',
      'La Grande épopée de Picsou - Tome 02 : La Jeunesse de Picsou - 2/2',
      'La Grande épopée de Picsou - Tome 03 : Le Fils du soleil et autres histoires',
      'La Grande épopée de Picsou - Tome 04 : La Trésor sous cloche et autres histoires',
    ])
  })

  it('devine le modèle déjà suivi', () => {
    const books = [
      { id: '1', seriesNumber: 1, title: 'Blake 1 - Le Secret' },
      { id: '2', seriesNumber: 2, title: 'Blake 2 - La Marque' },
      { id: '3', seriesNumber: 3, title: 'Le Piège' },
    ]
    expect(guessPreset(books, 'Blake')).toBe('{série} {n} - {titre}')
    expect(guessPreset(picsou, PICSOU)).toBe('{série} - Tome {nn} : {titre}')
    expect(guessPreset([], 'Blake')).toBe('{série} - Tome {nn} : {titre}')
  })
})
