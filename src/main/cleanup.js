const os = require('node:os')
const path = require('node:path')
const fs = require('node:fs/promises')
const { shell } = require('electron')
const { run } = require('./run')

const home = os.homedir()

const CATEGORIES = [
  { id: 'caches', label: 'Caches de apps', root: path.join(home, 'Library/Caches') },
  { id: 'logs', label: 'Registros (logs)', root: path.join(home, 'Library/Logs') },
  { id: 'xcode', label: 'Xcode DerivedData', root: path.join(home, 'Library/Developer/Xcode/DerivedData') },
  { id: 'npm', label: 'Cache do npm', root: path.join(home, '.npm/_cacache') },
]

// Só o que apareceu na última análise pode ir para o Lixo.
let scanned = new Set()

async function sizeOf(target) {
  // du sai com erro quando o macOS protege alguma subpasta, mas ainda imprime o total.
  const output = await run('/usr/bin/du', ['-sk', target]).catch((error) => error.stdout ?? '')
  return Number(output.split('\t')[0] || 0) * 1024
}

async function scanCategory(category) {
  const entries = await fs.readdir(category.root, { withFileTypes: true }).catch(() => [])
  const items = []
  for (const entry of entries) {
    if (entry.name === '.DS_Store' || entry.isSymbolicLink()) continue
    const target = path.join(category.root, entry.name)
    const size = await sizeOf(target)
    if (size >= 1024 * 1024) items.push({ path: target, name: entry.name, size })
  }
  items.sort((a, b) => b.size - a.size)
  return { id: category.id, label: category.label, items }
}

async function scan() {
  const results = await Promise.all(CATEGORIES.map(scanCategory))
  scanned = new Set(results.flatMap((category) => category.items.map((item) => item.path)))
  return results.filter((category) => category.items.length > 0)
}

async function trash(paths) {
  const failed = []
  let moved = 0
  for (const target of paths) {
    if (!scanned.has(target)) continue
    try {
      await shell.trashItem(target)
      scanned.delete(target)
      moved += 1
    } catch {
      failed.push(path.basename(target))
    }
  }
  return { moved, failed }
}

module.exports = { scan, trash }
