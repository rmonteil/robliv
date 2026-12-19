# Robliv : guide d'interface (Material 3, Android d'abord)

Robliv doit se comporter comme une app Android native sur un Pixel, tout en restant une bonne app web.
Ce guide est la référence pour toute modification d'interface. Il suit
[Material Design 3](https://m3.material.io/) et les conventions des apps Google (Pixel).
En cas de doute, faire comme une app Google récente (Fichiers, Agenda, Keep, Photos).

Les règles marquées **DOIT** sont obligatoires. Une PR qui touche l'interface les respecte toutes.

## 1. Audit de départ (décembre 2026)

Ce qui faisait « site web » plutôt qu'« app Android », et ce qui a été corrigé :

| Constat                                                                                                                          | Correction                                                                                   |
| -------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Le bouton/geste retour d'Android quittait l'app depuis n'importe quel écran (aucune gestion du retour).                          | `@capacitor/app` + pile de navigation (`router.svelte.ts`) ; predictive back activé.         |
| Navigation en liens texte en haut (« Bibliothèque Séries Ajouter ⚙ »), comme un site.                                            | Barre de navigation M3 en bas (rail à gauche sur grand écran) + bouton flottant « Scanner ». |
| Icônes en caractères Unicode (⚙ ▦ ☰ ✕ ☀ ★ ←), rendus différemment selon les polices.                                            | Material Symbols Rounded en SVG (`src/ui/icons.ts`).                                         |
| Liens « ← Bibliothèque » en guise de retour.                                                                                     | Barre d'application avec flèche de retour.                                                   |
| Texte trop petit (13–14 px partout), boutons de 30 px de haut, pas d'échelle typographique.                                      | Échelle typographique M3, cibles tactiles de 48 px.                                          |
| Aucun retour d'appui : surbrillance grise du navigateur, effets uniquement au survol souris.                                     | Onde (ripple) et couche d'état M3 ; surbrillance du navigateur supprimée.                    |
| Changement d'écran instantané, retour en haut de liste à chaque retour.                                                          | Transitions M3 (axe X / fondu) et position de défilement restaurée.                          |
| Confirmations « cliquer deux fois » dans le bouton, messages en texte dans la page.                                              | Dialogues M3 et snackbars.                                                                   |
| Vibrations via `navigator.vibrate`, sans effet dans l'APK (pas de permission).                                                   | `@capacitor/haptics` (`src/lib/haptics.ts`).                                                 |
| Icônes des barres système illisibles quand le thème de l'app diffère de celui du téléphone ; flash blanc au lancement en sombre. | Style des barres synchronisé avec le thème ; fonds et écran de lancement clair/sombre.       |
| Pas d'icône à thème (Android 13+).                                                                                               | Calque `monochrome` dans l'icône adaptative.                                                 |

### Deuxième audit (décembre 2026), multi-formats

Formats vérifiés : petit téléphone 360 × 640, Pixel 10 (412 × 923), téléphone en paysage, tablette 800 × 1280,
ordinateur 1440 × 900, en clair et en sombre, avec une bibliothèque réaliste (38 livres, séries, propriétaires, prêt).

| Constat                                                                                                   | Correction                                                            |
| --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Fiche livre = formulaire : tous les champs affichés, même vides (Sous-titre, Pages, Notes…).              | Fiche en lecture (infos connues seulement) + mode « Modifier ».       |
| Trois icônes d'action dans la barre de la fiche, dont Supprimer à portée de pouce.                        | Crayon « Modifier » + menu ⋮ (photo, compléter, supprimer).           |
| Résumé long qui repousse tout le reste.                                                                   | Résumé limité à 4 lignes, « Plus » pour déplier.                      |
| Le FAB « Scanner » masquait la fin des lignes sur petit écran.                                            | FAB réduit à l'icône au défilement ; en tête du rail sur grand écran. |
| Titres tronqués à une ligne (« Harry Potter et la Chambre des secr… »), statut en texte sur chaque ligne. | Titres sur 2 lignes, statut discret (pastille / coche).               |
| Couvertures absentes en initiales (« AS », « SE ») : grille illisible pour les BD et mangas.              | Couverture teintée avec titre et auteur.                              |
| Cases à cocher du navigateur dans les Réglages.                                                           | Interrupteurs M3.                                                     |
| Import JSON : erreur JavaScript après l'import.                                                           | Corrigé.                                                              |

Ajouté ensuite : disposition liste + détail côte à côte sur grand écran (≥ 1100 px).

Pistes non traitées, à faire plus tard : couleurs dynamiques Material You (tirées du fond d'écran) en option
dans les réglages ; balayage d'un élément de liste pour changer son statut ; feuille du bas (bottom sheet) pour
modifier la série d'un livre ; police Google Sans Flex.

## 2. Principes

1. **Android d'abord, web ensuite.** On conçoit pour un téléphone tenu à une main (Pixel, 412 dp de large),
   puis on vérifie que le web (souris, grand écran) reste correct. Jamais l'inverse.
2. **Rapide et sobre.** Peu d'éléments par écran, une action principale évidente, aucune décoration gratuite.
3. **Comportements natifs avant tout.** Retour, défilement, clavier, barres système, vibrations : l'utilisateur
   ne doit jamais sentir qu'il est dans une page web.

## 3. Jetons (tokens)

Tout est défini dans `src/app.css`. **DOIT** : aucune couleur, taille de police, rayon ou durée d'animation en dur
dans un composant ; utiliser les variables `--md-*`. Les anciens noms (`--bg`, `--fg`, `--muted`, `--accent`,
`--accent-soft`) restent comme alias mais ne doivent plus être utilisés dans du nouveau code.

### Couleurs

Schéma M3 « tonal spot » généré depuis le bleu calme `#4a6fa5`
(outil : `@material/material-color-utilities`, `SchemeTonalSpot`). Rôles à utiliser :

| Usage                                                 | Rôle                                                       |
| ----------------------------------------------------- | ---------------------------------------------------------- |
| Fond d'écran                                          | `--md-surface`                                             |
| Texte principal / secondaire                          | `--md-on-surface` / `--md-on-surface-variant`              |
| Action principale (bouton plein), lien, élément actif | `--md-primary` / `--md-on-primary`                         |
| FAB                                                   | `--md-primary-container` / `--md-on-primary-container`     |
| Sélection (chip actif, indicateur de navigation)      | `--md-secondary-container` / `--md-on-secondary-container` |
| Barre de navigation, barre d'app au défilement        | `--md-surface-container`                                   |
| Champ de recherche, dialogue                          | `--md-surface-container-high`                              |
| Bordure de champ / séparateur                         | `--md-outline` / `--md-outline-variant`                    |
| Erreur, suppression                                   | `--md-error`                                               |
| Snackbar                                              | `--md-inverse-surface` / `--md-inverse-on-surface`         |

- **DOIT** : chaque nouvelle couleur existe en clair et en sombre (les trois blocs de `app.css`).
- **DOIT** : contraste texte/fond d'au moins 4,5:1 ; ne jamais mettre du texte `--md-primary` sur `--md-primary-container`.
- Le sombre M3 n'est pas du noir : surface `#111318`, et la hiérarchie se fait par les teintes `surface-container-*`,
  pas par des ombres.

### Typographie

Police système (Roboto sur Android). Utiliser uniquement l'échelle M3 via `font: var(--md-…)` :

| Jeton                 | Taille / interligne | Usage                                                 |
| --------------------- | ------------------- | ----------------------------------------------------- |
| `--md-headline-small` | 24/32               | Titre d'une fiche (livre), titre de dialogue          |
| `--md-title-large`    | 22/28               | Titre de la barre d'application                       |
| `--md-title-medium`   | 16/24 (500)         | Titre de section dans un écran, titre d'état vide     |
| `--md-title-small`    | 14/20 (500)         | En-tête de groupe dans les réglages (couleur primary) |
| `--md-body-large`     | 16/24               | Texte courant, titre d'un élément de liste, champs    |
| `--md-body-medium`    | 14/20               | Texte secondaire (auteurs, aides)                     |
| `--md-body-small`     | 12/16               | Libellés de champ, métadonnées                        |
| `--md-label-large`    | 14/20 (500)         | Boutons, chips                                        |
| `--md-label-medium`   | 12/16 (500)         | Libellés de la barre de navigation, compteurs         |

- **DOIT** : pas de texte de moins de 12 px ; le texte principal d'une liste fait 16 px.
- Pas de majuscules forcées, pas d'italique, pas de gras hors de l'échelle.
- Français : espaces insécables avant `: ; ! ?`, apostrophe typographique `’`, guillemets « ».

### Formes

`--md-shape-xs` 4 px (champs, snackbar, menu) · `-sm` 8 px (chips) · `-md` 12 px (cartes, bannières) ·
`-lg` 16 px (FAB) · `-xl` 28 px (dialogues, feuilles du bas) · `-full` (boutons, recherche, indicateurs).

### Espacements

Grille de 4 dp. Marge latérale d'écran : `--gutter` (16 px). Espaces usuels : 4, 8, 12, 16, 24, 32.
**DOIT** : pas de valeurs en `rem` fractionnaires (`0.35rem`, `0.85rem`…) dans le nouveau code.

### Mouvement

Durées `--md-dur-short` (150 ms), `--md-dur-medium` (300 ms), `--md-dur-long` (450 ms) ;
courbes `--md-ease` (standard), `--md-ease-decel` (entrée), `--md-ease-accel` (sortie).
**DOIT** : respecter `prefers-reduced-motion` (déjà neutralisé globalement dans `app.css`).

## 4. Structure des écrans

```
┌ barre d'état (transparente, l'app dessine dessous) ┐
│ Barre d'application (64 dp)                        │  TopAppBar.svelte
│                                                    │
│ Contenu (défile)                                   │
│                                      [ FAB ]       │  écrans principaux seulement
│ Barre de navigation (80 dp)                        │  écrans principaux seulement
└ barre de gestes (transparente) ────────────────────┘
```

- **Onglets principaux** (barre de navigation) : Bibliothèque, Séries, Statistiques, Réglages. Pas plus de 5.
  Un nouvel écran principal s'ajoute à `DESTINATIONS` (`App.svelte`) et à `TOP_LEVEL` (`router.svelte.ts`).
- **Écrans enfants** (fiche livre, fiche série, ajout, scanner) : pas de barre de navigation sur téléphone,
  barre d'application avec flèche de retour (`<TopAppBar back title="…">`).
- **Grand écran (≥ 600 px)** : la barre de navigation devient un rail à gauche ; le contenu est centré, 52 rem max.
- **Très grand écran (≥ 1100 px)** : disposition « liste-détail » M3 (`App.svelte`, `panes`). La liste reste à
  gauche et garde sa position ; la fiche s'ouvre à droite dans un volet `surface-container-low` aux coins de 28 px,
  avec un état vide (« Choisissez un livre… ») quand rien n'est ouvert. Ouvrir une autre fiche depuis la liste
  **remplace** celle de droite (pas d'empilement dans l'historique) ; l'élément ouvert est surligné dans la liste.
  Bibliothèque → livre ; Séries → série ; série → livre (la série passe alors à gauche). Pas de transition d'écran
  dans ce mode. Un nouvel écran de liste/fiche s'y ajoute dans `panes`.
- **FAB** : étendu (icône + libellé) en haut de liste, réduit à l'icône dès qu'on défile vers le bas, de nouveau
  étendu quand on remonte (il ne doit pas masquer durablement le contenu). Sur grand écran, il est en tête du rail.
- **DOIT** : chaque écran commence par un `<TopAppBar>` (titre, ou barre de recherche pour les listes principales).
- **DOIT** : jamais de lien « ← Retour » dans le contenu ; le retour passe par la barre d'app et le geste système.

## 5. Navigation et bouton retour

Routeur : `src/lib/router.svelte.ts`. Intégration Android : `src/lib/native.svelte.ts`.

- `go(path)` ouvre un écran enfant (empile, transition axe X vers la gauche).
- `tab(path)` change d'onglet principal (remplace, fondu) ; le retour depuis Séries, Statistiques ou Réglages ramène à la
  Bibliothèque, et le retour depuis la Bibliothèque quitte l'app (animation predictive back du système).
- `replace(path)` remplace l'écran courant (ex. passer du scanner à la saisie manuelle).
- `back()` / `handleBack()` : retour d'un écran ; `handleBack` ferme d'abord dialogue, menu ou feuille ouverts.
- **DOIT** : tout élément temporaire (dialogue, menu, feuille du bas, recherche plein écran) s'enregistre avec
  `onBack(close)` pour que le retour Android le ferme au lieu de changer d'écran (voir `Dialog.svelte`, `Menu.svelte`).
- **DOIT** : après une action qui détruit l'écran courant (suppression), appeler `back()`, pas `go('/')`.
- La position de défilement est restaurée automatiquement au retour ; ne pas appeler `scrollTo` à la main.
- Pas d'animation vers/depuis `/scanner` (la caméra native est derrière la WebView).

## 6. Composants

Utiliser les composants et classes existants avant d'en créer de nouveaux.

| Besoin                       | À utiliser                                                                                                          |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Icône                        | `<Icon name="…" />` (Material Symbols Rounded, 24 px). Ajouter une icône dans `icons.ts`.                           |
| Barre d'application          | `<TopAppBar title back>` + snippet `actions` (boutons `.icon-button`)                                               |
| Action principale d'un écran | FAB (une seule par écran), ou bouton `.primary`                                                                     |
| Boutons                      | `button` (outlined, défaut) · `.primary` (filled) · `.tonal` · `.text` · `.danger`                                  |
| Bouton icône                 | `button.icon-button` avec `aria-label` (cible 48 px)                                                                |
| Choix exclusif 2–5 options   | `.segmented` (thème, statut de lecture)                                                                             |
| Filtre                       | `button.chip` (+ `.on` et icône `check` quand actif), en ligne défilante                                            |
| Filtre à plusieurs valeurs   | `<Menu chip=… active=…>` : une seule puce déroulante (statut, série, lieux) plutôt qu'une puce par valeur           |
| Liste                        | `ul.list` > `a.list-item.ripple` avec `.headline`, `.supporting`, `.trailing`                                       |
| Réglage oui/non              | `<input type="checkbox" role="switch" class="switch">` en fin de ligne, jamais une case à cocher du navigateur      |
| Champ                        | `<label class="field"><span>Libellé</span><input /></label>`                                                        |
| Recherche                    | `<label class="search-bar">` dans la TopAppBar : pilule 56 px, 12 px de marge des deux côtés, jamais restylée       |
| Choix dans une liste courte  | `<Menu>` (tri) ; `select` natif seulement dans un formulaire                                                        |
| Confirmation                 | `<Dialog>` : titre en question, actions texte « Annuler » / verbe précis                                            |
| Message bref, annulation     | `showSnackbar({ text, action, onAction })`                                                                          |
| Section de réglages          | `h2.section-title` puis `.settings-block` (voir « Réglages » ci-dessous)                                            |
| État vide                    | Icône 48 px, titre `title-medium`, phrase d'aide, une action                                                        |
| Sélection multiple           | `Selection` (`lib/selection.svelte.ts`) + `use:longpress` sur l'élément + `<BatchBar>` à la place de la barre d'app |

Règles :

- **DOIT** : tout élément cliquable fait au moins 48 × 48 dp (zone tactile), même si son visuel est plus petit.
- **DOIT** : tout élément cliquable a un retour d'appui : `button` et `.button` l'ont d'office, ajouter `.ripple`
  sur les autres (liens de liste, cartes).
- **DOIT** : pas de caractères Unicode ou d'emoji comme icônes.
- **DOIT** : pas de `alert()`, `confirm()`, `prompt()`.
- **DOIT** : le libellé d'un bouton est un verbe (« Supprimer », « Fusionner »), pas « OK » ni « Oui ».
- Un seul bouton `.primary` visible par zone ; les actions secondaires sont `.tonal`, outlined ou `.text`.
- Une suppression se confirme par un dialogue ; une action facilement réversible ne demande pas de
  confirmation mais propose « Annuler » dans une snackbar.
- Préférer l'enregistrement automatique (`onchange`) à un bouton « Enregistrer » sur les fiches.
- **Fiches (livre, et tout nouvel objet)** : s'ouvrent en **lecture**. N'afficher que les informations connues,
  en liste `dl` libellé/valeur ; les actions fréquentes (statut, note, série, prêt, lieu) restent modifiables
  d'un geste. Les autres champs passent par le mode **Modifier** (crayon dans la barre d'app, titre « Modifier … »,
  bouton « Terminé », fermé aussi par le retour Android). Jamais de formulaire de champs vides comme écran principal.
- **Barre d'application d'une fiche** : au plus 2 actions visibles (ex. Modifier + menu ⋮). Les actions rares ou
  destructrices (Supprimer) vont dans le menu ⋮.
- **Couverture d'une fiche** : en lecture, un appui l'ouvre en plein écran (`CoverViewer.svelte`, fond `--md-scrim`,
  icônes `--on-scrim`) avec zoom : pincement et double appui sur téléphone ; molette, double clic, boutons + / −
  et touches + − 0 sur ordinateur. La changer (photo) se fait en mode **Modifier** (pastille appareil photo) ou par
  le menu ⋮, jamais d'un simple appui en lecture.
- **Texte long** (résumé) : 4 lignes maximum, puis « Plus ».
- **Listes de livres** : titre sur 2 lignes au plus (jamais tronqué à 1 ligne sur téléphone), vignette de 48 px de
  large, élément de 88 px. En fin de ligne, seulement ce qui aide à agir : pastille « En cours », coche pour « Lu »,
  rien pour « À lire ». Pas de texte de statut répété sur chaque ligne.
  Un livre d'une série s'affiche sur 3 lignes : titre du tome suivi de son numéro sur deux chiffres, « (T02) »
  (titre de l'élément, 2 lignes au plus), puis nom de la série et auteurs en texte d'appui
  (`--md-body-medium`, `--md-on-surface-variant`, 1 ligne chacun) : hauteur de 88 px comme les autres livres.
- **Couverture absente** : afficher le titre (et l'auteur) sur une couverture teintée, pas des initiales, sauf en
  vignette (`sm`) où il n'y a pas la place.

### Réglages

Organisés comme les Paramètres d'Android : l'onglet Réglages est une liste de sous-menus (icône dans un disque
`secondary-container`, titre, résumé de l'état actuel sur une ligne) avec une barre de recherche en haut.
Chaque sous-menu est un écran enfant `/reglages/<id>` (`src/ui/settings/`), avec flèche de retour.

- **DOIT** : un nouveau réglage va dans le sous-menu qui lui correspond (pas directement dans l'onglet) et
  s'ajoute à `ENTRIES` dans `src/ui/settings/catalog.ts` pour être trouvé par la recherche.
- Un nouveau sous-menu s'ajoute à `GROUPS` (icône, titre), à `SettingsPage.svelte` et reçoit un résumé dans
  `SettingsView.svelte`. Rester sous 8 à 10 sous-menus.
- La recherche ne cherche que les libellés et mots-clés de `ENTRIES` ; un résultat ouvre le sous-menu.

### Filtre propriétaire

La puce « Propriétaire » (`OwnerFilter.svelte`, choix multiple) est la première des filtres de la Bibliothèque
et figure aussi sur les Séries ; le filtre est commun aux deux onglets. À l'ouverture de l'app il reprend le
réglage « Affichés par défaut » (Réglages › Propriétaires) ; elle n'est « allumée » que si le filtre en diffère.

## 7. Spécificités Android

- **Bord à bord** : l'app dessine sous les barres système. **DOIT** : tout élément collé en haut ou en bas
  ajoute `var(--inset-top)` / `var(--inset-bottom)` (et `--inset-left/right` en paysage).
  `TopAppBar`, la barre de navigation, le FAB, la snackbar et le scanner le font déjà.
- **Barres système** : icônes claires ou sombres selon le thème de l'app (`setSystemBarsDark`, appelé par
  `applyTheme`). Un écran à fond sombre forcé (scanner) appelle `setSystemBarsDark(true)` et restaure à la sortie.
- **Retour haptique** (`src/lib/haptics.ts`) : `tick()` pour une sélection (statut, note, filtre), `success()`
  pour un livre ajouté, `warning()` pour un doublon. Pas de vibration sur la simple navigation.
- **Clavier** : `inputmode` adapté (`numeric` pour ISBN, année, pages), `enterkeyhint` (`next`, `done`, `search`),
  `autocomplete="off"` sur les codes.
- **Pas de comportements de page web** : pas de sélection de texte sur l'interface (déjà réglé pour boutons,
  listes, navigation), pas de surbrillance au toucher, pas de glisser d'image, pas de survol indispensable.
- **Écran de lancement et icône** : couleur `app_background` (clair/sombre) dans `android/app/src/main/res/values*/colors.xml`,
  à garder égale à `--md-surface`. L'icône adaptative a un calque `monochrome` pour les icônes à thème.
- **Mode sombre** : suit l'appareil par défaut ; réglable dans l'app (Clair / Sombre / Appareil).

## 8. Web

- Même interface ; à partir de 600 px, rail de navigation et contenu centré.
- Le survol souris ajoute une couche d'état de 8 % (déjà global) ; rien ne doit dépendre uniquement du survol.
- Navigation au clavier : `:focus-visible` visible partout (déjà global) ; Échap ferme dialogues et menus.

## 9. Vérification avant PR

1. Captures en 412 × 915 (Pixel), clair **et** sombre, de chaque écran modifié ; plus une capture 1280 px de large.
2. Parcours au retour : depuis chaque écran modifié, le retour ramène où l'on s'attend, ferme d'abord ce qui est ouvert,
   et la Bibliothèque quitte l'app.
3. `npm run lint`, `npm test`, `npm run build` passent.
4. Pas de couleur, taille ou rayon en dur ajouté (`grep -nE '#[0-9a-f]{3,6}|[0-9.]+rem' src/ui`).
