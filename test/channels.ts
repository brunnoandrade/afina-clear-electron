// Lista dos canais, legível sem carregar o Electron: os testes comparam com os dados falsos.
import * as fs from 'node:fs'
import * as path from 'node:path'
export default [...fs.readFileSync(path.join(__dirname, '../src/main/handlers.ts'), 'utf8').matchAll(/^ {2}'([\w.]+)':/gm)].map((match) => match[1])
