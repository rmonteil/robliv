# Robliv

Gestion de bibliothèque personnelle, simple et rapide : web (PWA) et Android, scan de codes-barres en rafale, séries détectées automatiquement, synchronisation via Google Drive.

Plan d'implémentation : voir le document de plan du projet (jalons J0 à J5).

## Développement

```sh
npm install
npm run dev      # serveur local
npm test         # tests unitaires (Vitest)
npm run lint     # Prettier + svelte-check
npm run build    # build de production dans dist/
```

## Android

L'app Android est la même app web, emballée avec Capacitor (dossier `android/`), avec le scan ML Kit.

- Node 24 requis par Capacitor (`.nvmrc`).
- `npm run android` : build web, synchronisation et ouverture dans Android Studio.
- La CI (workflow « Android ») produit un APK à chaque PR (artefact) et, sur `main`, publie une release par version (`v0.<build>`, avec ses nouveautés tirées des titres des PR) : https://github.com/rmonteil/robliv/releases. Lien direct vers le dernier APK : https://github.com/rmonteil/robliv/releases/latest/download/robliv.apk.

Secrets GitHub pour l'APK signé : `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. Sans eux, la CI produit un APK debug.

## Organisation

- `src/core/` : logique métier sans interface (ISBN, modèle, séries, fusion), testée avec Vitest.
- `src/` : interface Svelte 5.
- `auth-worker/` : serveur de jetons Google (Cloudflare Worker) pour garder la session web ; voir son README.

## Déploiement

Chaque push sur `main` lance la CI ; si elle passe, le site est publié sur GitHub Pages à l'adresse https://robliv.robinmonteil.fr.
