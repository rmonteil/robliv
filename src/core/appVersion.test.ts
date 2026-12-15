import { describe, expect, it } from 'vitest'
import { isNewer, isStaleBundle, parseRemoteVersion } from './appVersion'

describe('mise à jour Android', () => {
  it('lit le fichier de version publié', () => {
    expect(parseRemoteVersion('{"build":12,"url":"https://x/robliv.apk"}')).toEqual({
      build: 12,
      url: 'https://x/robliv.apk',
    })
    expect(parseRemoteVersion('{"build":"12"}')).toBeNull()
    expect(parseRemoteVersion('{"build":12,"url":"http://x"}')).toBeNull()
    expect(parseRemoteVersion('<html>')).toBeNull()
  })

  it('compare les numéros de build', () => {
    const v = { build: 12, url: 'https://x' }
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
})
