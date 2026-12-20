const os = require('node:os')
const fs = require('node:fs')
const path = require('node:path')
const { execFile } = require('node:child_process')

// Um .app aberto pelo Finder não herda o PATH do terminal (brew, docker, nvm).
function which(name) {
  const nvm = path.join(os.homedir(), '.nvm/versions/node')
  const dirs = ['/opt/homebrew/bin', '/usr/local/bin', ...(process.env.PATH ?? '').split(':')]
  if (fs.existsSync(nvm)) dirs.push(...fs.readdirSync(nvm).map((version) => path.join(nvm, version, 'bin')))
  return dirs.map((dir) => path.join(dir, name)).find((file) => fs.existsSync(file)) ?? null
}

// Sempre execFile com argumentos separados: nada passa por um shell.
function run(file, args = [], options = {}) {
  const { env: extra, ...rest } = options
  const env = { ...process.env, PATH: `${path.dirname(file)}:${process.env.PATH}`, ...extra }
  return new Promise((resolve, reject) => {
    execFile(file, args, { maxBuffer: 16 * 1024 * 1024, ...rest, env }, (error, stdout, stderr) => {
      if (error) {
        error.stdout = stdout
        error.message = stderr.trim() || error.message
        reject(error)
      } else {
        resolve(stdout)
      }
    })
  })
}

// Para comandos que falham em parte mas ainda imprimem o resultado (du, lsof).
const runPartial = (file, args, options) => run(file, args, options).catch((error) => error.stdout ?? '')

// Pede a senha pelo diálogo do próprio macOS. Só recebe comandos montados pelo app.
function runAsAdmin(command) {
  return run('/usr/bin/osascript', ['-e', 'on run argv', '-e', 'do shell script (item 1 of argv) with administrator privileges', '-e', 'end run', command])
}

module.exports = { run, runPartial, runAsAdmin, which }
