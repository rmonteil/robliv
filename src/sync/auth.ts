import { Capacitor } from '@capacitor/core'
import { GoogleSignIn } from '@capawesome/capacitor-google-sign-in'

/** Accès au seul dossier caché de Robliv dans Drive : l'app ne voit aucun autre fichier. */
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata'
/** ID client OAuth Web de Robliv (public). VITE_GOOGLE_CLIENT_ID permet d'en changer. */
const DEFAULT_CLIENT_ID = '902845244312-fk3q2k1m928vt2k44b7vf55asu2jbocf.apps.googleusercontent.com'
const CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) || DEFAULT_CLIENT_ID
const TOKEN_KEY = 'robliv.sync.token'
/**
 * Web : adresse du serveur de jetons (auth-worker/). S'il est configuré, la session Google dure
 * des mois sans fenêtre ; sinon, jeton d'une heure renouvelé au premier appui.
 */
const AUTH_URL = ((import.meta.env.VITE_AUTH_URL as string | undefined) ?? '').replace(/\/$/, '')
/** Jeton de rafraîchissement chiffré par le serveur de jetons, illisible ici. */
const SESSION_KEY = 'robliv.sync.session'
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
interface GisCodeResponse {
  code?: string
  error?: string
  error_description?: string
}
interface GisCodeClient {
  requestCode(): void
}
type GisError = { type: string; message?: string }
interface Gis {
  accounts: {
    oauth2: {
      initCodeClient(c: {
        client_id: string
        scope: string
        ux_mode: 'popup'
        prompt?: string
        login_hint?: string
        callback: (r: GisCodeResponse) => void
        error_callback?: (e: GisError) => void
      }): GisCodeClient
      initTokenClient(c: {
        client_id: string
        scope: string
        callback: (r: GisTokenResponse) => void
        error_callback?: (e: GisError) => void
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

function popupError(e: GisError): Error {
  return new Error(
    e.type === 'popup_closed'
      ? 'Fenêtre Google fermée'
      : e.type === 'popup_failed_to_open'
        ? 'Le navigateur a bloqué la fenêtre Google'
        : (e.message ?? 'Connexion Google impossible'),
  )
}

// ---------- Web avec serveur de jetons ----------

const usesServer = AUTH_URL !== ''

interface ServerToken {
  access_token?: string
  expires_in?: number
  session?: string
  error?: string
}

async function server(path: string, body: object): Promise<{ status: number; data: ServerToken }> {
  const res = await fetch(`${AUTH_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'robliv' },
    body: JSON.stringify(body),
  })
  return { status: res.status, data: (await res.json().catch(() => ({}))) as ServerToken }
}

/** Fenêtre Google une seule fois : code d'autorisation échangé contre une session durable. */
async function serverSignIn(): Promise<string> {
  const google = await loadGis()
  const code = await new Promise<string>((resolve, reject) => {
    google.accounts.oauth2
      .initCodeClient({
        client_id: CLIENT_ID,
        scope: DRIVE_SCOPE,
        ux_mode: 'popup',
        // Google ne redonne un jeton de rafraîchissement qu'après un consentement explicite.
        prompt: 'consent',
        login_hint: localStorage.getItem(HINT_KEY) ?? undefined,
        callback: (r) =>
          r.code
            ? resolve(r.code)
            : reject(new Error(r.error_description ?? r.error ?? 'Connexion Google refusée')),
        error_callback: (e) => reject(popupError(e)),
      })
      .requestCode()
  })
  const { data } = await server('/exchange', { code })
  if (!data.access_token || !data.session) {
    throw new Error(`Connexion Google impossible (${data.error ?? 'serveur de jetons'})`)
  }
  localStorage.setItem(SESSION_KEY, data.session)
  void rememberAccount(data.access_token)
  return saveToken(data.access_token, data.expires_in ?? 3600)
}

let refreshing: Promise<string> | null = null

/** Nouveau jeton d'accès sans aucune fenêtre, grâce à la session. */
function serverRefresh(session: string): Promise<string> {
  refreshing ??= (async () => {
    const { status, data } = await server('/refresh', { session })
    if (data.access_token) return saveToken(data.access_token, data.expires_in ?? 3600)
    if (status === 401) {
      // Accès retiré depuis le compte Google, ou session illisible : il faut se reconnecter.
      localStorage.removeItem(SESSION_KEY)
      throw new NeedsUserAction()
    }
    throw new Error(`Renouvellement Google impossible (${data.error ?? `HTTP ${status}`})`)
  })().finally(() => {
    refreshing = null
  })
  return refreshing
}

async function serverToken(interactive: boolean): Promise<string> {
  const session = localStorage.getItem(SESSION_KEY)
  if (session) {
    try {
      return await serverRefresh(session)
    } catch (e) {
      if (!(e instanceof NeedsUserAction) || !interactive) throw e
    }
  }
  if (!interactive) throw new NeedsUserAction()
  return serverSignIn()
}

// ---------- Web sans serveur : jeton d'une heure, renouvelé depuis un geste ----------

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
        error_callback: (e) => reject(popupError(e)),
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
  if (!authConfigured || usesServer || Capacitor.isNativePlatform()) return false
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
 * Jeton d'accès Drive. Android et web avec serveur de jetons : renouvelé sans fenêtre.
 * Web sans serveur, ou première connexion : il faut une fenêtre Google, donc `interactive`
 * (appel depuis un clic), sinon NeedsUserAction.
 */
export async function getAccessToken(interactive: boolean): Promise<string> {
  if (!authConfigured) throw new Error('Synchronisation non configurée sur cette version')
  const cached = readToken()
  if (cached) return cached.value
  if (Capacitor.isNativePlatform()) return nativeToken()
  if (usesServer) return serverToken(interactive)
  if (!interactive) throw new NeedsUserAction()
  return webToken()
}

export async function signOutGoogle(): Promise<void> {
  const token = readToken()
  forgetToken()
  localStorage.removeItem(HINT_KEY)
  const session = localStorage.getItem(SESSION_KEY)
  localStorage.removeItem(SESSION_KEY)
  try {
    if (Capacitor.isNativePlatform()) {
      if (nativeReady) await GoogleSignIn.signOut()
    } else if (session && usesServer) {
      await server('/revoke', { session })
    } else if (token) {
      const google = await loadGis()
      google.accounts.oauth2.revoke(token.value)
    }
  } catch (e) {
    console.warn('[robliv] déconnexion Google', e)
  }
}
