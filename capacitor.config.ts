import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'fr.robinmonteil.robliv',
  appName: 'Robliv',
  webDir: 'dist',
  // Fond de la WebView avant le premier affichage : géré dans MainActivity (clair ou sombre).
  plugins: {
    // fetch() passe par le réseau natif : pas de contrainte CORS (BnF, Open Library).
    CapacitorHttp: { enabled: true },
    // Bord à bord : Android fournit les marges des barres système à env(safe-area-inset-*).
    SystemBars: { insetsHandling: 'native', initialViewportFitValueHint: 'cover' },
  },
}

export default config
