import * as store from './store'
import * as history from './history'
import * as system from './system'
import { run, runPartial, runAsAdmin } from './run'
import { canKill } from '../core/guard'
import * as net from '../core/network'
import * as progress from './progress'
// DNS só muda para estas opções fixas.
const PRESETS = {
  cloudflare: { name: 'Cloudflare', servers: ['1.1.1.1', '1.0.0.1'] },
  google: { name: 'Google', servers: ['8.8.8.8', '8.8.4.4'] },
  quad9: { name: 'Quad9', servers: ['9.9.9.9', '149.112.112.112'] },
  opendns: { name: 'OpenDNS', servers: ['208.67.222.222', '208.67.220.220'] },
}

let services = []
let primary = null

async function discover() {
  const [order, route] = await Promise.all([run('/usr/sbin/networksetup', ['-listnetworkserviceorder']), runPartial('/sbin/route', ['-n', 'get', 'default'])])
  services = net.parseServiceOrder(order).filter((item) => item.device)
  const device = route.match(/interface: (\w+)/)?.[1]
  primary = services.find((item) => item.device === device) ?? null
  return { gateway: route.match(/gateway: ([\d.]+)/)?.[1] ?? null, device }
}

async function info() {
  const { gateway, device } = await discover()
  const [profile, systemDns, serviceDns, speeds] = await Promise.all([
    runPartial('/usr/sbin/system_profiler', ['-json', 'SPAirPortDataType']),
    runPartial('/usr/sbin/scutil', ['--dns']),
    primary ? runPartial('/usr/sbin/networksetup', ['-getdnsservers', primary.name]) : '',
    store.read('speedtests.json', []),
  ])
  let wifi = null
  try {
    wifi = net.parseWifi(JSON.parse(profile))
  } catch {
    // Sem Wi-Fi ou saída diferente: a aba segue sem esse bloco.
  }
  return {
    gateway,
    device,
    service: primary?.name ?? null,
    isWifi: primary?.port === 'Wi-Fi',
    wifi,
    dns: net.parseDnsServers(systemDns),
    manualDns: net.parseServiceDns(serviceDns).length > 0,
    speeds,
  }
}

async function ping() {
  const { gateway } = await discover()
  const hosts = { gateway, cloudflare: '1.1.1.1', google: '8.8.8.8' }
  const entries = await Promise.all(
    Object.entries(hosts).map(async ([key, host]) => [key, host ? net.parsePing(await runPartial('/sbin/ping', ['-c', '10', '-i', '0.2', '-q', host], { timeout: 30000 })) : null]),
  )
  return Object.fromEntries(entries)
}

async function speed() {
  const stop = progress.timed(25, 'Medindo download, upload e latência')
  const output = await run('/usr/bin/networkQuality', ['-c', '-s', '-M', '60'], { timeout: 120000 }).finally(stop)
  const result = { time: Date.now(), ...net.parseQuality(JSON.parse(output)) }
  const saved = [result, ...(await store.read('speedtests.json', []))].slice(0, 20)
  await store.write('speedtests.json', saved)
  await history.add({ label: `Teste de velocidade: ${Math.round(result.down)} Mbps baixando, ${Math.round(result.up)} Mbps enviando` })
  return { result, speeds: saved }
}

const median = (values) => {
  const sorted = values.filter((value) => value !== null).sort((a, b) => a - b)
  return sorted.length ? sorted[Math.floor(sorted.length / 2)] : null
}

const DOMAINS = ['google.com', 'youtube.com', 'facebook.com', 'instagram.com', 'wikipedia.org', 'globo.com']

async function benchmarkDns() {
  const { gateway } = await discover()
  const current = net.parseDnsServers(await runPartial('/usr/sbin/scutil', ['--dns']))
  const candidates = [
    ...current.map((server) => ({ name: `Atual (${server})`, server, current: true })),
    ...Object.values(PRESETS).map((preset) => ({ name: preset.name, server: preset.servers[0], current: false })),
  ]
  if (gateway && !current.includes(gateway)) candidates.push({ name: `Roteador (${gateway})`, server: gateway, current: false })
  const seen = new Set()
  const unique = candidates.filter((item) => !seen.has(item.server) && seen.add(item.server))
  const results = []
  // Um servidor por vez: consultas em paralelo medem a fila, não o servidor.
  for (const candidate of unique) {
    const times = []
    // Duas rodadas e só a segunda vale: a primeira aquece o cache do servidor.
    for (const round of [0, 1]) {
      for (const domain of DOMAINS) {
        const output = await runPartial('/usr/bin/dig', [`@${candidate.server}`, domain, '+tries=1', '+time=2'], { timeout: 5000 })
        if (round === 1) times.push(net.parseDig(output))
      }
    }
    results.push({ ...candidate, median: median(times), failed: times.filter((value) => value === null).length })
  }
  return results.sort((a, b) => (a.median ?? 9999) - (b.median ?? 9999))
}

async function setDns(preset) {
  if (!primary) await discover()
  if (!primary) throw new Error('Não achei a conexão ativa')
  const servers = preset === 'auto' ? null : PRESETS[preset]?.servers
  if (preset !== 'auto' && !servers) throw new Error('Opção desconhecida')
  const quote = (value) => `'${value.replaceAll("'", `'\\''`)}'`
  const list = servers ? servers.join(' ') : 'Empty'
  const before = net.parseServiceDns(await runPartial('/usr/sbin/networksetup', ['-getdnsservers', primary.name]))
  // Uma única senha: troca o DNS e limpa o cache.
  await runAsAdmin(`/usr/sbin/networksetup -setdnsservers ${quote(primary.name)} ${list}; /usr/bin/dscacheutil -flushcache; /usr/bin/killall -HUP mDNSResponder`)
  await history.add({ label: `DNS de ${primary.name}: ${before.join(', ') || 'automático'} → ${preset === 'auto' ? 'automático' : PRESETS[preset].name}` })
}

async function usage() {
  const seconds = 3
  const [output, processes] = await Promise.all([
    run('/usr/bin/nettop', ['-P', '-x', '-d', '-l', '2', '-s', String(seconds), '-J', 'bytes_in,bytes_out'], { timeout: 20000 }),
    system.readProcesses(),
  ])
  system.remember(processes)
  const context = system.context()
  const items = net.parseNettop(output, seconds).slice(0, 10).map((item) => {
    const current = processes.find((other) => other.pid === item.pid)
    return { ...item, killable: Boolean(current) && canKill(current, context) }
  })
  return items
}

// O dispositivo vem do roteamento (en0, en1...) e é validado antes de ir para o comando.
async function restartWifi() {
  const { device } = await discover()
  if (!primary || primary.port !== 'Wi-Fi' || !/^en\d+$/.test(device)) throw new Error('A conexão ativa não é Wi-Fi')
  await history.track('Reiniciou o Wi-Fi', async () => {
    await run('/usr/sbin/networksetup', ['-setairportpower', device, 'off'])
    await run('/usr/sbin/networksetup', ['-setairportpower', device, 'on'])
  })
}

const diagnose = async (input) => net.diagnose(input)
export { info, ping, speed, benchmarkDns, setDns, usage, restartWifi, diagnose }
