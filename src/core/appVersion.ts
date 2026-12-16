/** Nouveautés d'une version publiée (titres des PR fusionnées depuis la précédente). */
export interface VersionChanges {
  build: number
  date?: string
  items: string[]
}

export interface RemoteVersion {
  build: number
  url: string
  /** Historique récent, de la plus récente à la plus ancienne. Absent des anciens fichiers. */
  changes: VersionChanges[]
}

/** Vrai si la version publiée est plus récente que celle installée. */
export function isNewer(remote: RemoteVersion | null, currentBuild: number): boolean {
  return (
    !!remote && Number.isFinite(remote.build) && currentBuild > 0 && remote.build > currentBuild
  )
}

function parseChanges(raw: unknown): VersionChanges[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap((c: Partial<VersionChanges>) => {
    if (!c || typeof c.build !== 'number' || !Array.isArray(c.items)) return []
    const items = c.items.filter((i): i is string => typeof i === 'string' && i.trim() !== '')
    return [{ build: c.build, date: typeof c.date === 'string' ? c.date : undefined, items }]
  })
}

export function parseRemoteVersion(json: string): RemoteVersion | null {
  try {
    const v = JSON.parse(json) as Partial<RemoteVersion>
    if (typeof v.build !== 'number' || typeof v.url !== 'string') return null
    if (!v.url.startsWith('https://')) return null
    return { build: v.build, url: v.url, changes: parseChanges(v.changes) }
  } catch {
    return null
  }
}

/**
 * Nouveautés que la mise à jour apporte par rapport au build installé : toutes les versions
 * publiées depuis, la plus récente en premier, sans les versions qui n'ont rien à annoncer.
 */
export function changesSince(remote: RemoteVersion | null, currentBuild: number): VersionChanges[] {
  if (!remote) return []
  return remote.changes
    .filter((c) => c.build > currentBuild && c.build <= remote.build && c.items.length > 0)
    .sort((a, b) => b.build - a.build)
}

/**
 * Vrai si le code web en cours d'exécution n'est pas celui de l'APK installé : le service
 * worker sert encore les fichiers d'avant la mise à jour. `bundled` : build compilé dans le
 * JavaScript ; `installed` : versionCode de l'APK (App.getInfo). 0 ou illisible : on ne sait pas.
 */
export function isStaleBundle(bundled: number, installed: number): boolean {
  return bundled > 0 && installed > 0 && Number.isFinite(installed) && bundled !== installed
}
