const path = require('node:path')
const fs = require('node:fs/promises')
const crypto = require('node:crypto')
const { app, dialog, BrowserWindow } = require('electron')
const { run } = require('./run')

const file = () => path.join(app.getPath('userData'), 'games.json')

// Apps fechados na última partida, para reabrir depois.
let closed = []

async function load() {
  try {
    return JSON.parse(await fs.readFile(file(), 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return []
    throw error
  }
}

async function save(profiles) {
  await fs.writeFile(file(), JSON.stringify(profiles, null, 2))
}

async function runningApps() {
  const output = await run('/usr/bin/osascript', [
    '-l',
    'JavaScript',
    '-e',
    `ObjC.import('AppKit')
     const apps = $.NSWorkspace.sharedWorkspace.runningApplications.js
     JSON.stringify(apps
       .filter((a) => a.activationPolicy == 0)
       .map((a) => ({ name: a.localizedName.js, id: a.bundleIdentifier.js })))`,
  ])
  const own = new Set(['Finder', 'Afina', 'Electron'])
  return JSON.parse(output)
    .filter((item) => item.id && !own.has(item.name))
    .sort((a, b) => a.name.localeCompare(b.name))
}

async function add(event) {
  const window = BrowserWindow.fromWebContents(event.sender)
  const result = await dialog.showOpenDialog(window, {
    title: 'Escolha o jogo',
    defaultPath: '/Applications',
    properties: ['openFile'],
    filters: [{ name: 'Aplicativos', extensions: ['app'] }],
  })
  if (result.canceled) return load()
  const profiles = await load()
  const target = result.filePaths[0]
  if (!profiles.some((profile) => profile.path === target)) {
    profiles.push({ id: crypto.randomUUID(), name: path.basename(target, '.app'), path: target, close: [], hud: true })
    await save(profiles)
  }
  return profiles
}

async function update(id, changes) {
  const profiles = await load()
  const profile = profiles.find((item) => item.id === id)
  if (profile) {
    if (Array.isArray(changes.close)) profile.close = changes.close.filter((item) => typeof item === 'string')
    if (typeof changes.hud === 'boolean') profile.hud = changes.hud
    await save(profiles)
  }
  return profiles
}

async function remove(id) {
  const profiles = (await load()).filter((item) => item.id !== id)
  await save(profiles)
  return profiles
}

// Pede para o app fechar, como Cmd+Q. Trabalhos não salvos continuam protegidos pelo próprio app.
function quit(bundleId) {
  return run('/usr/bin/osascript', [
    '-e',
    'on run argv',
    '-e',
    'tell application id (item 1 of argv) to quit',
    '-e',
    'end run',
    bundleId,
  ])
}

async function play(id) {
  const profile = (await load()).find((item) => item.id === id)
  if (!profile) throw new Error('Perfil não encontrado')
  const running = new Set((await runningApps()).map((item) => item.id))
  const failed = []
  closed = []
  for (const bundleId of profile.close.filter((item) => running.has(item))) {
    try {
      await quit(bundleId)
      closed.push(bundleId)
    } catch {
      failed.push(bundleId)
    }
  }
  const env = profile.hud ? ['--env', 'MTL_HUD_ENABLED=1'] : []
  await run('/usr/bin/open', [...env, '-a', profile.path])
  return { closed: closed.length, failed }
}

async function restore() {
  for (const bundleId of closed) {
    await run('/usr/bin/open', ['-g', '-b', bundleId]).catch(() => {})
  }
  const count = closed.length
  closed = []
  return count
}

module.exports = { load, runningApps, add, update, remove, play, restore }
