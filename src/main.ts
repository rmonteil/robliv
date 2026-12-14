import { mount } from 'svelte'
import './app.css'
import App from './App.svelte'
import { installRipple } from './lib/ripple'
import { applyTheme, getTheme } from './lib/theme'

applyTheme(getTheme())
installRipple()

const app = mount(App, {
  target: document.getElementById('app')!,
})

export default app
