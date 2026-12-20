const { run } = require('./run')
const store = require('./store')
const history = require('./history')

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
  { id: 'winanim', group: 'Animações', label: 'Desligar animação de abrir janelas', domain: 'NSGlobalDomain', key: 'NSAutomaticWindowAnimationsEnabled', type: 'bool', on: false },
  { id: 'launchanim', group: 'Animações', label: 'Desligar animação ao abrir apps pelo Dock', domain: 'com.apple.dock', key: 'launchanim', type: 'bool', on: false, restart: 'Dock' },
  { id: 'expose', group: 'Animações', label: 'Mission Control mais rápido', domain: 'com.apple.dock', key: 'expose-animation-duration', type: 'float', on: 0.1, restart: 'Dock' },
  { id: 'dockanim', group: 'Animações', label: 'Dock oculto sem animação', domain: 'com.apple.dock', key: 'autohide-time-modifier', type: 'float', on: 0, restart: 'Dock' },
  { id: 'scale', group: 'Animações', label: 'Minimizar com efeito de escala (mais leve)', domain: 'com.apple.dock', key: 'mineffect', type: 'string', on: 'scale', restart: 'Dock' },
]

const read = (tweak) => run('/usr/bin/defaults', ['read', tweak.domain, tweak.key]).then((value) => value.trim(), () => null)

async function isOn(tweak) {
  const value = await read(tweak)
  if (value === null) return false
  if (tweak.type === 'bool') return ['1', 'true', 'yes'].includes(value.toLowerCase()) === tweak.on
  if (tweak.type === 'string') return value === tweak.on
  return Number(value) === tweak.on
}

async function list() {
  const backup = await store.read('tweaks-backup.json', {})
  return Promise.all(TWEAKS.map(async (tweak) => ({ ...tweak, enabled: await isOn(tweak), changed: tweak.id in backup })))
}

// Devolve só o que o Afina mudou, para o valor que cada um tinha antes.
async function restoreAll() {
  const ids = Object.keys(await store.read('tweaks-backup.json', {}))
  for (const id of ids) await set(id, false)
  return ids.length
}

async function set(id, enabled) {
  const tweak = TWEAKS.find((item) => item.id === id)
  if (!tweak) throw new Error('Ajuste desconhecido')
  const backup = await store.read('tweaks-backup.json', {})
  const write = (value) => run('/usr/bin/defaults', ['write', tweak.domain, tweak.key, `-${tweak.type}`, String(value)])
  if (enabled) {
    // Guarda o que havia antes, para devolver igual ao desmarcar.
    if (!(id in backup)) await store.write('tweaks-backup.json', { ...backup, [id]: await read(tweak) })
    await write(tweak.on)
  } else {
    const previous = backup[id]
    if (previous === null || previous === undefined || (await isSame(tweak, previous))) {
      await run('/usr/bin/defaults', ['delete', tweak.domain, tweak.key]).catch(() => {})
    } else {
      await write(previous)
    }
    delete backup[id]
    await store.write('tweaks-backup.json', backup)
  }
  if (tweak.restart) await run('/usr/bin/killall', [tweak.restart]).catch(() => {})
  await history.add({ label: `Ajuste ${enabled ? 'ligado' : 'desligado'}: ${tweak.label}` })
}

// Se o valor guardado já era o do ajuste, desmarcar precisa voltar ao padrão.
function isSame(tweak, value) {
  if (tweak.type === 'bool') return ['1', 'true', 'yes'].includes(value.toLowerCase()) === tweak.on
  return tweak.type === 'string' ? value === tweak.on : Number(value) === tweak.on
}

module.exports = { list, set, restoreAll }
