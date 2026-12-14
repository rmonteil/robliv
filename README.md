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

## Organisation

- `src/core/` : logique métier sans interface (ISBN, modèle, séries, fusion), testée avec Vitest.
- `src/` : interface Svelte 5.

## Déploiement

Chaque push sur `main` lance la CI ; si elle passe, le site est publié sur GitHub Pages à l'adresse https://robliv.robinmonteil.fr.
