// Desinstalador: o app e as sobras identificadas pelo bundle id.
const os = require('node:os')
const path = require('node:path')
const fs = require('node:fs/promises')
const { run } = require('./run')
const { createTrash } = require('./trash')
const { sizeOf, pool } = require('./size')

const home = os.homedir()
const trash = createTrash('Desinstalação')
let apps = new Map()
let current = null

const readPlist = (file, key) => run('/usr/bin/plutil', ['-extract', key, 'raw', file]).then((value) => value.trim(), () => '')

async function list() {
  const entries = (await fs.readdir('/Applications')).filter((name) => name.endsWith('.app'))
  const items = await pool(entries, async (entry) => {
    const target = path.join('/Applications', entry)
    const id = await readPlist(path.join(target, 'Contents/Info.plist'), 'CFBundleIdentifier')
    if (!id || id.startsWith('com.apple.')) return null
    return { path: target, id, name: entry.slice(0, -4), size: await sizeOf(target) }
  })
  const found = items.filter(Boolean).sort((a, b) => b.size - a.size)
  apps = new Map(found.map((item) => [item.path, item]))
  return found
}

// Nomes exatos, nunca "contém": um nome curto casaria com pastas de outros apps.
function candidates({ id, name }) {
  const library = (...parts) => path.join(home, 'Library', ...parts)
  return [
    library('Application Support', id),
    library('Application Support', name),
    library('Caches', id),
    library('Caches', name),
    library('Logs', name),
    library('Preferences', `${id}.plist`),
    library('LaunchAgents', `${id}.plist`),
    library('Saved Application State', `${id}.savedState`),
    library('HTTPStorages', id),
    library('WebKit', id),
    library('Containers', id),
  ]
}

async function inspect(appPath) {
  const item = apps.get(appPath)
  if (!item || !/^[\w.-]+$/.test(item.id) || item.name.includes('/')) throw new Error('Atualize a lista')
  const files = [{ path: item.path, size: item.size, label: 'O aplicativo' }]
  for (const target of new Set(candidates(item))) {
    if (await fs.access(target).then(() => true, () => false)) {
      files.push({ path: target, size: await sizeOf(target), label: target.replace(home, '~') })
    }
  }
  current = item
  trash.allow(files.map((file) => file.path))
  return { name: item.name, files }
}

async function uninstall(paths) {
  if (!current) throw new Error('Escolha um app')
  const running = await run('/bin/ps', ['-Ao', 'comm='])
  if (running.split('\n').some((command) => command.startsWith(`${current.path}/`))) throw new Error(`Feche o ${current.name} antes`)
  return trash.many(paths)
}

module.exports = { list, inspect, uninstall }
