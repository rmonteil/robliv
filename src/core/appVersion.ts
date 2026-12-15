export interface RemoteVersion {
  build: number
  url: string
}

/** Vrai si la version publiée est plus récente que celle installée. */
export function isNewer(remote: RemoteVersion | null, currentBuild: number): boolean {
  return (
    !!remote && Number.isFinite(remote.build) && currentBuild > 0 && remote.build > currentBuild
  )
}

export function parseRemoteVersion(json: string): RemoteVersion | null {
  try {
    const v = JSON.parse(json) as Partial<RemoteVersion>
    if (typeof v.build !== 'number' || typeof v.url !== 'string') return null
    if (!v.url.startsWith('https://')) return null
    return { build: v.build, url: v.url }
  } catch {
    return null
  }
}

/**
 * Vrai si le code web en cours d'exécution n'est pas celui de l'APK installé : le service
 * worker sert encore les fichiers d'avant la mise à jour. `bundled` : build compilé dans le
 * JavaScript ; `installed` : versionCode de l'APK (App.getInfo). 0 ou illisible : on ne sait pas.
 */
export function isStaleBundle(bundled: number, installed: number): boolean {
  return bundled > 0 && installed > 0 && Number.isFinite(installed) && bundled !== installed
}
