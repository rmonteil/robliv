import { liveQuery } from 'dexie'
import { db } from '../db/db'
import {
  NeedsUserAction,
  authConfigured,
  forgetToken,
  getAccessToken,
  preloadWebAuth,
  renewWebTokenSilently,
  signOutGoogle,
  webTokenNeedsRenewal,
} from '../sync/auth'
import { AuthError, googleDrive } from '../sync/drive'
import { resetSyncState, syncOnce } from '../sync/engine'

const CONNECTED_KEY = 'robliv.sync.connected'
const LAST_KEY = 'robliv.sync.last'
/** Attente après une modification, pour regrouper les ajouts en rafale. */
const DEBOUNCE = 4000
/** Relève des changements faits sur un autre appareil, tant que l'app est affichée. */
const PERIOD = 60 * 1000

export type SyncStatus = 'off' | 'idle' | 'syncing' | 'error' | 'needs-auth' | 'offline'

export const sync = $state({
  available: authConfigured,
  connected: localStorage.getItem(CONNECTED_KEY) === '1',
  status: 'off' as SyncStatus,
  lastSync: Number(localStorage.getItem(LAST_KEY)) || 0,
  lastPulled: 0,
  pending: 0,
  error: '',
})

let running: Promise<void> | null = null
let again = false
let timer: ReturnType<typeof setTimeout> | undefined

async function cycle(interactive: boolean): Promise<void> {
  if (!navigator.onLine) {
    sync.status = 'offline'
    return
  }
  sync.status = 'syncing'
  let token = await getAccessToken(interactive)
  const drive = googleDrive(async () => token)
  try {
    const r = await syncOnce(db, drive)
    sync.lastPulled = r.pulled
  } catch (e) {
    if (!(e instanceof AuthError)) throw e
    // Jeton expiré ou révoqué : on en redemande un, une seule fois.
    forgetToken()
    token = await getAccessToken(interactive)
    const r = await syncOnce(db, drive)
    sync.lastPulled = r.pulled
  }
  sync.lastSync = Date.now()
  localStorage.setItem(LAST_KEY, String(sync.lastSync))
  sync.status = 'idle'
  sync.error = ''
}

/** Lance une synchronisation (ou en programme une autre si une est en cours). */
export function syncNow(interactive = false): Promise<void> {
  if (!sync.connected) return Promise.resolve()
  clearTimeout(timer)
  if (running) {
    again = true
    return running
  }
  running = (async () => {
    try {
      do {
        again = false
        await cycle(interactive)
      } while (again)
    } catch (e) {
      if (e instanceof NeedsUserAction) {
        sync.status = 'needs-auth'
      } else {
        sync.status = 'error'
        sync.error = (e as Error).message
        console.error('[robliv] synchronisation', e)
      }
    } finally {
      running = null
    }
  })()
  return running
}

function schedule(delay = DEBOUNCE) {
  clearTimeout(timer)
  timer = setTimeout(() => void syncNow(), delay)
}

export async function connectDrive(): Promise<void> {
  sync.error = ''
  try {
    await getAccessToken(true)
  } catch (e) {
    sync.status = 'error'
    sync.error = (e as Error).message
    return
  }
  localStorage.setItem(CONNECTED_KEY, '1')
  sync.connected = true
  preloadWebAuth()
  await syncNow(true)
}

export async function disconnectDrive(): Promise<void> {
  clearTimeout(timer)
  await running
  await signOutGoogle()
  await resetSyncState(db)
  localStorage.removeItem(CONNECTED_KEY)
  localStorage.removeItem(LAST_KEY)
  Object.assign(sync, { connected: false, status: 'off', lastSync: 0, error: '' })
}

/**
 * Web : Google ne renouvelle le jeton (1 h) que depuis un geste. Au premier appui quand il
 * expire bientôt, on le renouvelle sans rien demander, avant que la session n'apparaisse expirée.
 */
function onGesture(): void {
  if (!sync.connected || !webTokenNeedsRenewal()) return
  void renewWebTokenSilently().then((ok) => {
    if (ok && sync.status === 'needs-auth') void syncNow()
  })
}

let started = false

/** Déclencheurs automatiques : modification locale, retour en ligne, retour sur l'app, minuterie. */
export function startSync(): void {
  if (started || !authConfigured) return
  started = true
  if (sync.connected) {
    sync.status = 'idle'
    preloadWebAuth()
  }
  // Phase de capture : l'appui compte même si le composant arrête sa propagation.
  document.addEventListener('click', onGesture, true)

  liveQuery(() => db.outbox.count()).subscribe({
    next: (n) => {
      sync.pending = n
      if (n > 0 && sync.connected) schedule()
    },
  })
  window.addEventListener('online', () => schedule(500))
  window.addEventListener('offline', () => {
    if (sync.connected) sync.status = 'offline'
  })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - sync.lastSync > 30_000) schedule(500)
  })
  setInterval(() => {
    if (document.visibilityState === 'visible') void syncNow()
  }, PERIOD)
  void syncNow()
}
