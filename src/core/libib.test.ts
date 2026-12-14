import { describe, expect, it } from 'vitest'
import { parseCsv } from './csv'
import { parseLibibCsv, splitCreators } from './libib'

describe('parseCsv', () => {
  it('gère guillemets, virgules et retours à la ligne dans les champs', () => {
    const rows = parseCsv('a,b,c\r\n"x, y","il dit ""oui""","ligne1\nligne2"\n')
    expect(rows).toEqual([
      ['a', 'b', 'c'],
      ['x, y', 'il dit "oui"', 'ligne1\nligne2'],
    ])
  })
  it('devine le point-virgule', () => {
    expect(parseCsv('a;b\n1;2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ])
  })
})

describe('splitCreators', () => {
  it('sépare plusieurs auteurs et remet « Nom, Prénom » dans l’ordre', () => {
    expect(splitCreators('René Goscinny, Albert Uderzo')).toEqual([
      'René Goscinny',
      'Albert Uderzo',
    ])
    expect(splitCreators('Goscinny, René')).toEqual(['René Goscinny'])
    expect(splitCreators('Boris Vian')).toEqual(['Boris Vian'])
    expect(splitCreators('')).toEqual([])
  })
})

describe('parseLibibCsv', () => {
  const csv = [
    '﻿"item_type","title","creators","first_name","last_name","ean_isbn13","upc_isbn10","description","publisher","publish_date","group","tags","notes","price","length","rating","review","status","began","completed","added","copies"',
    '"book","Astérix aux jeux olympiques","René Goscinny, Albert Uderzo","","","9782012101401","","Les Gaulois aux jeux","Hachette","2004-06-02","BD","","prêté à Paul","","","4","","Completed","","","2023-01-15","1"',
    '"book","","","","","","2207000001","","","","","","","","","","","Not begun","","","",""',
    '"movie","Alien","","","","","","","","","","","","","","","","","","","",""',
  ].join('\n')

  it('convertit les livres et ignore les autres types', () => {
    const books = parseLibibCsv(csv)
    expect(books).toHaveLength(2)
    expect(books[0]).toMatchObject({
      title: 'Astérix aux jeux olympiques',
      authors: ['René Goscinny', 'Albert Uderzo'],
      isbn13: '9782012101401',
      publisher: 'Hachette',
      publishedDate: '2004',
      notes: 'prêté à Paul',
      rating: 4,
      status: 'read',
      // ISBN connu : complété en ligne (couverture, série) sans écraser l'export.
      metaState: 'pending',
    })
    expect(books[0].addedAt).toBe(Date.parse('2023-01-15'))
    // ISBN-10 seul, sans titre : à compléter en ligne.
    expect(books[1]).toMatchObject({
      isbn13: '9782207000007',
      status: 'to-read',
      metaState: 'pending',
    })
  })

  it('refuse un fichier sans colonne titre', () => {
    expect(() => parseLibibCsv('a,b\n1,2')).toThrow(/Libib/)
  })
})

describe('format réel Libib (en-tête complet, décembre 2026)', () => {
  const header =
    'id,item_type,title,creators,first_name,last_name,collection,ean_isbn13,upc_isbn10,description,publisher,publish_date,group,tags,notes,price,length,number_of_discs,number_of_players,age_group,ensemble,aspect_ratio,esrb,rating,review,review_date,status,began,completed,added,copies'
  const row = (fields: Record<string, string>) =>
    header
      .split(',')
      .map((h) => `"${(fields[h] ?? '').replace(/"/g, '""')}"`)
      .join(',')
  const csv = [
    header,
    row({
      id: 'abc123',
      item_type: 'book',
      title: 'Ma série T01 : Le début&nbsp;!',
      creators: 'Auteur Un, Autrice Deux',
      collection: 'Mes livres',
      ean_isbn13: '9782070368228',
      upc_isbn10: '207036822X',
      publisher: 'Éditeur',
      publish_date: '2016-01-01',
      group: 'Ma série',
      length: '48',
      added: '2024-02-19',
      copies: '1',
    }),
  ].join('\n')

  it('lit pages, groupe (comme série) et décode les entités HTML', () => {
    const [b] = parseLibibCsv(csv)
    expect(b).toMatchObject({
      title: 'Ma série T01 : Le début !',
      authors: ['Auteur Un', 'Autrice Deux'],
      pages: 48,
      publishedDate: '2016',
      seriesHints: [{ name: 'Ma série', source: 'libib' }],
      metaState: 'pending',
    })
  })
})
