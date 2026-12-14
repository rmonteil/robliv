import { Capacitor, CapacitorHttp } from '@capacitor/core'

/** Accès réseau injectable, pour tester les sources sans réseau. */
export type FetchText = (
  url: string,
  headers?: Record<string, string>,
) => Promise<{ status: number; text: string }>

/** fetch avec délai maximal (10 s) et une nouvelle tentative en cas d'erreur réseau. */
export const defaultFetchText: FetchText = async (url, headers = {}) => {
  // Sur Android, appel natif direct : c'est le seul moyen d'envoyer un Referer précis
  // (fetch, même intercepté par Capacitor, le remplace par l'origine de la WebView).
  if (Capacitor.isNativePlatform() && Object.keys(headers).length) {
    const res = await CapacitorHttp.get({
      url,
      headers: { Accept: '*/*', ...headers },
      responseType: 'text',
      connectTimeout: 10_000,
      readTimeout: 10_000,
    })
    const text = typeof res.data === 'string' ? res.data : JSON.stringify(res.data)
    return { status: res.status, text }
  }
  let lastError: unknown
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { Accept: '*/*', ...headers },
        signal: AbortSignal.timeout(10_000),
      })
      return { status: res.status, text: await res.text() }
    } catch (e) {
      lastError = e
      if (!navigator.onLine) break
    }
  }
  throw lastError
}

export function yearOf(raw: string | undefined): string | undefined {
  return raw?.match(/\b(1[5-9]\d\d|20\d\d)\b/)?.[1]
}

export function clean(s: string | undefined): string | undefined {
  if (!s) return undefined
  // Retire les caractères de non-tri UNIMARC et la ponctuation finale ISBD.
  const t = s
    .replace(/[\u0088\u0089\u0098\u009c]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*[/:;,.=]\s*$/, '')
    .trim()
  return t || undefined
}
