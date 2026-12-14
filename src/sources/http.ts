/** Accès réseau injectable, pour tester les sources sans réseau. */
export type FetchText = (url: string) => Promise<{ status: number; text: string }>

export const defaultFetchText: FetchText = async (url) => {
  const res = await fetch(url, { headers: { Accept: '*/*' } })
  return { status: res.status, text: await res.text() }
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
