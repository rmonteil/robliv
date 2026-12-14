import { Capacitor } from '@capacitor/core'
import { GoogleSignIn } from '@capawesome/capacitor-google-sign-in'

/** Accès au seul dossier caché de Robliv dans Drive : l'app ne voit aucun autre fichier. */
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata'
/** ID client OAuth Web de Robliv (public). VITE_GOOGLE_CLIENT_ID permet d'en changer. */
const DEFAULT_CLIENT_ID = '902845244312-fk3q2k1m928vt2k44b7vf55asu2jbocf.apps.googleusercontent.com'
const CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) || DEFAULT_CLIENT_ID
const TOKEN_KEY = 'robliv.sync.token'
/** Marge avant expiration du jeton (1 h chez Google). */
const MARGIN = 5 * 60 * 1000

export const authConfigured = CLIENT_ID !== ''

/** Le jeton a expiré et il faut un geste de l'utilisateur (web) pour en obtenir un autre. */
export class NeedsUserAction extends Error {
  constructor() {
    super('Reconnexion Google nécessaire')
  }
}

interface Token {
  value: string
  expiresAt: number
}

function readToken(): Token | null {
  try {
    const t = JSON.parse(sessionStorage.getItem(TOKEN_KEY) ?? 'null') as Token | null
    return t && t.expiresAt - MARGIN > Date.now() ? t : null
  } catch {
    return null
  }
}

function saveToken(value: string, expiresInSec: number): string {
  sessionStorage.setItem(
    TOKEN_KEY,
    JSON.stringify({ value, expiresAt: Date.now() + expiresInSec * 1000 }),
  )
  return value
}

export function forgetToken(): void {
  sessionStorage.removeItem(TOKEN_KEY)
}

// ---------- Android : Credential Manager / AuthorizationClient ----------

let nativeReady: Promise<void> | null = null

async function nativeToken(): Promise<string> {
  nativeReady ??= GoogleSignIn.initialize({ clientId: CLIENT_ID })
  await nativeReady
  // Aucune fenêtre si l'accès est déjà accordé : utilisable en arrière-plan.
  const { accessToken } = await GoogleSignIn.authorize({ scopes: [DRIVE_SCOPE] })
  return saveToken(accessToken, 3600)
}

// ---------- Web : Google Identity Services (client de jeton) ----------

interface GisTokenResponse {
  access_token?: string
  expires_in?: number
  error?: string
  error_description?: string
}
interface GisTokenClient {
  requestAccessToken(o?: { prompt?: string }): void
}
interface Gis {
  accounts: {
    oauth2: {
      initTokenClient(c: {
        client_id: string
        scope: string
        callback: (r: GisTokenResponse) => void
        error_callback?: (e: { type: string; message?: string }) => void
      }): GisTokenClient
      revoke(token: string, done?: () => void): void
    }
  }
}

let gis: Promise<Gis> | null = null

function loadGis(): Promise<Gis> {
  gis ??= new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = () => resolve((window as unknown as { google: Gis }).google)
    s.onerror = () => {
      gis = null
      reject(new Error('Impossible de charger la connexion Google (hors ligne ?)'))
    }
    document.head.appendChild(s)
  })
  return gis
}

async function webToken(): Promise<string> {
  const google = await loadGis()
  return new Promise((resolve, reject) => {
    const client = google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: DRIVE_SCOPE,
      callback: (r) => {
        if (r.access_token) resolve(saveToken(r.access_token, r.expires_in ?? 3600))
        else reject(new Error(r.error_description ?? r.error ?? 'Connexion Google refusée'))
      },
      error_callback: (e) =>
        reject(
          new Error(
            e.type === 'popup_closed'
              ? 'Fenêtre Google fermée'
              : e.type === 'popup_failed_to_open'
                ? 'Le navigateur a bloqué la fenêtre Google'
                : (e.message ?? 'Connexion Google impossible'),
          ),
        ),
    })
    // prompt '' : pas d'écran de consentement si l'accès a déjà été accordé.
    client.requestAccessToken({ prompt: '' })
  })
}

/**
 * Jeton d'accès Drive. Sur le web, un nouveau jeton ouvre une fenêtre Google :
 * il faut donc `interactive` (appel depuis un clic), sinon NeedsUserAction.
 */
export async function getAccessToken(interactive: boolean): Promise<string> {
  if (!authConfigured) throw new Error('Synchronisation non configurée sur cette version')
  const cached = readToken()
  if (cached) return cached.value
  if (Capacitor.isNativePlatform()) return nativeToken()
  if (!interactive) throw new NeedsUserAction()
  return webToken()
}

export async function signOutGoogle(): Promise<void> {
  const token = readToken()
  forgetToken()
  try {
    if (Capacitor.isNativePlatform()) {
      if (nativeReady) await GoogleSignIn.signOut()
    } else if (token) {
      const google = await loadGis()
      google.accounts.oauth2.revoke(token.value)
    }
  } catch (e) {
    console.warn('[robliv] déconnexion Google', e)
  }
}
