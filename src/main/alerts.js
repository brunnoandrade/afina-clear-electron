const { Notification } = require('electron')
const store = require('./store')
const system = require('./system')

const DEFAULTS = { enabled: false, memory: 90, swap: 4, diskFree: 10 }
const COOLDOWN = 2 * 3600000
let settings = null
const last = new Map()

async function get() {
  settings ??= { ...DEFAULTS, ...(await store.read('alerts.json', {})) }
  return settings
}

const clamp = (value, min, max, fallback) => (Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback)

async function set(patch) {
  const current = await get()
  settings = {
    enabled: typeof patch.enabled === 'boolean' ? patch.enabled : current.enabled,
    memory: clamp(patch.memory, 50, 99, current.memory),
    swap: clamp(patch.swap, 0.5, 32, current.swap),
    diskFree: clamp(patch.diskFree, 2, 50, current.diskFree),
  }
  await store.write('alerts.json', settings)
  return settings
}

const GB = 1024 ** 3

async function problems() {
  const [limits, mem, swap, disk] = await Promise.all([get(), system.memory(), system.swap(), system.disk()])
  const out = []
  const memory = Math.round((mem.used / mem.total) * 100)
  const free = Math.round((1 - disk.used / disk.total) * 100)
  if (memory >= limits.memory) out.push({ key: 'memory', title: `Memória em ${memory}%`, body: 'Feche apps pesados na aba Desempenho.' })
  if (swap.used >= limits.swap * GB) out.push({ key: 'swap', title: `Swap de ${(swap.used / GB).toFixed(1).replace('.', ',')} GB`, body: 'O Mac está usando o SSD como memória.' })
  if (free <= limits.diskFree) out.push({ key: 'disk', title: `Só ${free}% de disco livre`, body: 'Libere espaço em Limpeza, Projetos ou Disco.' })
  return out
}

function notify(problem, onClick) {
  const notification = new Notification({ title: `Afina Clear: ${problem.title}`, body: problem.body })
  notification.on('click', onClick)
  notification.show()
}

async function check(onClick) {
  if (!(await get()).enabled) return
  for (const problem of await problems()) {
    if (Date.now() - (last.get(problem.key) ?? 0) < COOLDOWN) continue
    last.set(problem.key, Date.now())
    notify(problem, onClick)
  }
}

function start(onClick) {
  setInterval(() => check(onClick).catch(console.error), 60000)
}

// Mostra uma notificação de teste, para o usuário ver se o macOS deixa.
async function test(onClick) {
  notify({ title: 'tudo certo', body: 'Os alertas vão aparecer assim.' }, onClick)
}

module.exports = { get, set, start, test, problems }
