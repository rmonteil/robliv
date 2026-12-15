# Serveur de jetons Google (version web)

Google ne donne de jeton de rafraîchissement qu'à un serveur qui détient le secret du client
OAuth. Sans lui, la version web n'a qu'un jeton d'une heure, renouvelable seulement par une
fenêtre Google. Ce Cloudflare Worker (offre gratuite) :

- `POST /exchange {code}` : échange le code d'autorisation obtenu en fenêtre par l'app ;
- `POST /refresh {session}` : renvoie un nouveau jeton d'accès, sans fenêtre ;
- `POST /revoke {session}` : retire l'accès à la déconnexion.

La « session » est le jeton de rafraîchissement chiffré (AES-GCM, clé dérivée du secret client) :
le Worker ne stocke rien, et la session est inutilisable sans lui. Il n'accepte que les origines
de `ALLOWED_ORIGINS` (`wrangler.toml`). Android n'en a pas besoin (Credential Manager).

## Mise en place (une fois)

1. **Google Cloud**, client OAuth « Web » de Robliv : copier son **secret client**. Dans l'écran
   de consentement, passer l'état de publication à **En production** : en mode « Test », Google
   fait expirer les jetons de rafraîchissement au bout de 7 jours.
2. **Cloudflare** (compte gratuit) : créer un jeton d'API avec le modèle « Edit Cloudflare
   Workers », et relever l'identifiant du compte.
3. **GitHub**, Settings › Secrets and variables › Actions, onglet Secrets : `CLOUDFLARE_API_TOKEN`,
   `CLOUDFLARE_ACCOUNT_ID`, `GOOGLE_CLIENT_SECRET`.
4. Actions › « Serveur de jetons » › Run workflow. L'adresse du Worker apparaît dans le journal
   (`https://robliv-auth.<sous-domaine>.workers.dev`).
5. Onglet Variables : `AUTH_URL` = cette adresse, puis relancer la CI de `main` pour republier
   le site. Se reconnecter une dernière fois dans Réglages › Google Drive.

Sans `AUTH_URL`, l'app garde l'ancien fonctionnement (jeton d'une heure renouvelé au premier appui).

Pour tester en local : `npx wrangler dev` dans ce dossier, avec `GOOGLE_CLIENT_SECRET` dans
`.dev.vars`, et `VITE_AUTH_URL=http://localhost:8787 npm run dev`.
