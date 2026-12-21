import * as os from 'node:os'
import * as path from 'node:path'
import * as fs from 'node:fs/promises'
import * as progress from './progress'
import * as crypto from 'node:crypto'
import { createReadStream } from 'node:fs'
import { shell } from 'electron'
import { createTrash } from './trash'
import { inside } from '../core/guard'
import { removable, wasted } from '../core/duplicates'
const home = os.homedir()
const MIN = 5 * 1024 * 1024
const BUDGET = 60 * 1024 ** 3
const SKIP = new Set(['node_modules', 'Library', '.git', 'dist', 'build', 'venv'])
const BUNDLE = /\.(app|photoslibrary|musiclibrary|tvlibrary|imovielibrary|fcpbundle|xcodeproj|framework)$/i
const trash = createTrash('Duplicados')
let groups = []

async function walk(dir, depth, files) {
  for (const entry of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) {
    if (entry.name.startsWith('.') || SKIP.has(entry.name) || BUNDLE.test(entry.name) || entry.isSymbolicLink()) continue
    const target = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (depth > 0) await walk(target, depth - 1, files)
    } else if (entry.isFile()) {
      const stats = await fs.stat(target).catch(() => null)
      if (stats && stats.size >= MIN) files.push({ path: target, size: stats.size, mtime: stats.mtimeMs })
    }
  }
}

function hash(file: string, { start = 0, end }: { start?: number; end?: number } = {}) {
  return new Promise((resolve, reject) => {
    const digest = crypto.createHash('sha256')
    createReadStream(file, { start, end })
      .on('data', (chunk) => digest.update(chunk))
      .on('end', () => resolve(digest.digest('hex')))
      .on('error', reject)
  })
}

const bucket = (items, key) => {
  const map = new Map()
  for (const item of items) map.set(key(item), [...(map.get(key(item)) ?? []), item])
  return [...map.values()].filter((list) => list.length > 1)
}

async function scan() {
  const files = []
  const folders = ['Downloads', 'Desktop', 'Documents', 'Movies']
  for (const [index, name] of folders.entries()) {
    progress.report((index / folders.length) * 0.3, `Listando ${name}`)
    await walk(path.join(home, name), 6, files)
  }

  let spent = 0
  const found = []
  let truncated = false
  // Tamanho igual, depois o começo do arquivo, e só então o arquivo inteiro.
  const sizes = bucket(files, (file) => file.size)
  let checked = 0
  for (const sameSize of sizes) {
    progress.report(0.3 + (checked++ / Math.max(sizes.length, 1)) * 0.7, `Comparando arquivos (${checked} de ${sizes.length} grupos)`)
    const partial = []
    for (const file of sameSize) partial.push({ ...file, head: await hash(file.path, { end: 262143 }).catch(() => null) })
    for (const candidates of bucket(partial.filter((file) => file.head), (file) => file.head)) {
      if (spent + candidates[0].size * candidates.length > BUDGET) {
        truncated = true
        continue
      }
      spent += candidates[0].size * candidates.length
      const full = []
      for (const file of candidates) full.push({ ...file, digest: await hash(file.path).catch(() => null) })
      for (const same of bucket(full.filter((file) => file.digest), (file) => file.digest)) {
        found.push({
          size: same[0].size,
          files: same
            .sort((a, b) => a.mtime - b.mtime)
            .map((file) => ({ path: file.path, name: file.path.replace(home, '~'), mtime: file.mtime, removable: inside(file.path, path.join(home, 'Downloads')) })),
        })
      }
    }
  }
  groups = found.sort((a, b) => wasted(b) - wasted(a)).slice(0, 40)
  trash.allow(groups.flatMap((group) => group.files.filter((file) => file.removable).map((file) => file.path)))
  return { groups, wasted: groups.reduce((sum, group) => sum + wasted(group), 0), truncated }
}

async function clean(paths) {
  const allowed = removable(groups, new Set(paths))
  const result = await trash.many([...allowed])
  const refused = paths.length - allowed.size
  return { ...result, failed: [...result.failed, ...(refused ? [`${refused} cópias recusadas: sempre sobra uma`] : [])] }
}

function reveal(target) {
  if (!groups.some((group) => group.files.some((file) => file.path === target))) throw new Error('Analise de novo')
  shell.showItemInFolder(target)
}

export { scan, clean, reveal }