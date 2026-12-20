const { run } = require('./run')

// "off" é o padrão do macOS: desligar apaga a chave em vez de gravar um valor.
const TWEAKS = [
  { id: 'hidden', group: 'Finder', label: 'Mostrar arquivos ocultos', domain: 'com.apple.finder', key: 'AppleShowAllFiles', type: 'bool', on: true, restart: 'Finder' },
  { id: 'extensions', group: 'Finder', label: 'Mostrar todas as extensões', domain: 'NSGlobalDomain', key: 'AppleShowAllExtensions', type: 'bool', on: true, restart: 'Finder' },
  { id: 'pathbar', group: 'Finder', label: 'Mostrar barra de caminho', domain: 'com.apple.finder', key: 'ShowPathbar', type: 'bool', on: true, restart: 'Finder' },
  { id: 'statusbar', group: 'Finder', label: 'Mostrar barra de status', domain: 'com.apple.finder', key: 'ShowStatusBar', type: 'bool', on: true, restart: 'Finder' },
  { id: 'netstores', group: 'Finder', label: 'Não criar .DS_Store em pastas de rede', domain: 'com.apple.desktopservices', key: 'DSDontWriteNetworkStores', type: 'bool', on: true },
  { id: 'dockdelay', group: 'Dock', label: 'Dock oculto aparece sem atraso', domain: 'com.apple.dock', key: 'autohide-delay', type: 'float', on: 0, restart: 'Dock' },
  { id: 'dockhidden', group: 'Dock', label: 'Esmaecer ícones de apps ocultos', domain: 'com.apple.dock', key: 'showhidden', type: 'bool', on: true, restart: 'Dock' },
  { id: 'shadow', group: 'Capturas de tela', label: 'Capturar janelas sem sombra', domain: 'com.apple.screencapture', key: 'disable-shadow', type: 'bool', on: true, restart: 'SystemUIServer' },
  { id: 'savepanel', group: 'Janelas', label: 'Diálogo de salvar já expandido', domain: 'NSGlobalDomain', key: 'NSNavPanelExpandedStateForSaveMode', type: 'bool', on: true },
]

async function isOn(tweak) {
  const value = await run('/usr/bin/defaults', ['read', tweak.domain, tweak.key]).catch(() => null)
  if (value === null) return false
  const text = value.trim().toLowerCase()
  if (tweak.type === 'bool') return ['1', 'true', 'yes'].includes(text)
  return Number(text) === tweak.on
}

function list() {
  return Promise.all(TWEAKS.map(async (tweak) => ({ ...tweak, enabled: await isOn(tweak) })))
}

async function set(id, enabled) {
  const tweak = TWEAKS.find((item) => item.id === id)
  if (!tweak) throw new Error('Ajuste desconhecido')
  if (enabled) {
    await run('/usr/bin/defaults', ['write', tweak.domain, tweak.key, `-${tweak.type}`, String(tweak.on)])
  } else {
    await run('/usr/bin/defaults', ['delete', tweak.domain, tweak.key]).catch(() => {})
  }
  if (tweak.restart) await run('/usr/bin/killall', [tweak.restart]).catch(() => {})
}

module.exports = { list, set }
