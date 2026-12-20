// Lista dos canais, legível sem carregar o Electron: os testes comparam com os dados falsos.
const fs = require('node:fs')
const path = require('node:path')

module.exports = [...fs.readFileSync(path.join(__dirname, '../src/main/handlers.js'), 'utf8').matchAll(/^ {2}'([\w.]+)':/gm)].map((match) => match[1])
