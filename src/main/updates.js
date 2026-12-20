const { shell } = require('electron')
const history = require('./history')
const { run, runPartial, which } = require('./run')
const x = require('../core/extras')

// O brew não pode se atualizar sozinho só porque o Afina perguntou.
const QUIET = { HOMEBREW_NO_AUTO_UPDATE: '1', HOMEBREW_NO_ENV_HINTS: '1' }
let known = { brew: new Set(), npm: new Set() }

async function check() {
  const brew = which('brew')
  const npm = which('npm')
  const [macos, formulae, globals] = await Promise.all([
    runPartial('/usr/sbin/softwareupdate', ['-l'], { timeout: 180000 }),
    brew ? runPartial(brew, ['outdated', '--json=v2'], { env: QUIET, timeout: 120000 }) : '{}',
    npm ? runPartial(npm, ['outdated', '-g', '--json'], { timeout: 60000 }) : '{}',
  ])
  const parse = (text) => {
    try {
      return JSON.parse(text || '{}')
    } catch {
      return {}
    }
  }
  const packages = x.parseBrewOutdated(parse(formulae))
  const npmList = x.parseNpmOutdated(parse(globals))
  known = { brew: new Set(packages.map((item) => item.name)), npm: new Set(npmList.map((item) => item.name)) }
  return { macos: x.parseSoftwareUpdate(macos), brew: packages, npm: npmList, hasBrew: Boolean(brew) }
}

async function upgradeBrew(name) {
  if (!known.brew.has(name)) throw new Error('Pacote fora da última verificação')
  await history.track(`Atualizou ${name} (Homebrew)`, () => run(which('brew'), ['upgrade', name], { env: QUIET, timeout: 1800000 }))
}

async function upgradeNpm(name) {
  if (!known.npm.has(name)) throw new Error('Pacote fora da última verificação')
  await history.track(`Atualizou ${name} (npm global)`, () => run(which('npm'), ['update', '-g', name], { timeout: 600000 }))
}

const openSoftwareUpdate = () => shell.openExternal('x-apple.systempreferences:com.apple.Software-Update-Settings.extension')

module.exports = { check, upgradeBrew, upgradeNpm, openSoftwareUpdate }
