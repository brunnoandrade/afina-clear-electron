import * as path from 'node:path'
import * as fs from 'node:fs/promises'
import { app } from 'electron'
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

export { read, write }