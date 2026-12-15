import { describe, expect, it } from 'vitest'
import {
  formatRanges,
  volumeLabel,
  guessSeries,
  matchSeries,
  missingNumbers,
  normalizeSeriesName,
  parseTitle,
} from './series'

describe('normalizeSeriesName', () => {
  it('ignore accents, casse, ponctuation et article initial', () => {
    expect(normalizeSeriesName('Les Vieux Fourneaux')).toBe('vieux fourneaux')
    expect(normalizeSeriesName("L'Arabe du futur")).toBe('arabe du futur')
    expect(normalizeSeriesName('Astérix')).toBe('asterix')
    expect(normalizeSeriesName('One Piece!')).toBe('one piece')
  })
})

describe('parseTitle', () => {
  const cases: [string, string, number, 'high' | 'low'][] = [
    ['Les Vieux Fourneaux, Tome 3 : Celui qui part', 'Les Vieux Fourneaux', 3, 'high'],
    ['Blacksad - Tome 6 - Alors, tout tombe', 'Blacksad', 6, 'high'],
    ['One Piece T05', 'One Piece', 5, 'high'],
    ['One Piece - Édition originale - Tome 105', 'One Piece', 105, 'high'],
    ['Jour J T08 Paris brule encore', 'Jour J', 8, 'high'],
    ['Universal War One T01 Genese (NED)', 'Universal War One', 1, 'high'],
    ['Astérix - Astérix en Lusitanie - n°41', 'Astérix', 41, 'high'],
    ['Jour J T01 : Les Russes sur la Lune&nbsp;!', 'Jour J', 1, 'high'],
    [
      'La Grande épopée de Picsou - Tome 01: La Jeunesse de Picsou - 1/2',
      'La Grande épopée de Picsou',
      1,
      'high',
    ],
    ['Métro 2035: Métro, T3 (Métro 2033)', 'Métro 2035: Métro', 3, 'high'],
    ['Androïdes 01 - Résurrection', 'Androïdes', 1, 'low'],
    ['Naruto vol. 12', 'Naruto', 12, 'high'],
    ["L'Arabe du futur (Tome 2)", "L'Arabe du futur", 2, 'high'],
    ['Le Trône de fer, tome IV', 'Le Trône de fer', 4, 'high'],
    ['Thorgal - 12 - La Cité du dieu perdu', 'Thorgal', 12, 'low'],
    ['Lanfeust de Troy 3 : Castel Or-Azur', 'Lanfeust de Troy', 3, 'low'],
  ]
  it.each(cases)('%s', (title, name, number, confidence) => {
    expect(parseTitle(title)).toMatchObject({ name, number, confidence })
  })

  it('ne voit pas de série dans un titre ordinaire', () => {
    expect(parseTitle("L'Écume des jours")).toBeNull()
    expect(parseTitle('1984')).toBeNull()
    expect(parseTitle('Paris 2024')).toBeNull()
    expect(parseTitle('Les Misérables')).toBeNull()
    expect(parseTitle("L' Univers dans une coquille de noix")).toBeNull()
    expect(parseTitle('Le complot du croissant')).toBeNull()
    expect(parseTitle("2001, l'odyssée de l'espace")).toBeNull()
    expect(parseTitle('Les Annales du Disque-Monde - Le faucheur')).toBeNull()
  })
})

describe('guessSeries', () => {
  it('préfère la notice BnF 461 au titre', () => {
    const g = guessSeries({
      title: 'Astérix aux jeux olympiques',
      seriesHints: [
        { name: 'Une aventure d’Astérix le Gaulois', number: 12, source: 'bnf-225' },
        { name: "Une aventure d'Astérix", number: 12, source: 'bnf-200' },
        { name: 'Astérix', number: 12, source: 'bnf-461' },
      ],
    })
    expect(g).toMatchObject({ name: 'Astérix', number: 12, confidence: 'high', rule: 'bnf-461' })
  })

  it('écarte les collections d’éditeur', () => {
    expect(
      guessSeries({
        title: "L'Étranger",
        seriesHints: [{ name: 'Folio', number: 2, source: 'bnf-225' }],
      }),
    ).toBeNull()
    expect(
      guessSeries({
        title: 'Fondation',
        seriesHints: [{ name: 'Folio SF', number: 1, source: 'bnf-225' }],
      }),
    ).toBeNull()
  })

  it('ignore une collection à numérotation de catalogue', () => {
    expect(
      guessSeries({
        title: 'Un roman',
        seriesHints: [{ name: 'Rivages poche', number: 845, source: 'bnf-225' }],
      }),
    ).toBeNull()
  })

  it('accepte une collection courte numérotée, à confirmer', () => {
    expect(
      guessSeries({
        title: 'Le Royaume de Kensuké',
        seriesHints: [{ name: 'Les Enquêtes de Mirette', number: 3, source: 'bnf-225' }],
      }),
    ).toMatchObject({ name: 'Les Enquêtes de Mirette', confidence: 'low' })
  })

  it('complète le numéro d’un groupe Libib avec le titre', () => {
    expect(
      guessSeries({
        title: 'Jour J T26: La Ballade des pendus',
        seriesHints: [{ name: 'Jour J', source: 'libib' }],
      }),
    ).toMatchObject({ name: 'Jour J', number: 26, confidence: 'high' })
  })

  it('se rabat sur le titre', () => {
    expect(guessSeries({ title: 'Blacksad - Tome 2 - Arctic Nation' })).toMatchObject({
      name: 'Blacksad',
      number: 2,
    })
  })
})

describe('matchSeries', () => {
  const existing = [
    { id: 'a', normalizedName: 'asterix' },
    { id: 'b', normalizedName: 'vieux fourneaux' },
    { id: 'c', normalizedName: 'one piece' },
  ]
  it('retrouve une série par nom normalisé, inclusion ou ressemblance', () => {
    expect(matchSeries('Astérix', existing)).toMatchObject({ series: { id: 'a' }, exact: true })
    expect(matchSeries('Vieux Fourneaux (Les)', existing)).toMatchObject({
      series: { id: 'b' },
      exact: true,
    })
    expect(matchSeries('Les Vieux Fourneau', existing)).toMatchObject({
      series: { id: 'b' },
      exact: false,
    })
    expect(matchSeries('One Piece - Édition originale', existing)).toMatchObject({
      series: { id: 'c' },
      exact: false,
    })
  })
  it('ne force pas de correspondance', () => {
    expect(matchSeries('Blacksad', existing)).toBeUndefined()
    expect(matchSeries('Obélix et compagnie', existing)).toBeUndefined()
    expect(matchSeries('Les Mondes d’Astérix', existing)).toBeUndefined()
  })
  it('en saisie manuelle, ne rapproche que les noms identiques', () => {
    expect(matchSeries('Les Vieux Fourneau', existing, false)).toBeUndefined()
    expect(matchSeries('les vieux fourneaux', existing, false)?.series.id).toBe('b')
  })
})

describe('tomes manquants', () => {
  it('liste les trous jusqu’au plus grand numéro ou au total connu', () => {
    expect(missingNumbers([1, 2, 3, 5, 7])).toEqual([4, 6])
    expect(missingNumbers([1, 2], 4)).toEqual([3, 4])
    expect(missingNumbers([1, 2.5, 3])).toEqual([2])
    expect(missingNumbers([undefined])).toEqual([])
  })
  it('formate en plages', () => {
    expect(formatRanges([1, 2, 3, 4, 5, 6, 7, 9])).toBe('1–7, 9')
    expect(formatRanges([1, 2, 4])).toBe('1, 2, 4')
    expect(formatRanges([12, 13, 3])).toBe('3, 12, 13')
  })
})

describe('volumeLabel', () => {
  it('ajoute le numéro entre parenthèses', () => {
    expect(volumeLabel({ title: 'Le Secret de la Licorne', seriesNumber: 11 })).toBe(
      'Le Secret de la Licorne (T11)',
    )
  })
  it('numéro sur deux chiffres au moins', () => {
    expect(volumeLabel({ title: 'La Serpe d’or', seriesNumber: 2 })).toBe('La Serpe d’or (T02)')
    expect(volumeLabel({ title: 'X', seriesNumber: 112 })).toBe('X (T112)')
  })
  it('sans numéro, le titre seul', () => {
    expect(volumeLabel({ title: 'Hors-série' })).toBe('Hors-série')
  })
  it('sans titre, « Tome n »', () => {
    expect(volumeLabel({ title: ' ', seriesNumber: 3 })).toBe('Tome 3')
    expect(volumeLabel({ isbn13: '9782203001015' })).toBe('9782203001015')
  })
})
