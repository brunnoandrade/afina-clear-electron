const path = require('node:path')
const { app, BrowserWindow, ipcMain } = require('electron')
const system = require('./system')
const cleanup = require('./cleanup')
const maintenance = require('./maintenance')
const tweaks = require('./tweaks')
const games = require('./games')
const projects = require('./projects')

const handlers = {
  'system:overview': () => system.overview(),
  'system:kill': (_event, pid) => system.kill(pid),
  'cleanup:scan': () => cleanup.scan(),
  'cleanup:trash': (_event, paths) => cleanup.trash(paths),
  'maintenance:list': () => maintenance.list(),
  'maintenance:run': (_event, id) => maintenance.execute(id),
  'tweaks:list': () => tweaks.list(),
  'tweaks:set': (_event, id, enabled) => tweaks.set(id, enabled),
  'projects:folders': () => projects.folders(),
  'projects:addFolder': (event) => projects.addFolder(event),
  'projects:removeFolder': (_event, folder) => projects.removeFolder(folder),
  'projects:scan': () => projects.scan(),
  'projects:clean': (_event, paths) => projects.clean(paths),
  'projects:stop': (_event, dir) => projects.stop(dir),
  'games:list': () => games.load(),
  'games:apps': () => games.runningApps(),
  'games:add': (event) => games.add(event),
  'games:update': (_event, id, changes) => games.update(id, changes),
  'games:remove': (_event, id) => games.remove(id),
  'games:play': (_event, id) => games.play(id),
  'games:restore': () => games.restore(),
}

function createWindow() {
  const window = new BrowserWindow({
    width: 1040,
    height: 720,
    minWidth: 820,
    minHeight: 560,
    titleBarStyle: 'hiddenInset',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true },
  })
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())
  window.loadFile(path.join(__dirname, '../renderer/index.html'))
}

app.whenReady().then(() => {
  for (const [channel, handler] of Object.entries(handlers)) ipcMain.handle(channel, handler)
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => app.quit())
