import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import {
  changesSince,
  isNewer,
  isStaleBundle,
  parseRemoteVersion,
  type RemoteVersion,
  type VersionChanges,
} from '../core/appVersion'

/**
 * Numéro de build compilé dans ce JavaScript par la CI Android (0 en développement et sur le
 * web). Ce n'est pas forcément celui de l'APK installé : voir `refreshStaleBundle`.
 */
const BUNDLED_BUILD = Number(import.meta.env.VITE_ANDROID_BUILD ?? 0)
/** Fichier publié avec chaque release (scripts/android-release.sh) ; « latest » suit la dernière. */
const VERSION_URL = 'https://github.com/rmonteil/robliv/releases/latest/download/version.json'
const CHECK_EVERY = 6 * 3600 * 1000

export const appUpdate = $state<{
  available: RemoteVersion | null
  /** Nouveautés depuis la version installée, la plus récente en premier. */
  changes: VersionChanges[]
}>({ available: null, changes: [] })

let lastCheck = 0

/** versionCode de l'APK réellement installé (= numéro de build CI). */
async function installedBuild(): Promise<number> {
  try {
    return Number((await App.getInfo()).build) || 0
  } catch {
    return 0
  }
}

/**
 * Le service worker de la PWA tourne aussi dans la WebView Android et y garde en cache les
 * fichiers web. Après une mise à jour de l'APK, il sert encore l'ancien code au lancement :
 * l'app se croit toujours dans l'ancienne version et la bannière de mise à jour reste
 * affichée. Si le code chargé ne correspond pas à l'APK, on retire le service worker et son
 * précache, puis on recharge depuis les fichiers de l'APK (le service worker se réinstalle
 * ensuite avec les bons fichiers). Une seule tentative par build pour ne jamais boucler.
 */
async function refreshStaleBundle(installed: number): Promise<boolean> {
  if (!isStaleBundle(BUNDLED_BUILD, installed)) return false
  const key = 'robliv.reloadedForBuild'
  if (localStorage.getItem(key) === String(installed)) return false
  localStorage.setItem(key, String(installed))
  try {
    const regs = (await navigator.serviceWorker?.getRegistrations()) ?? []
    await Promise.all(regs.map((r) => r.unregister()))
    if ('caches' in window) {
      const names = await caches.keys()
      await Promise.all(
        names.filter((n) => n.startsWith('workbox-precache')).map((n) => caches.delete(n)),
      )
    }
  } catch (e) {
    console.warn('[robliv] nettoyage du cache web impossible', e)
  }
  location.reload()
  return true
}

let currentBuild = 0

async function check(): Promise<void> {
  if (Date.now() - lastCheck < CHECK_EVERY) return
  lastCheck = Date.now()
  try {
    // Sur Android, fetch passe par CapacitorHttp : pas de souci de CORS ni de redirection.
    const res = await fetch(`${VERSION_URL}?t=${Date.now()}`, { cache: 'no-store' })
    if (!res.ok) return
    const remote = parseRemoteVersion(await res.text())
    if (!remote || !isNewer(remote, currentBuild)) {
      appUpdate.available = null
      appUpdate.changes = []
      return
    }
    appUpdate.changes = changesSince(remote, currentBuild)
    appUpdate.available = remote
    await notifyOnce(remote)
  } catch (e) {
    console.warn('[robliv] vérification de mise à jour impossible', e)
  }
}

function notificationBody(): string {
  const first = appUpdate.changes[0]?.items[0]
  return first
    ? `Nouveau : ${first}. Touchez pour installer la mise à jour.`
    : 'Touchez pour ouvrir Robliv et installer la mise à jour.'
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
        body: notificationBody(),
      },
    ],
  })
  localStorage.setItem(key, String(remote.build))
}

/** Vérifie au démarrage puis à chaque retour dans l'app (au plus toutes les 6 h). */
export async function startUpdateChecks(): Promise<void> {
  if (!Capacitor.isNativePlatform() || !BUNDLED_BUILD) return
  const installed = await installedBuild()
  if (await refreshStaleBundle(installed)) return
  // On compare toujours la version publiée à l'APK installé, pas au code web chargé.
  currentBuild = installed || BUNDLED_BUILD
  void check()
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void check()
  })
}
