// Mapa do disco: quase tudo é só para ver. Só arquivos grandes de Downloads vão para o Lixo.
import * as os from 'node:os'
import * as path from 'node:path'
import * as fs from 'node:fs/promises'
import { shell } from 'electron'
import { runPartial } from './run'
import { createTrash } from './trash'
import { sizeOf, pool } from './size'
import { inside } from '../core/guard'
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

export { scan, reveal }
export const trashMany = trash.many
