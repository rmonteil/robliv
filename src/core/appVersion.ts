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
