import { mount } from 'svelte'
import './app.css'
import App from './App.svelte'
import { installRipple } from './lib/ripple'
import { applyTheme, getTheme } from './lib/theme'

applyTheme(getTheme())
installRipple()

const target = document.getElementById('app')!
// Retire l'accueil statique de index.html (destiné aux robots sans JavaScript).
target.replaceChildren()
const app = mount(App, { target })

export default app
