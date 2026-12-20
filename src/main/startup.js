const os = require('node:os')
const path = require('node:path')
const fs = require('node:fs/promises')
const { shell } = require('electron')
const { run, runPartial, runAsAdmin } = require('./run')
const history = require('./history')
const { parseBtm } = require('../core/extras')
const { parsePs } = require('../core/parsers')

const SCOPES = [
  { scope: 'user', dir: path.join(os.homedir(), 'Library/LaunchAgents'), label: 'Seu usuário' },
  { scope: 'global', dir: '/Library/LaunchAgents', label: 'Todos os usuários' },
  { scope: 'daemon', dir: '/Library/LaunchDaemons', label: 'Sistema (pede senha)' },
]

const NOTES = [
  [/warsaw|topaz/i, 'Módulo de segurança de bancos. Sem ele o internet banking pode não funcionar.'],
  [/mysql|mongo|postgres|redis/i, 'Banco de dados local. Inicie só quando for desenvolver.'],
  [/adobe/i, 'Atualizador e serviços da Adobe. Os apps abrem sem eles.'],
  [/google|keystone/i, 'Atualizador do Google. Desativado, o Chrome pode ficar desatualizado.'],
  [/microsoft|onedrive|teams/i, 'Atualizador ou serviço da Microsoft. Desativar pode parar a sincronização ou licença.'],
  [/docker/i, 'Necessário para o Docker Desktop funcionar.'],
  [/zoom/i, 'Serviço do Zoom para instalar atualizações.'],
  [/mega/i, 'Atualizador do MEGA.'],
]

const LABEL = /^[A-Za-z0-9._@-]+$/
let found = new Map()

const uid = () => process.getuid()

async function disabled(domain) {
  const output = await runPartial('/bin/launchctl', ['print-disabled', domain])
  return new Set([...output.matchAll(/"([^"]+)" => (disabled|true)/g)].map((match) => match[1]))
}

async function list() {
  const [userOff, systemOff, ps] = await Promise.all([
    disabled(`gui/${uid()}`),
    disabled('system'),
    run('/bin/ps', ['-Ao', 'pid=,uid=,pcpu=,rss=,comm=']),
  ])
  const processes = parsePs(ps)
  const items = []
  for (const { scope, dir, label: where } of SCOPES) {
    const files = await fs.readdir(dir).catch(() => [])
    for (const name of files.filter((file) => file.endsWith('.plist'))) {
      const file = path.join(dir, name)
      const plist = await run('/usr/bin/plutil', ['-convert', 'json', '-o', '-', file]).then(JSON.parse, () => null)
      // Alguns plists têm tipos que o JSON não aceita: o nome do arquivo basta.
      const label = plist?.Label ?? name.replace(/\.plist$/, '')
      if (!LABEL.test(label)) continue
      const program = plist?.Program ?? plist?.ProgramArguments?.[0] ?? ''
      const memory = processes.filter((item) => program && item.command === program).reduce((sum, item) => sum + item.memory, 0)
      items.push({
        id: `${scope}:${label}`,
        label,
        scope,
        where,
        file,
        program,
        memory,
        enabled: !(scope === 'daemon' ? systemOff : userOff).has(label),
        note: NOTES.find(([pattern]) => pattern.test(label))?.[1] ?? '',
      })
    }
  }
  found = new Map(items.map((item) => [item.id, item]))
  return items.sort((a, b) => b.memory - a.memory || a.label.localeCompare(b.label))
}

const quote = (value) => `'${value.replaceAll("'", `'\\''`)}'`

async function set(id, enabled) {
  const item = found.get(id)
  if (!item) throw new Error('Atualize a lista')
  const domain = item.scope === 'daemon' ? 'system' : `gui/${uid()}`
  const target = `${domain}/${item.label}`
  const action = async () => {
    if (item.scope === 'daemon') {
      const commands = enabled
        ? `/bin/launchctl enable ${quote(target)}; /bin/launchctl bootstrap system ${quote(item.file)} || true`
        : `/bin/launchctl disable ${quote(target)}; /bin/launchctl bootout ${quote(target)} || true`
      await runAsAdmin(commands)
    } else if (enabled) {
      await run('/bin/launchctl', ['enable', target])
      await runPartial('/bin/launchctl', ['bootstrap', domain, item.file])
    } else {
      await run('/bin/launchctl', ['disable', target])
      // Falha quando o item já não está carregado, o que não é problema.
      await runPartial('/bin/launchctl', ['bootout', target])
    }
  }
  await history.track(`${enabled ? 'Ativou' : 'Desativou'} na inicialização: ${item.label}`, action, { measure: true })
}

// Itens de login do macOS: só leitura. Quem liga ou desliga é o macOS (ou o app dono).
async function loginItems() {
  const items = parseBtm(await runPartial('/usr/bin/sfltool', ['dumpbtm']))
  const seen = new Set()
  return items
    .filter((item) => !seen.has(`${item.name}|${item.type}`) && seen.add(`${item.name}|${item.type}`))
    .sort((a, b) => Number(b.active) - Number(a.active) || (a.name ?? a.developer).localeCompare(b.name ?? b.developer))
}

const openLoginItems = () => shell.openExternal('x-apple.systempreferences:com.apple.LoginItems-Settings.extension')

module.exports = { list, set, openLoginItems, loginItems }
