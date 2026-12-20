const path = require('node:path')
const fs = require('node:fs/promises')
const { app } = require('electron')

const file = (name) => path.join(app.getPath('userData'), name)

async function read(name, fallback) {
  try {
    return JSON.parse(await fs.readFile(file(name), 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return fallback
    throw error
  }
}

async function write(name, value) {
  await fs.writeFile(file(name), JSON.stringify(value, null, 2))
  return value
}

module.exports = { read, write }
