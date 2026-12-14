/** Accès minimal à Google Drive : un seul fichier dans le dossier caché de l'app. */
export interface RemoteFile {
  id: string
  /** Numéro de version Drive, incrémenté à chaque modification. */
  version: string
}

export interface DriveApi {
  find(name: string): Promise<RemoteFile | null>
  download(id: string): Promise<Uint8Array>
  create(name: string, data: Uint8Array): Promise<RemoteFile>
  update(id: string, data: Uint8Array): Promise<RemoteFile>
}

export class AuthError extends Error {}

const API = 'https://www.googleapis.com/drive/v3'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3'
const FIELDS = 'id,version'

/**
 * Sur Android, CapacitorHttp remplace fetch et transmet mal les corps binaires (gzip).
 * L'API Drive accepte le CORS : on garde donc le fetch d'origine de la WebView.
 */
function rawFetch(): typeof fetch {
  const w = globalThis as { CapacitorWebFetch?: typeof fetch }
  return w.CapacitorWebFetch ?? fetch
}

/** Implémentation REST, avec un jeton OAuth (scope drive.appdata). */
export function googleDrive(getToken: () => Promise<string>): DriveApi {
  async function call(url: string, init: RequestInit = {}): Promise<Response> {
    const token = await getToken()
    const res = await rawFetch()(url, {
      ...init,
      headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}` },
    })
    if (res.status === 401 || res.status === 403) {
      throw new AuthError(`Drive a refusé l'accès (HTTP ${res.status})`)
    }
    if (!res.ok) throw new Error(`Drive HTTP ${res.status} : ${await res.text()}`)
    return res
  }

  return {
    async find(name) {
      const q = encodeURIComponent(`name = '${name}' and trashed = false`)
      const res = await call(
        `${API}/files?spaces=appDataFolder&q=${q}&fields=files(${FIELDS})&orderBy=modifiedTime desc`,
      )
      const { files } = (await res.json()) as { files: RemoteFile[] }
      return files[0] ?? null
    },
    async download(id) {
      const res = await call(`${API}/files/${id}?alt=media`)
      return new Uint8Array(await res.arrayBuffer())
    },
    async create(name, data) {
      const boundary = `robliv${Date.now()}`
      const meta = JSON.stringify({ name, parents: ['appDataFolder'] })
      const head = new TextEncoder().encode(
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n` +
          `--${boundary}\r\nContent-Type: application/octet-stream\r\n\r\n`,
      )
      const tail = new TextEncoder().encode(`\r\n--${boundary}--`)
      const body = new Uint8Array(head.length + data.length + tail.length)
      body.set(head)
      body.set(data, head.length)
      body.set(tail, head.length + data.length)
      const res = await call(`${UPLOAD}/files?uploadType=multipart&fields=${FIELDS}`, {
        method: 'POST',
        headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
        body,
      })
      return (await res.json()) as RemoteFile
    },
    async update(id, data) {
      const res = await call(`${UPLOAD}/files/${id}?uploadType=media&fields=${FIELDS}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: data as BodyInit,
      })
      return (await res.json()) as RemoteFile
    },
  }
}
