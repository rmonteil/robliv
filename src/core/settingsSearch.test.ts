import { describe, expect, it } from 'vitest'
import { searchSettings } from './settingsSearch'

const entries = [
  { group: 'apparence', label: 'Thème', keywords: ['sombre', 'clair'] },
  { group: 'notifications', label: 'Bilan mensuel', keywords: ['statistiques'] },
  { group: 'notifications', label: 'Nouveaux tomes' },
  { group: 'proprietaires', label: 'Affichés par défaut', keywords: ['filtre'] },
]
const titles: Record<string, string> = {
  apparence: 'Apparence',
  notifications: 'Notifications',
  proprietaires: 'Propriétaires',
}

describe('searchSettings', () => {
  it('ignore accents et casse', () => {
    expect(searchSettings(entries, 'THEME').map((e) => e.label)).toEqual(['Thème'])
    expect(searchSettings(entries, 'affiches').map((e) => e.label)).toEqual(['Affichés par défaut'])
  })
  it('cherche dans les mots-clés et le titre du groupe', () => {
    expect(searchSettings(entries, 'sombre').map((e) => e.label)).toEqual(['Thème'])
    expect(searchSettings(entries, 'proprietaires', (g) => titles[g]).map((e) => e.label)).toEqual([
      'Affichés par défaut',
    ])
  })
  it('exige tous les mots et classe les libellés qui commencent par la requête', () => {
    expect(searchSettings(entries, 'notif tomes', (g) => titles[g]).map((e) => e.label)).toEqual([
      'Nouveaux tomes',
    ])
    expect(searchSettings(entries, 'n', (g) => titles[g])[0].label).toBe('Nouveaux tomes')
  })
  it('requête vide : aucun résultat', () => {
    expect(searchSettings(entries, '  ')).toEqual([])
  })
  it('le catalogue des Réglages trouve le réglage des tomes manquants', async () => {
    const { ENTRIES, groupTitle } = await import('../ui/settings/catalog')
    for (const q of ['manquants', 'tomes manquants', 'série grisés', 'cacher tomes']) {
      expect(searchSettings(ENTRIES, q, groupTitle).map((e) => e.label)).toContain(
        'Afficher les tomes manquants',
      )
    }
  })
})
