import { nativeTheme } from 'electron'
import * as store from './store'

const MODES = ['system', 'light', 'dark'] as const
type Mode = (typeof MODES)[number]

// O CSS já usa light-dark(): basta o Electron dizer qual esquema a janela segue.
async function load(): Promise<Mode> {
  const { theme } = await store.read('settings.json', { theme: 'system' })
  const mode: Mode = MODES.includes(theme) ? theme : 'system'
  nativeTheme.themeSource = mode
  return mode
}

async function get() {
  return { mode: nativeTheme.themeSource as Mode, dark: nativeTheme.shouldUseDarkColors }
}

async function set(mode: Mode) {
  if (!MODES.includes(mode)) throw new Error('Tema inválido.')
  nativeTheme.themeSource = mode
  const settings = await store.read('settings.json', {})
  await store.write('settings.json', { ...settings, theme: mode })
  return get()
}

export { load, get, set }
