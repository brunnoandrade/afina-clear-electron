// Só o cache dos navegadores. Senhas, cookies, histórico e favoritos ficam onde estão.
const os = require('node:os')
const path = require('node:path')
const fs = require('node:fs/promises')
const { run } = require('./run')
const { createTrash } = require('./trash')
const { sizeOf } = require('./size')

const home = os.homedir()
const trash = createTrash('Navegadores')

const BROWSERS = [
  { id: 'chrome', name: 'Google Chrome', app: 'Google Chrome', dir: 'Library/Caches/Google/Chrome' },
  { id: 'firefox', name: 'Firefox', app: 'Firefox', dir: 'Library/Caches/Firefox' },
  { id: 'brave', name: 'Brave', app: 'Brave Browser', dir: 'Library/Caches/BraveSoftware' },
  { id: 'edge', name: 'Microsoft Edge', app: 'Microsoft Edge', dir: 'Library/Caches/Microsoft Edge' },
  { id: 'arc', name: 'Arc', app: 'Arc', dir: 'Library/Caches/company.thebrowser.Browser' },
  { id: 'safari', name: 'Safari', app: 'Safari', dir: 'Library/Caches/com.apple.Safari' },
]

const running = async (app) => (await run('/bin/ps', ['-Ao', 'comm='])).includes(`/${app}.app/`)
let found = new Map()

async function list() {
  const out = []
  for (const browser of BROWSERS) {
    const target = path.join(home, browser.dir)
    if (!(await fs.access(target).then(() => true, () => false))) continue
    const size = await sizeOf(target)
    if (size > 0) out.push({ id: browser.id, name: browser.name, size, path: target, running: await running(browser.app) })
  }
  found = new Map(out.map((item) => [item.id, { ...item, app: BROWSERS.find((browser) => browser.id === item.id).app }]))
  trash.allow(out.map((item) => item.path))
  return out
}

async function clean(id) {
  const item = found.get(id)
  if (!item) throw new Error('Atualize a lista')
  if (await running(item.app)) throw new Error(`Feche o ${item.name} antes`)
  return trash.many([item.path])
}

module.exports = { list, clean }
