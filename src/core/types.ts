/** Modèle de données Robliv. Chaque enregistrement porte updatedAt + deleted pour la sync. */

export type ReadStatus = 'to-read' | 'reading' | 'read'

export interface SeriesHint {
  name: string
  number?: number
  source: 'libib' | 'bnf-200' | 'bnf-461' | 'bnf-225' | 'openlibrary' | 'googlebooks'
}

export interface BookMetadata {
  title?: string
  subtitle?: string
  authors?: string[]
  publisher?: string
  publishedDate?: string
  pages?: number
  language?: string
  coverUrl?: string
  description?: string
  seriesHints?: SeriesHint[]
  /** Identifiant ARK de la notice BnF (sert aussi à trouver sa couverture). */
  bnfArk?: string
}

/** Prêt en cours : à qui, depuis quand, et date de retour prévue (dates en ms, à minuit local). */
export interface Loan {
  to: string
  since: number
  due?: number
}

export interface Book extends BookMetadata {
  id: string
  isbn13?: string
  title: string
  authors: string[]
  seriesId?: string
  seriesNumber?: number
  /** auto : détectée ; manual : choisie ou confirmée par l'utilisateur, jamais écrasée. */
  seriesSource?: 'auto' | 'manual'
  /** Détection peu sûre, à confirmer d'un geste. */
  seriesToConfirm?: boolean
  status: ReadStatus
  /** Date à laquelle le livre est passé à « Lu » (bilan mensuel) ; absente pour les anciens. */
  readAt?: number
  rating?: number
  location?: string
  /** Prêt en cours ; absent = livre à la maison. */
  loan?: Loan
  notes?: string
  /** Propriétaire (voir Owner) ; absent = « moi » (ME_ID). */
  ownerId?: string
  /** Métadonnées : 'pending' tant que la recherche en ligne n'a pas abouti. */
  metaState: 'pending' | 'found' | 'not-found' | 'manual'
  metaSources?: string[]
  metaFetchedAt?: number
  addedAt: number
  updatedAt: number
  deleted: boolean
}

export interface NewVolume {
  number: number
  title?: string
  isbn?: string
  year?: string
  foundAt: number
}

export interface Series {
  id: string
  name: string
  normalizedName: string
  kind?: 'bd' | 'manga' | 'roman' | 'autre'
  totalVolumes?: number
  /** Ensemble éditorial BnF (461$0 des tomes) ; '' = cherché sans succès. */
  bnfSetId?: string
  /** Plus grand numéro déjà vu à la BnF (référence : on n'alerte qu'au-delà). */
  volumesSeenMax?: number
  /** Tomes parus non possédés, trouvés à la BnF. */
  newVolumes?: NewVolume[]
  /** Numéros que l'utilisateur a choisi d'ignorer. */
  dismissedVolumes?: number[]
  volumesCheckedAt?: number
  updatedAt: number
  deleted: boolean
}

/** Personne à qui appartient un livre (enfant, proche à qui on l'offre…). */
export interface Owner {
  id: string
  name: string
  updatedAt: number
  deleted: boolean
}

/**
 * Lieu (« Où ») créé depuis les réglages, avant d'y ranger un livre. Les lieux déjà portés par
 * des livres n'ont pas besoin d'enregistrement. id = nom normalisé (voir placeKey), pour que
 * deux appareils qui créent le même lieu retombent sur le même enregistrement.
 */
export interface Place {
  id: string
  name: string
  updatedAt: number
  deleted: boolean
}

/** Propriétaire par défaut : l'utilisateur lui-même. Son nom est modifiable. */
export const ME_ID = 'me'
export const ME_DEFAULT_NAME = 'Moi'

export interface OutboxEntry {
  key: string // `${table}:${id}`
  table: 'books' | 'series' | 'owners' | 'places'
  recordId: string
  at: number
}

export interface MetaCacheEntry {
  isbn13: string
  metadata: BookMetadata | null
  sources: string[]
  fetchedAt: number
}

export const STATUS_LABELS: Record<ReadStatus, string> = {
  'to-read': 'À lire',
  reading: 'En cours',
  read: 'Lu',
}
