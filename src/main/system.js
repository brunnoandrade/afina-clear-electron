const os = require('node:os')
const fs = require('node:fs/promises')
const { app } = require('electron')
const { run } = require('./run')
const store = require('./store')
const history = require('./history')
const startup = require('./startup')
const power = require('./power')
const { parsePs, parseVmStat, parseSwap } = require('../core/parsers')
const { canKill, sameProcess } = require('../core/guard')
const { score } = require('../core/score')

function cpuTimes() {
  return os.cpus().reduce(
    (total, { times }) => ({
      idle: total.idle + times.idle,
      all: total.all + times.user + times.nice + times.sys + times.idle + times.irq,
    }),
    { idle: 0, all: 0 },
  )
}

// Cada consumidor guarda a própria leitura anterior.
function cpuMeter() {
  let previous = cpuTimes()
  return () => {
    const current = cpuTimes()
    const all = current.all - previous.all
    const idle = current.idle - previous.idle
    previous = current
    return all > 0 ? Math.round((1 - idle / all) * 100) : 0
  }
}

const screenCpu = cpuMeter()
const sampleCpu = cpuMeter()

const memory = async () => ({ total: os.totalmem(), used: parseVmStat(await run('/usr/bin/vm_stat')) })
const swap = async () => parseSwap(await run('/usr/sbin/sysctl', ['vm.swapusage']))

async function disk() {
  const stats = await fs.statfs('/System/Volumes/Data')
  const total = stats.blocks * stats.bsize
  return { total, used: total - stats.bavail * stats.bsize }
}

async function thermal() {
  const output = await run('/usr/bin/pmset', ['-g', 'therm'])
  const limit = Number(output.match(/CPU_Speed_Limit\s*=\s*(\d+)/)?.[1] ?? 100)
  return { throttled: limit < 100, limit }
}

const readProcesses = async () => parsePs(await run('/bin/ps', ['-Ao', 'pid=,uid=,pcpu=,rss=,comm=', '-r']))

const context = () => ({ myUid: process.getuid(), ownPids: new Set([process.pid, ...app.getAppMetrics().map((metric) => metric.pid)]) })

// Processos exibidos em qualquer tela: só eles podem ser encerrados.
const listed = new Map()
function remember(processes) {
  for (const item of processes) if (canKill(item, context())) listed.set(item.pid, item.command)
}

async function kill(pid) {
  const current = (await readProcesses()).find((item) => item.pid === pid)
  if (!sameProcess(listed.get(pid), current) || !canKill(current, context())) {
    throw new Error('Esse processo mudou ou já terminou. Atualize a lista.')
  }
  await history.track(`Encerrou ${current.name}`, async () => process.kill(pid, 'SIGTERM'), { measure: true })
}

async function overview() {
  const [mem, swp, dsk, therm, procs, items, battery] = await Promise.all([memory(), swap(), disk(), thermal(), readProcesses(), startup.list(), power.battery()])
  const top = procs.slice(0, 8).map((item) => ({ ...item, killable: canKill(item, context()) }))
  remember(top)
  const data = {
    chip: os.cpus()[0]?.model ?? 'Mac',
    macos: process.getSystemVersion(),
    cpu: screenCpu(),
    memory: mem,
    swap: swp,
    disk: dsk,
    thermal: therm,
    uptime: os.uptime(),
    startup: items.filter((item) => item.enabled).length,
    battery,
    processes: top,
  }
  return { ...data, score: score(data) }
}

// Histórico para os gráficos: uma amostra a cada 30 s, só com o app aberto, por 7 dias.
let samples = null
async function sample() {
  samples ??= await store.read('metrics.json', [])
  const [mem, swp, dsk] = await Promise.all([memory(), swap(), disk()])
  const now = Date.now()
  samples.push({ time: now, cpu: sampleCpu(), memory: Math.round((mem.used / mem.total) * 100), swap: swp.used, disk: Math.round((dsk.used / dsk.total) * 100) })
  samples = samples.filter((item) => now - item.time < 7 * 86400000)
  await store.write('metrics.json', samples)
}

async function metrics() {
  if (!samples?.length) await sample()
  return samples
}

function startSampling() {
  setInterval(() => sample().catch(console.error), 30000)
}

module.exports = { overview, kill, metrics, startSampling, readProcesses, remember, context, memory, swap, disk }
