import type { SettingEntry } from '../../core/settingsSearch'
import type { IconName } from '../icons'

/**
 * Sous-menus des Réglages (comme les Paramètres d'Android) et réglages qu'on peut y chercher.
 * Ajouter un réglage : l'ajouter dans sa page et dans ENTRIES, pour la recherche.
 */
export type GroupId =
  | 'apparence'
  | 'proprietaires'
  | 'lieux'
  | 'notifications'
  | 'synchronisation'
  | 'sauvegarde'
  | 'a-propos'

export interface Group {
  id: GroupId
  title: string
  icon: IconName
}

export const GROUPS: Group[] = [
  { id: 'apparence', title: 'Apparence', icon: 'palette' },
  { id: 'proprietaires', title: 'Propriétaires', icon: 'group' },
  { id: 'lieux', title: 'Lieux', icon: 'place' },
  { id: 'notifications', title: 'Notifications', icon: 'bell' },
  { id: 'synchronisation', title: 'Synchronisation', icon: 'cloud' },
  { id: 'sauvegarde', title: 'Sauvegarde et import', icon: 'backup' },
  { id: 'a-propos', title: 'À propos', icon: 'info' },
]

export const groupTitle = (id: string) => GROUPS.find((g) => g.id === id)?.title ?? ''

export const ENTRIES: (SettingEntry & { group: GroupId | 'stats' })[] = [
  { group: 'stats', label: 'Statistiques', keywords: ['lus', 'pages', 'auteurs', 'chiffres'] },
  { group: 'apparence', label: 'Thème', keywords: ['clair', 'sombre', 'nuit', 'couleurs', 'mode'] },
  {
    group: 'apparence',
    label: 'Afficher les tomes manquants',
    keywords: ['séries', 'manque', 'trous', 'grisés', 'cacher', 'masquer', 'collection'],
  },
  {
    group: 'proprietaires',
    label: 'Propriétaires affichés par défaut',
    keywords: ['filtre', 'moi', 'masquer', 'enfants', 'livres'],
  },
  { group: 'proprietaires', label: 'Ajouter un propriétaire', keywords: ['personne'] },
  { group: 'proprietaires', label: 'Renommer ou supprimer un propriétaire' },
  { group: 'lieux', label: 'Ajouter un lieu', keywords: ['où', 'emplacement', 'nouveau'] },
  { group: 'lieux', label: 'Renommer un lieu', keywords: ['où', 'emplacement', 'maison'] },
  { group: 'lieux', label: 'Retirer un lieu des livres', keywords: ['où', 'emplacement'] },
  {
    group: 'notifications',
    label: 'Bilan mensuel',
    keywords: ['statistiques', 'mois', 'résumé', 'notification'],
  },
  {
    group: 'notifications',
    label: 'Nouveaux tomes',
    keywords: ['séries', 'parution', 'bnf', 'alerte', 'sortie'],
  },
  { group: 'notifications', label: 'Rappels de prêt', keywords: ['retour', 'prêté'] },
  {
    group: 'synchronisation',
    label: 'Google Drive',
    keywords: ['synchro', 'compte', 'appareils', 'connexion', 'déconnecter'],
  },
  {
    group: 'sauvegarde',
    label: 'Exporter la bibliothèque',
    keywords: ['csv', 'excel', 'tableur', 'json', 'libib', 'export'],
  },
  { group: 'sauvegarde', label: 'Importer une sauvegarde', keywords: ['json', 'restaurer'] },
  { group: 'sauvegarde', label: 'Importer depuis Libib', keywords: ['csv', 'import'] },
  {
    group: 'a-propos',
    label: 'Politique de confidentialité',
    keywords: ['données', 'conditions', 'version'],
  },
  {
    group: 'a-propos',
    label: 'Sources des infos livres',
    keywords: ['bnf', 'google', 'open library'],
  },
]
