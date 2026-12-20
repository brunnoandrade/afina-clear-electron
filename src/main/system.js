const os = require('node:os')
const path = require('node:path')
const fs = require('node:fs/promises')
const { app } = require('electron')
const { run } = require('./run')

let previousCpu = readCpu()

function readCpu() {
  return os.cpus().reduce(
    (total, { times }) => ({
      idle: total.idle + times.idle,
      all: total.all + times.user + times.nice + times.sys + times.idle + times.irq,
    }),
    { idle: 0, all: 0 },
  )
}

function cpuUsage() {
  const current = readCpu()
  const all = current.all - previousCpu.all
  const idle = current.idle - previousCpu.idle
  previousCpu = current
  return all > 0 ? Math.round((1 - idle / all) * 100) : 0
}

// os.freemem() ignora memória recuperável no macOS, por isso usamos o vm_stat.
async function memory() {
  const output = await run('/usr/bin/vm_stat')
  const pageSize = Number(output.match(/page size of (\d+)/)?.[1] ?? 16384)
  const pages = (label) => Number(output.match(new RegExp(`${label}:\\s+(\\d+)`))?.[1] ?? 0)
  const used =
    (pages('Anonymous pages') -
      pages('Pages purgeable') +
      pages('Pages wired down') +
      pages('Pages occupied by compressor')) *
    pageSize
  return { total: os.totalmem(), used }
}

async function disk() {
  const stats = await fs.statfs('/System/Volumes/Data')
  const total = stats.blocks * stats.bsize
  return { total, used: total - stats.bavail * stats.bsize }
}

async function thermal() {
  const output = await run('/usr/bin/pmset', ['-g', 'therm'])
  const limit = output.match(/CPU_Speed_Limit\s*=\s*(\d+)/)?.[1]
  return { throttled: limit !== undefined && Number(limit) < 100, limit: limit ? Number(limit) : 100 }
}

// Processos da última lista exibida: só eles podem ser encerrados.
let listed = new Map()

async function readProcesses() {
  const output = await run('/bin/ps', ['-Ao', 'pid=,uid=,pcpu=,rss=,comm=', '-r'])
  return output
    .split('\n')
    .map((line) => line.trim().match(/^(\d+)\s+(\d+)\s+([\d.,]+)\s+(\d+)\s+(.+)$/))
    .filter(Boolean)
    .map(([, pid, uid, cpu, rss, command]) => ({
      pid: Number(pid),
      uid: Number(uid),
      cpu: Number(cpu.replace(',', '.')),
      memory: Number(rss) * 1024,
      name: path.basename(command),
      command,
    }))
}

// Fica de fora o que é do sistema, de outro usuário ou do próprio Afina.
function canKill({ pid, uid, command }) {
  const own = new Set([process.pid, ...app.getAppMetrics().map((metric) => metric.pid)])
  return uid === process.getuid() && !own.has(pid) && !/^\/(System|usr\/(libexec|sbin))\//.test(command)
}

async function processes() {
  const top = (await readProcesses()).slice(0, 8).map((item) => ({ ...item, killable: canKill(item) }))
  listed = new Map(top.filter((item) => item.killable).map((item) => [item.pid, item.command]))
  return top
}

async function kill(pid) {
  const current = (await readProcesses()).find((item) => item.pid === pid)
  // O PID pode ter sido reaproveitado por outro processo desde que a lista foi exibida.
  if (!current || listed.get(pid) !== current.command || !canKill(current)) {
    throw new Error('Esse processo mudou ou já terminou. Atualize a lista.')
  }
  process.kill(pid, 'SIGTERM')
}

async function overview() {
  const [mem, dsk, therm, procs] = await Promise.all([memory(), disk(), thermal(), processes()])
  return {
    chip: os.cpus()[0]?.model ?? 'Mac',
    macos: process.getSystemVersion(),
    cpu: cpuUsage(),
    memory: mem,
    disk: dsk,
    thermal: therm,
    processes: procs,
  }
}

module.exports = { overview, kill }
