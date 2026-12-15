import { afterEach, describe, expect, it, vi } from 'vitest'
import { type Env, handle, openSession, sealSession } from './index.ts'

const env: Env = {
  GOOGLE_CLIENT_ID: 'id',
  GOOGLE_CLIENT_SECRET: 'secret',
  ALLOWED_ORIGINS: 'https://robliv.example, http://localhost:5173',
}

function post(path: string, body: unknown, origin = 'https://robliv.example'): Request {
  return new Request(`https://auth.example${path}`, {
    method: 'POST',
    headers: { Origin: origin, 'X-Requested-With': 'robliv', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

function googleReplies(...bodies: unknown[]) {
  const fetchMock = vi.fn()
  for (const b of bodies) fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(b)))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => vi.unstubAllGlobals())

describe('session chiffrée', () => {
  it('se relit avec le même secret, pas avec un autre', async () => {
    const s = await sealSession('rt-123', 'secret')
    expect(s).not.toContain('rt-123')
    expect(await openSession(s, 'secret')).toBe('rt-123')
    expect(await openSession(s, 'autre')).toBeNull()
    expect(await openSession('v1.abc.def', 'secret')).toBeNull()
  })
})

describe('worker', () => {
  it('refuse une origine inconnue et une requête sans en-tête', async () => {
    expect((await handle(post('/refresh', {}, 'https://evil.example'), env)).status).toBe(403)
    const req = new Request('https://auth.example/refresh', {
      method: 'POST',
      headers: { Origin: 'https://robliv.example' },
      body: '{}',
    })
    expect((await handle(req, env)).status).toBe(400)
  })

  it('échange le code puis rafraîchit avec la session', async () => {
    const fetchMock = googleReplies(
      { access_token: 'at1', expires_in: 3599, refresh_token: 'rt' },
      { access_token: 'at2', expires_in: 3599 },
    )
    const r1 = await handle(post('/exchange', { code: 'c' }), env)
    const { session, access_token } = (await r1.json()) as { session: string; access_token: string }
    expect(access_token).toBe('at1')
    expect(r1.headers.get('Access-Control-Allow-Origin')).toBe('https://robliv.example')

    const r2 = await handle(post('/refresh', { session }), env)
    expect(await r2.json()).toEqual({ access_token: 'at2', expires_in: 3599 })
    const params = fetchMock.mock.calls[1][1].body as URLSearchParams
    expect(params.get('refresh_token')).toBe('rt')
    expect(params.get('client_secret')).toBe('secret')
  })

  it('signale un accès retiré (invalid_grant) par 401', async () => {
    googleReplies({ error: 'invalid_grant' })
    const session = await sealSession('rt', 'secret')
    expect((await handle(post('/refresh', { session }), env)).status).toBe(401)
  })

  it('exige un jeton de rafraîchissement', async () => {
    googleReplies({ access_token: 'at' })
    const r = await handle(post('/exchange', { code: 'c' }), env)
    expect(await r.json()).toEqual({ error: 'no_refresh_token' })
  })
})
