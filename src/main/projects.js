const os = require('node:os')
const path = require('node:path')
const fs = require('node:fs/promises')
const { app, dialog, shell, BrowserWindow } = require('electron')
const { run } = require('./run')

const home = os.homedir()
const file = () => path.join(app.getPath('userData'), 'projects.json')
const SKIP = new Set(['node_modules', 'Library', 'dist', 'build', 'out', 'coverage', 'vendor', 'target'])
// Pacotes do macOS parecem pastas, mas não guardam projetos.
const BUNDLE = /\.(app|photoslibrary|musiclibrary|tvlibrary|imovielibrary|fcpbundle)$/i
const LOCKFILES = ['package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', 'bun.lock', 'bun.lockb', 'npm-shrinkwrap.json']

// Resultado da última análise: só o que está aqui pode ser limpo ou encerrado.
let found = new Map()

const exists = (target) => fs.access(target).then(() => true, () => false)
const list = (dir) => fs.readdir(dir, { withFileTypes: true }).catch(() => [])
const inside = (child, parent) => child === parent || child.startsWith(parent + path.sep)

// Pastas extras, para o que fica fora da pasta do usuário (HD externo, por exemplo).
async function folders() {
  try {
    const saved = JSON.parse(await fs.readFile(file(), 'utf8'))
    return saved.filter((folder) => !inside(folder, home))
  } catch (error) {
    if (error.code === 'ENOENT') return []
    throw error
  }
}

async function saveFolders(value) {
  await fs.writeFile(file(), JSON.stringify(value, null, 2))
  return value
}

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

// Não entra em node_modules: os pacotes de dentro fazem parte do projeto de fora.
async function find(dir, depth, results) {
  const entries = await list(dir)
  if (entries.some((entry) => entry.name === 'node_modules' && entry.isDirectory())) results.add(dir)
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

// Processos de desenvolvimento (node, bun, deno) e a pasta onde cada um está rodando.
async function devProcesses() {
  const output = await run('/usr/sbin/lsof', ['-a', '-d', 'cwd', '-c', 'node', '-c', 'bun', '-c', 'deno', '-Fpcn']).catch(
    (error) => error.stdout ?? '',
  )
  const processes = []
  for (const line of output.split('\n')) {
    if (line[0] === 'p') processes.push({ pid: Number(line.slice(1)) })
    else if (line[0] === 'c') processes.at(-1).name = line.slice(1)
    else if (line[0] === 'n') processes.at(-1).cwd = line.slice(1)
  }
  return processes.filter((item) => item.cwd && item.pid !== process.pid)
}

async function inspect(dir, processes) {
  const output = await run('/usr/bin/du', ['-sk', path.join(dir, 'node_modules')]).catch((error) => error.stdout ?? '')
  const locks = await Promise.all(LOCKFILES.map((name) => exists(path.join(dir, name))))
  return {
    path: dir,
    name: path.basename(dir),
    location: path.dirname(dir).replace(home, '~'),
    size: Number(output.split('\t')[0] || 0) * 1024,
    modified: await lastActivity(dir),
    locked: locks.some(Boolean),
    processes: processes.filter((item) => inside(item.cwd, dir)).map(({ pid, name }) => ({ pid, name })),
  }
}

async function scan() {
  const dirs = new Set()
  for (const root of [home, ...(await folders())]) await find(root, 8, dirs)
  // Um node_modules solto na raiz do usuário não é um projeto.
  dirs.delete(home)
  const processes = await devProcesses()
  const queue = [...dirs]
  const projects = []
  // Poucos du ao mesmo tempo para não sufocar o disco.
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (queue.length) projects.push(await inspect(queue.pop(), processes))
    }),
  )
  // Em monorepo, um processo na subpasta também conta para a raiz, o que é o esperado.
  found = new Map(projects.map((project) => [project.path, project]))
  return projects.sort((a, b) => b.size - a.size)
}

async function clean(paths) {
  const processes = await devProcesses()
  const failed = []
  const busy = []
  let moved = 0
  for (const dir of paths) {
    if (!found.has(dir)) continue
    if (processes.some((item) => inside(item.cwd, dir))) {
      busy.push(path.basename(dir))
      continue
    }
    try {
      await shell.trashItem(path.join(dir, 'node_modules'))
      found.delete(dir)
      moved += 1
    } catch {
      failed.push(path.basename(dir))
    }
  }
  return { moved, failed, busy }
}

async function stop(dir) {
  if (!found.has(dir)) throw new Error('Analise os projetos de novo')
  // Consulta de novo para nunca encerrar um PID que já foi reaproveitado.
  const targets = (await devProcesses()).filter((item) => inside(item.cwd, dir))
  for (const { pid } of targets) process.kill(pid, 'SIGTERM')
  return targets.length
}

module.exports = { folders, addFolder, removeFolder, scan, clean, stop }
