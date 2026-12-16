import { describe, expect, it } from 'vitest'
import { changesSince, isNewer, isStaleBundle, parseRemoteVersion } from './appVersion'

describe('mise à jour Android', () => {
  it('lit le fichier de version publié', () => {
    expect(parseRemoteVersion('{"build":12,"url":"https://x/robliv.apk"}')).toEqual({
      build: 12,
      url: 'https://x/robliv.apk',
      changes: [],
    })
    expect(parseRemoteVersion('{"build":"12"}')).toBeNull()
    expect(parseRemoteVersion('{"build":12,"url":"http://x"}')).toBeNull()
    expect(parseRemoteVersion('<html>')).toBeNull()
  })

  it('compare les numéros de build', () => {
    const v = { build: 12, url: 'https://x', changes: [] }
    expect(isNewer(v, 11)).toBe(true)
    expect(isNewer(v, 12)).toBe(false)
    expect(isNewer(v, 13)).toBe(false)
    // Build local (développement) : pas d'alerte.
    expect(isNewer(v, 0)).toBe(false)
    expect(isNewer(null, 5)).toBe(false)
  })

  it("repère le code web resté d'une version précédente", () => {
    expect(isStaleBundle(12, 13)).toBe(true)
    expect(isStaleBundle(13, 13)).toBe(false)
    // Développement (pas de build compilé) ou versionCode illisible : on ne touche à rien.
    expect(isStaleBundle(0, 13)).toBe(false)
    expect(isStaleBundle(12, 0)).toBe(false)
    expect(isStaleBundle(12, NaN)).toBe(false)
  })

  it('lit les nouveautés et ignore les entrées invalides', () => {
    const v = parseRemoteVersion(
      JSON.stringify({
        build: 14,
        url: 'https://x/robliv.apk',
        changes: [
          { build: 14, date: '2026-12-16', items: ['Nouveautés dans la mise à jour', ''] },
          { build: 13, items: [3, 'Scan plus rapide'] },
          { build: 'x', items: [] },
          null,
        ],
      }),
    )
    expect(v?.changes).toEqual([
      { build: 14, date: '2026-12-16', items: ['Nouveautés dans la mise à jour'] },
      { build: 13, date: undefined, items: ['Scan plus rapide'] },
    ])
  })

  it('garde les nouveautés des versions plus récentes que celle installée', () => {
    const v = {
      build: 14,
      url: 'https://x',
      changes: [
        { build: 12, items: ['a'] },
        { build: 14, items: ['c'] },
        { build: 13, items: [] },
        { build: 11, items: ['z'] },
      ],
    }
    expect(changesSince(v, 11).map((c) => c.build)).toEqual([14, 12])
    expect(changesSince(v, 12).map((c) => c.build)).toEqual([14])
    expect(changesSince(v, 14)).toEqual([])
    expect(changesSince(null, 1)).toEqual([])
  })
})
