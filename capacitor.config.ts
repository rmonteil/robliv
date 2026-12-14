import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'fr.robinmonteil.robliv',
  appName: 'Robliv',
  webDir: 'dist',
  android: {
    backgroundColor: '#f7f9fb',
  },
  plugins: {
    // fetch() passe par le réseau natif : pas de contrainte CORS (BnF, Open Library).
    CapacitorHttp: { enabled: true },
  },
}

export default config
