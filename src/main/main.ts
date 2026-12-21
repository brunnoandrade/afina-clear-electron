import * as path from 'node:path'
import * as os from 'node:os'
import * as fs from 'node:fs'
import { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage } from 'electron'
// Modo de teste: dados falsos, sem tocar no sistema.
const fake = process.env.AFINA_FAKE === '1' && !app.isPackaged
if (fake) app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'afina-fake-')))

// Mantém a pasta de dados antiga (Afina) para não perder histórico e ajustes.
if (!fake) app.setPath('userData', path.join(app.getPath('appData'), 'Afina'))

const handlers = fake ? require('../../test/fixtures').default : require('./handlers').default
let tray
let keepAlive = false

function createWindow() {
  const window = new BrowserWindow({
    width: 1120,
    height: 760,
    minWidth: 900,
    minHeight: 600,
    titleBarStyle: 'hiddenInset',
    backgroundColor: '#0c0b14',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true },
  })
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())
  window.loadFile(path.join(__dirname, '../renderer/index.html'))
  return window
}

function showWindow() {
  const window = BrowserWindow.getAllWindows()[0] ?? createWindow()
  window.show()
  window.focus()
}

// Nota de saúde na barra de menus, enquanto o app está aberto.
async function updateTray() {
  const { score, memory } = await handlers['system.overview'][0]()
  tray.setTitle(`◆ ${score.value}`)
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: `Saúde ${score.value}/100 · memória ${Math.round((memory.used / memory.total) * 100)}%`, enabled: false },
      ...score.issues.slice(0, 3).map((issue) => ({ label: issue.title, click: showWindow })),
      { type: 'separator' },
      { label: 'Abrir o Afina Clear', click: showWindow },
      { role: 'quit', label: 'Sair' },
    ]),
  )
}

app.whenReady().then(() => {
  for (const [channel, [handler, withEvent]] of Object.entries(handlers) as [string, [(...args: any[]) => any, boolean?]][]) {
    ipcMain.handle(channel, (event, ...args) => (withEvent ? handler(event, ...args) : handler(...args)))
  }
  createWindow()
  app.on('activate', showWindow)
  if (!fake) {
    require('./system').startSampling()
    const alerts = require('./alerts')
    alerts.get().then((settings) => (keepAlive = settings.enabled))
    alerts.start(showWindow)
    tray = new Tray(nativeImage.createEmpty())
    updateTray().catch(console.error)
    setInterval(() => updateTray().catch(console.error), 5 * 60000)
  }
})

// Com alertas ligados o app continua na barra de menus depois de fechar a janela.
app.on('window-all-closed', async () => {
  if (!fake) keepAlive = (await require('./alerts').get()).enabled
  if (!keepAlive) app.quit()
})
