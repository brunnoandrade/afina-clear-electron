import * as os from 'node:os'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { execFile, type ExecFileOptions } from 'node:child_process'
import * as progress from './progress'
// Um .app aberto pelo Finder não herda o PATH do terminal (brew, docker, nvm).
function which(name: string): string | null {
  const nvm = path.join(os.homedir(), '.nvm/versions/node')
  const dirs = ['/opt/homebrew/bin', '/usr/local/bin', ...(process.env.PATH ?? '').split(':')]
  if (fs.existsSync(nvm)) dirs.push(...fs.readdirSync(nvm).map((version) => path.join(nvm, version, 'bin')))
  return dirs.map((dir) => path.join(dir, name)).find((file) => fs.existsSync(file)) ?? null
}

// Sempre execFile com argumentos separados: nada passa por um shell.
function run(file: string, args: string[] = [], options: ExecFileOptions = {}): Promise<string> {
  const { env: extra, ...rest } = options
  const env = { ...process.env, PATH: `${path.dirname(file)}:${process.env.PATH}`, ...extra }
  return new Promise<string>((resolve, reject) => {
    execFile(file, args, { maxBuffer: 16 * 1024 * 1024, ...rest, env, encoding: 'utf8' }, (error: any, stdout: string, stderr: string) => {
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
const runPartial = (file: string, args?: string[], options?: ExecFileOptions): Promise<string> =>
  run(file, args, options).catch((error) => {
    // A análise segue com o que deu para ler, e a tela avisa o que ficou de fora.
    const kind = progress.permissionKind(error.message ?? '')
    if (kind) progress.hint(kind)
    return error.stdout ?? ''
  })

// Pede a senha pelo diálogo do próprio macOS. Só recebe comandos montados pelo app.
async function runAsAdmin(command: string) {
  progress.waiting('Aguardando a senha de administrador do Mac')
  try {
    return await run('/usr/bin/osascript', ['-e', 'on run argv', '-e', 'do shell script (item 1 of argv) with administrator privileges', '-e', 'end run', command])
  } finally {
    progress.waiting(null)
  }
}

export { run, runPartial, runAsAdmin, which }