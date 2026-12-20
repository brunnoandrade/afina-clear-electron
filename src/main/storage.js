// Mapa do disco: quase tudo é só para ver. Só arquivos grandes de Downloads vão para o Lixo.
const os = require('node:os')
const path = require('node:path')
const fs = require('node:fs/promises')
const { shell } = require('electron')
const { runPartial } = require('./run')
const { createTrash } = require('./trash')
const { sizeOf, pool } = require('./size')
const { inside } = require('../core/guard')

const home = os.homedir()
const trash = createTrash('Disco')
let shown = new Set()

async function children(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => [])
  return entries.filter((entry) => entry.isDirectory()).map((entry) => path.join(dir, entry.name))
}

async function scan() {
  const targets = (await children(home)).filter((dir) => path.basename(dir) !== 'Library')
  targets.push(...(await children(path.join(home, 'Library'))))
  const folders = (await pool(targets, async (target) => ({ path: target, name: target.replace(home, '~'), size: await sizeOf(target) })))
    .filter((item) => item.size > 500 * 1024 * 1024)
    .sort((a, b) => b.size - a.size)
    .slice(0, 15)

  const output = await runPartial('/usr/bin/mdfind', ['-onlyin', home, 'kMDItemFSSize > 300000000'])
  const files = []
  for (const target of output.split('\n').filter(Boolean)) {
    const stats = await fs.lstat(target).catch(() => null)
    if (!stats?.isFile()) continue
    files.push({
      path: target,
      name: target.replace(home, '~'),
      size: stats.size,
      opened: stats.atimeMs,
      removable: inside(target, path.join(home, 'Downloads')),
    })
  }
  files.sort((a, b) => b.size - a.size)
  const top = files.slice(0, 30)

  shown = new Set([...folders, ...top].map((item) => item.path))
  trash.allow(top.filter((item) => item.removable).map((item) => item.path))
  return { folders, files: top }
}

function reveal(target) {
  if (!shown.has(target)) throw new Error('Analise o disco de novo')
  shell.showItemInFolder(target)
}

module.exports = { scan, reveal, trash: trash.many }
