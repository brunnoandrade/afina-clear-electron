const { execFile } = require('node:child_process')

// Sempre execFile com argumentos separados: nada passa por um shell.
function run(file, args = [], options = {}) {
  return new Promise((resolve, reject) => {
    execFile(file, args, { maxBuffer: 16 * 1024 * 1024, ...options }, (error, stdout, stderr) => {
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

// Pede a senha pelo diálogo do próprio macOS. O comando deve ser uma constante do app.
function runAsAdmin(command) {
  return run('/usr/bin/osascript', [
    '-e',
    'on run argv',
    '-e',
    'do shell script (item 1 of argv) with administrator privileges',
    '-e',
    'end run',
    command,
  ])
}

module.exports = { run, runAsAdmin }
