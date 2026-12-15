/**
 * Livres ajoutés pendant la dernière session de scan à la chaîne. La Bibliothèque les montre
 * à part, en tête de liste, jusqu'à ce que l'utilisateur ferme cette section. Gardé sur
 * l'appareil (localStorage) pour survivre à un redémarrage de l'app pendant la prise de photo.
 */
const KEY = 'robliv.scanSession'

function load(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}

export const scanSession = $state({ ids: load() })

function save() {
  if (scanSession.ids.length) localStorage.setItem(KEY, JSON.stringify(scanSession.ids))
  else localStorage.removeItem(KEY)
}

/** Note un livre ajouté par le scanner (le plus récent en premier). */
export function rememberScanned(id: string): void {
  scanSession.ids = [id, ...scanSession.ids.filter((x) => x !== id)]
  save()
}

/** Retire un livre (ajout annulé). */
export function forgetScanned(id: string): void {
  scanSession.ids = scanSession.ids.filter((x) => x !== id)
  save()
}

/** Ferme la section « Ajoutés à l'instant ». */
export function clearScanSession(): void {
  scanSession.ids = []
  save()
}
