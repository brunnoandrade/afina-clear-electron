const os = require('node:os')
const path = require('node:path')
const fs = require('node:fs/promises')
const { dialog, BrowserWindow } = require('electron')
const { run, runPartial } = require('./run')
const store = require('./store')
const history = require('./history')
const { createTrash } = require('./trash')
const { sizeOf, pool } = require('./size')
const { inside } = require('../core/guard')
const { parseLsof } = require('../core/parsers')

const home = os.homedir()
const SKIP = new Set(['node_modules', 'Library', 'dist', 'build', 'out', 'coverage', 'vendor', 'target', 'venv'])
// Pacotes do macOS parecem pastas, mas não guardam projetos.
const BUNDLE = /\.(app|photoslibrary|musiclibrary|tvlibrary|imovielibrary|fcpbundle)$/i
const LOCKFILES = ['package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', 'bun.lock', 'bun.lockb', 'npm-shrinkwrap.json']

// Resultado da última análise: só o que está aqui pode ser limpo ou encerrado.
let found = new Map()
const trash = createTrash('Projetos')

const exists = (target) => fs.access(target).then(() => true, () => false)
const list = (dir) => fs.readdir(dir, { withFileTypes: true }).catch(() => [])

// Pastas extras, para o que fica fora da pasta do usuário (HD externo, por exemplo).
async function folders() {
  return (await store.read('projects.json', [])).filter((folder) => !inside(folder, home))
}

const saveFolders = (value) => store.write('projects.json', value)

async function addFolder(event) {
  const result = await dialog.showOpenDialog(BrowserWindow.fromWebContents(event.sender), {
    title: 'Pastas fora da sua pasta de usuário',
    defaultPath: '/Volumes',
    properties: ['openDirectory', 'multiSelections'],
  })
  const current = await folders()
  if (result.canceled) return current
  const added = result.filePaths.filter((folder) => !current.includes(folder) && !inside(folder, home))
  return saveFolders([...current, ...added])
}

async function removeFolder(folder) {
  return saveFolders((await folders()).filter((item) => item !== folder))
}

// Não entra nas dependências: o que está dentro faz parte do projeto de fora.
async function find(dir, depth, results) {
  const entries = await list(dir)
  const names = new Set(entries.map((entry) => entry.name))
  if (names.has('node_modules') || names.has('.venv') || (names.has('Cargo.toml') && names.has('target'))) results.add(dir)
  if (depth === 0) return
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.') || SKIP.has(entry.name) || BUNDLE.test(entry.name)) continue
    await find(path.join(dir, entry.name), depth - 1, results)
  }
}

// Data da alteração mais recente no código ou no git, ignorando dependências e builds.
async function lastActivity(dir, depth = 3) {
  let latest = 0
  for (const entry of await list(dir)) {
    const target = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (depth > 0 && !entry.name.startsWith('.') && !SKIP.has(entry.name)) {
        latest = Math.max(latest, await lastActivity(target, depth - 1))
      }
    } else if (entry.isFile() && entry.name !== '.DS_Store') {
      latest = Math.max(latest, await fs.stat(target).then((stats) => stats.mtimeMs, () => 0))
    }
  }
  const git = await fs.stat(path.join(dir, '.git/logs/HEAD')).then((stats) => stats.mtimeMs, () => 0)
  return Math.max(latest, git)
}

// Processos de desenvolvimento e a pasta onde cada um está rodando.
async function devProcesses() {
  const output = await runPartial('/usr/sbin/lsof', ['-a', '-d', 'cwd', '-c', 'node', '-c', 'bun', '-c', 'deno', '-c', 'python', '-c', 'cargo', '-Fpcn'])
  return parseLsof(output)
    .map((item) => ({ pid: item.pid, name: item.name, cwd: item.files[0] }))
    .filter((item) => item.cwd && item.pid !== process.pid)
}

// dist e build às vezes são código versionado: só entram se o git os ignora.
const ignored = (dir, name) => run('/usr/bin/git', ['-C', dir, 'check-ignore', '-q', name]).then(() => true, () => false)

async function artifacts(dir) {
  const rules = [
    ['node_modules', () => true],
    ['.next', () => exists(path.join(dir, 'package.json'))],
    ['.turbo', () => exists(path.join(dir, 'package.json'))],
    ['dist', () => ignored(dir, 'dist')],
    ['build', () => ignored(dir, 'build')],
    ['target', () => exists(path.join(dir, 'Cargo.toml'))],
    ['.venv', () => exists(path.join(dir, '.venv/pyvenv.cfg'))],
  ]
  const results = []
  for (const [name, allowed] of rules) {
    const target = path.join(dir, name)
    const isDir = await fs.lstat(target).then((stats) => stats.isDirectory(), () => false)
    if (isDir && (await allowed())) results.push({ name, path: target, size: await sizeOf(target) })
  }
  return results
}

async function inspect(dir, processes) {
  const locks = await Promise.all(LOCKFILES.map((name) => exists(path.join(dir, name))))
  const hasGit = await exists(path.join(dir, '.git'))
  return {
    path: dir,
    name: path.basename(dir),
    location: path.dirname(dir).replace(home, '~'),
    artifacts: await artifacts(dir),
    modified: await lastActivity(dir),
    locked: locks.some(Boolean),
    dirty: hasGit && (await runPartial('/usr/bin/git', ['-C', dir, 'status', '--porcelain'])).trim() !== '',
    noRemote: hasGit && (await runPartial('/usr/bin/git', ['-C', dir, 'remote'])).trim() === '',
    processes: processes.filter((item) => inside(item.cwd, dir)).map(({ pid, name }) => ({ pid, name })),
  }
}

async function scan() {
  const dirs = new Set()
  for (const root of [home, ...(await folders())]) await find(root, 8, dirs)
  // Um node_modules solto na raiz do usuário não é um projeto.
  dirs.delete(home)
  const processes = await devProcesses()
  const projects = (await pool([...dirs], (dir) => inspect(dir, processes))).filter((project) => project.artifacts.length)
  for (const project of projects) project.size = project.artifacts.reduce((sum, item) => sum + item.size, 0)
  found = new Map(projects.map((project) => [project.path, project]))
  trash.allow(projects.flatMap((project) => project.artifacts.map((item) => item.path)))
  return projects.sort((a, b) => b.size - a.size)
}

async function clean(dirs, names) {
  const processes = await devProcesses()
  const busy = []
  const targets = []
  for (const dir of dirs) {
    const project = found.get(dir)
    if (!project) continue
    if (processes.some((item) => inside(item.cwd, dir))) busy.push(project.name)
    else targets.push(...project.artifacts.filter((item) => names.includes(item.name)).map((item) => item.path))
  }
  return { ...(await trash.many(targets)), busy }
}

async function stop(dir) {
  if (!found.has(dir)) throw new Error('Analise os projetos de novo')
  // Consulta de novo para nunca encerrar um PID que já foi reaproveitado.
  const targets = (await devProcesses()).filter((item) => inside(item.cwd, dir))
  for (const { pid } of targets) process.kill(pid, 'SIGTERM')
  if (targets.length) await history.add({ label: `Encerrou ${targets.length} processos de ${path.basename(dir)}` })
  return targets.length
}

module.exports = { folders, addFolder, removeFolder, scan, clean, stop }
