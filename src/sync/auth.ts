import { Capacitor } from '@capacitor/core'
import { GoogleSignIn } from '@capawesome/capacitor-google-sign-in'

/** Accès au seul dossier caché de Robliv dans Drive : l'app ne voit aucun autre fichier. */
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata'
/** ID client OAuth Web de Robliv (public). VITE_GOOGLE_CLIENT_ID permet d'en changer. */
const DEFAULT_CLIENT_ID = '902845244312-fk3q2k1m928vt2k44b7vf55asu2jbocf.apps.googleusercontent.com'
const CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) || DEFAULT_CLIENT_ID
const TOKEN_KEY = 'robliv.sync.token'
/** Compte Google utilisé, pour que le renouvellement ne demande pas de choisir un compte. */
const HINT_KEY = 'robliv.sync.hint'
/** Marge avant expiration du jeton (1 h chez Google). */
const MARGIN = 5 * 60 * 1000
/** Sur le web, on renouvelle le jeton dès qu'il lui reste moins que ce délai. */
const RENEW_WINDOW = 15 * 60 * 1000
/** Après un renouvellement silencieux refusé, on attend avant de réessayer. */
const RETRY_DELAY = 2 * 60 * 1000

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

/**
 * Jeton conservé dans localStorage, et non sessionStorage : une PWA installée ouvre une
 * nouvelle session à chaque lancement, ce qui perdait le jeton et demandait de se reconnecter.
 */
function storedToken(): Token | null {
  try {
    return JSON.parse(localStorage.getItem(TOKEN_KEY) ?? 'null') as Token | null
  } catch {
    return null
  }
}

function readToken(): Token | null {
  const t = storedToken()
  return t && t.expiresAt - MARGIN > Date.now() ? t : null
}

function saveToken(value: string, expiresInSec: number): string {
  localStorage.setItem(
    TOKEN_KEY,
    JSON.stringify({ value, expiresAt: Date.now() + expiresInSec * 1000 }),
  )
  return value
}

export function forgetToken(): void {
  localStorage.removeItem(TOKEN_KEY)
  // Ancien emplacement (avant la conservation entre deux lancements).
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
  requestAccessToken(o?: { prompt?: string; login_hint?: string }): void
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

/** Adresse du compte Google, lue une fois dans Drive (le scope appdata le permet). */
async function rememberAccount(token: string): Promise<void> {
  if (localStorage.getItem(HINT_KEY)) return
  try {
    const res = await fetch('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)', {
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!res.ok) return
    const { user } = (await res.json()) as { user?: { emailAddress?: string } }
    if (user?.emailAddress) localStorage.setItem(HINT_KEY, user.emailAddress)
  } catch {
    // Sans adresse, Google peut seulement demander de choisir le compte : rien de bloquant.
  }
}

let webPending: Promise<string> | null = null

/**
 * Nouveau jeton via une fenêtre Google, à appeler depuis un geste de l'utilisateur.
 * `silent` : prompt 'none', la fenêtre se ferme seule et échoue plutôt que de demander quoi
 * que ce soit ; sinon prompt '', consentement seulement s'il n'a jamais été accordé.
 */
function webToken(silent = false): Promise<string> {
  webPending ??= (async () => {
    const google = await loadGis()
    return new Promise<string>((resolve, reject) => {
      const client = google.accounts.oauth2.initTokenClient({
        client_id: CLIENT_ID,
        scope: DRIVE_SCOPE,
        callback: (r) => {
          if (r.access_token) {
            void rememberAccount(r.access_token)
            resolve(saveToken(r.access_token, r.expires_in ?? 3600))
          } else reject(new Error(r.error_description ?? r.error ?? 'Connexion Google refusée'))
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
      const hint = localStorage.getItem(HINT_KEY) ?? undefined
      client.requestAccessToken({ prompt: silent ? 'none' : '', login_hint: hint })
    })
  })().finally(() => {
    webPending = null
  })
  return webPending
}

let lastSilentFailure = 0

/** Web : le jeton est absent, expiré ou proche de l'expiration. */
export function webTokenNeedsRenewal(): boolean {
  if (!authConfigured || Capacitor.isNativePlatform()) return false
  const t = storedToken()
  return !t || t.expiresAt - RENEW_WINDOW < Date.now()
}

/**
 * Web : renouvelle le jeton sans rien demander, depuis un geste de l'utilisateur (les
 * navigateurs bloquent sinon la fenêtre Google). Google n'accorde aux apps sans serveur ni
 * jeton de rafraîchissement ni renouvellement invisible : la fenêtre s'ouvre et se referme
 * aussitôt. Renvoie true si un nouveau jeton a été obtenu.
 */
export async function renewWebTokenSilently(): Promise<boolean> {
  if (!webTokenNeedsRenewal() || webPending) return false
  if (Date.now() - lastSilentFailure < RETRY_DELAY) return false
  try {
    await webToken(true)
    return true
  } catch (e) {
    lastSilentFailure = Date.now()
    console.warn('[robliv] renouvellement Google', e)
    return false
  }
}

/** Charge la bibliothèque Google à l'avance, pour ouvrir la fenêtre dans le geste. */
export function preloadWebAuth(): void {
  if (authConfigured && !Capacitor.isNativePlatform()) loadGis().catch(() => {})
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
  localStorage.removeItem(HINT_KEY)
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
