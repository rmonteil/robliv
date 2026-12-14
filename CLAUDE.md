# Robliv : consignes pour les agents

Gestion de bibliothèque personnelle : PWA Svelte 5 + Vite + TypeScript, emballée pour Android avec Capacitor 9.
Interface en français uniquement. Voir `README.md` pour les commandes et l'organisation du code.

## Interface : obligatoire

Toute modification d'interface (composant `.svelte`, `src/app.css`, ressources Android) **doit** suivre
[`docs/DESIGN.md`](docs/DESIGN.md) : Material 3, comportement d'app Android native sur Pixel, web correct ensuite.
Lire ce guide avant de toucher à l'interface. En particulier :

- utiliser les jetons `--md-*` de `src/app.css`, jamais de couleur, taille de police ou rayon en dur ;
- chaque écran commence par `<TopAppBar>` ; retour via `back()` / `onBack()`, jamais de lien « ← Retour » ;
- icônes via `<Icon name>` (Material Symbols), jamais de caractères Unicode ou d'emoji ;
- cibles tactiles de 48 dp, retour d'appui (ripple) sur tout élément cliquable ;
- dialogues `<Dialog>` et snackbars `showSnackbar()`, jamais `alert`/`confirm` ;
- bord à bord : marges `--inset-*` sur tout élément collé en haut ou en bas ;
- vérifier en clair et en sombre, à 412 px et à 1280 px de large, et le parcours du bouton retour.

Si une règle du guide gêne un besoin réel, modifier le guide dans la même PR en expliquant pourquoi,
plutôt que de l'ignorer.

## Code

- `src/core/` : logique sans interface, testée (Vitest). `src/db/` : Dexie. `src/sync/` : synchro Drive.
- Avant de pousser : `npm run lint`, `npm test`, `npm run build`.
- Capacitor exige Node 24 ; après l'ajout d'un plugin Capacitor, lancer `npx cap sync android` et commiter
  `android/capacitor.settings.gradle` et `android/app/capacitor.build.gradle`.
