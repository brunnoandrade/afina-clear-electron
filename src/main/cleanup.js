const os = require('node:os')
const path = require('node:path')
const fs = require('node:fs/promises')
const { createTrash } = require('./trash')
const { sizeOf, pool } = require('./size')

const home = os.homedir()

const CATEGORIES = [
  { id: 'caches', label: 'Caches de apps', level: 'care', effect: 'O app baixa ou gera de novo e pode abrir mais devagar na primeira vez.', root: 'Library/Caches' },
  { id: 'logs', label: 'Registros (logs)', level: 'safe', effect: 'Histórico de diagnóstico dos apps.', root: 'Library/Logs' },
  { id: 'xcode', label: 'Xcode DerivedData', level: 'safe', effect: 'O Xcode recompila no próximo build.', root: 'Library/Developer/Xcode/DerivedData' },
  { id: 'devices', label: 'Suporte a iPhones antigos', level: 'safe', effect: 'O Xcode baixa de novo quando o aparelho for conectado.', root: 'Library/Developer/Xcode/iOS DeviceSupport' },
  { id: 'npm', label: 'Cache do npm', level: 'safe', effect: 'Os pacotes são baixados de novo quando precisar.', root: '.npm/_cacache' },
]

const trash = createTrash('Limpeza')

async function scanCategory({ root, ...category }) {
  const dir = path.join(home, root)
  const entries = (await fs.readdir(dir, { withFileTypes: true }).catch(() => [])).filter(
    (entry) => entry.name !== '.DS_Store' && !entry.isSymbolicLink(),
  )
  const items = await pool(entries, async (entry) => {
    const target = path.join(dir, entry.name)
    return { path: target, name: entry.name, size: await sizeOf(target) }
  })
  return { ...category, items: items.filter((item) => item.size >= 1024 * 1024).sort((a, b) => b.size - a.size) }
}

async function scan() {
  const results = []
  for (const category of CATEGORIES) results.push(await scanCategory(category))
  trash.allow(results.flatMap((category) => category.items.map((item) => item.path)))
  return results.filter((category) => category.items.length > 0)
}

module.exports = { scan, trash: trash.many }
