/**
 * Serveur de jetons Google de Robliv (Cloudflare Worker), pour la version web seulement.
 *
 * Google ne donne de jeton de rafraîchissement qu'à un serveur qui détient le secret client.
 * Ce Worker échange le code d'autorisation, renvoie au navigateur le jeton de rafraîchissement
 * chiffré (la « session », illisible sans le secret) et, à la demande, de nouveaux jetons
 * d'accès d'une heure. Il ne stocke rien.
 */

export interface Env {
  GOOGLE_CLIENT_ID: string
  /** Secret du client OAuth Web : `wrangler secret put GOOGLE_CLIENT_SECRET`. */
  GOOGLE_CLIENT_SECRET: string
  /** Origines autorisées, séparées par des virgules. */
  ALLOWED_ORIGINS: string
}

const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke'
const VERSION = 'v1'

// ---------- Chiffrement de la session (AES-GCM, clé dérivée du secret client) ----------

function b64url(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromB64url(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

async function sessionKey(secret: string): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    'HKDF',
    false,
    ['deriveKey'],
  )
  return crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: new TextEncoder().encode('robliv-auth'),
      info: new TextEncoder().encode('session-v1'),
    },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

export async function sealSession(refreshToken: string, secret: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    await sessionKey(secret),
    new TextEncoder().encode(refreshToken),
  )
  return `${VERSION}.${b64url(iv)}.${b64url(new Uint8Array(data))}`
}

/** Jeton de rafraîchissement contenu dans la session, ou null si elle est invalide. */
export async function openSession(session: string, secret: string): Promise<string | null> {
  const [version, iv, data] = session.split('.')
  if (version !== VERSION || !iv || !data) return null
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromB64url(iv) },
      await sessionKey(secret),
      fromB64url(data),
    )
    return new TextDecoder().decode(plain)
  } catch {
    return null
  }
}

// ---------- HTTP ----------

function cors(origin: string): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Requested-With',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  }
}

function json(body: unknown, status: number, origin: string): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors(origin) },
  })
}

interface GoogleToken {
  access_token?: string
  expires_in?: number
  refresh_token?: string
  scope?: string
  error?: string
  error_description?: string
}

async function google(env: Env, params: Record<string, string>): Promise<GoogleToken> {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      ...params,
    }),
  })
  return (await res.json()) as GoogleToken
}

export async function handle(req: Request, env: Env): Promise<Response> {
  const origin = req.headers.get('Origin') ?? ''
  const allowed = env.ALLOWED_ORIGINS.split(',').map((o) => o.trim())
  if (!allowed.includes(origin)) return new Response('Origine refusée', { status: 403 })
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) })
  // En-tête impossible à poser par un simple formulaire : protège contre les requêtes forgées.
  if (req.method !== 'POST' || req.headers.get('X-Requested-With') !== 'robliv') {
    return json({ error: 'bad_request' }, 400, origin)
  }

  let body: { code?: string; session?: string }
  try {
    body = (await req.json()) as typeof body
  } catch {
    return json({ error: 'bad_request' }, 400, origin)
  }
  const path = new URL(req.url).pathname

  if (path === '/exchange' && body.code) {
    const t = await google(env, {
      code: body.code,
      grant_type: 'authorization_code',
      // Valeur attendue par Google pour un code obtenu en fenêtre (popup) par la bibliothèque GIS.
      redirect_uri: 'postmessage',
    })
    if (!t.access_token) return json({ error: t.error ?? 'exchange_failed' }, 400, origin)
    if (!t.refresh_token) return json({ error: 'no_refresh_token' }, 400, origin)
    return json(
      {
        access_token: t.access_token,
        expires_in: t.expires_in ?? 3600,
        session: await sealSession(t.refresh_token, env.GOOGLE_CLIENT_SECRET),
      },
      200,
      origin,
    )
  }

  if ((path === '/refresh' || path === '/revoke') && body.session) {
    const refreshToken = await openSession(body.session, env.GOOGLE_CLIENT_SECRET)
    if (!refreshToken) return json({ error: 'invalid_session' }, 401, origin)
    if (path === '/revoke') {
      await fetch(`${REVOKE_URL}?token=${encodeURIComponent(refreshToken)}`, { method: 'POST' })
      return json({ ok: true }, 200, origin)
    }
    const t = await google(env, { refresh_token: refreshToken, grant_type: 'refresh_token' })
    if (t.access_token) {
      return json({ access_token: t.access_token, expires_in: t.expires_in ?? 3600 }, 200, origin)
    }
    // invalid_grant : accès retiré par l'utilisateur, ou jeton expiré côté Google.
    const status = t.error === 'invalid_grant' ? 401 : 502
    return json({ error: t.error ?? 'refresh_failed' }, status, origin)
  }

  return json({ error: 'not_found' }, 404, origin)
}

export default { fetch: handle }
