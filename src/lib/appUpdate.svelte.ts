import { Capacitor } from '@capacitor/core'
import { isNewer, parseRemoteVersion, type RemoteVersion } from '../core/appVersion'

/** Numéro de build injecté par la CI Android (0 en développement et sur le web). */
const CURRENT_BUILD = Number(import.meta.env.VITE_ANDROID_BUILD ?? 0)
const VERSION_URL =
  'https://github.com/rmonteil/robliv/releases/download/android-latest/version.json'
const CHECK_EVERY = 6 * 3600 * 1000

export const appUpdate = $state<{ available: RemoteVersion | null }>({ available: null })

let lastCheck = 0

async function check(): Promise<void> {
  if (Date.now() - lastCheck < CHECK_EVERY) return
  lastCheck = Date.now()
  try {
    // Sur Android, fetch passe par CapacitorHttp : pas de souci de CORS ni de redirection.
    const res = await fetch(`${VERSION_URL}?t=${Date.now()}`, { cache: 'no-store' })
    if (!res.ok) return
    const remote = parseRemoteVersion(await res.text())
    if (!remote || !isNewer(remote, CURRENT_BUILD)) return
    appUpdate.available = remote
    await notifyOnce(remote)
  } catch (e) {
    console.warn('[robliv] vérification de mise à jour impossible', e)
  }
}

/** Notification système, une seule fois par version publiée. */
async function notifyOnce(remote: RemoteVersion): Promise<void> {
  const key = 'robliv.notifiedBuild'
  if (Number(localStorage.getItem(key)) >= remote.build) return
  const { LocalNotifications } = await import('@capacitor/local-notifications')
  const perm = await LocalNotifications.requestPermissions()
  if (perm.display !== 'granted') return
  await LocalNotifications.schedule({
    notifications: [
      {
        id: remote.build,
        title: 'Robliv : nouvelle version',
        body: 'Touchez pour ouvrir Robliv et installer la mise à jour.',
      },
    ],
  })
  localStorage.setItem(key, String(remote.build))
}

/** Vérifie au démarrage puis à chaque retour dans l'app (au plus toutes les 6 h). */
export function startUpdateChecks(): void {
  if (!Capacitor.isNativePlatform() || !CURRENT_BUILD) return
  void check()
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void check()
  })
}
