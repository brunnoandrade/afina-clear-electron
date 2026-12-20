// Funções puras: recebem a saída de um comando e devolvem dados. Testadas com node:test.
const path = require('node:path')

function parsePs(output) {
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

function parseVmStat(output) {
  const pageSize = Number(output.match(/page size of (\d+)/)?.[1] ?? 16384)
  const pages = (label) => Number(output.match(new RegExp(`${label}:\\s+(\\d+)`))?.[1] ?? 0)
  return (
    (pages('Anonymous pages') - pages('Pages purgeable') + pages('Pages wired down') + pages('Pages occupied by compressor')) *
    pageSize
  )
}

// vm.swapusage: total = 4096.00M  used = 2438.81M  free = 1657.19M
function parseSwap(output) {
  const value = (name) => {
    const match = output.match(new RegExp(`${name} = ([\\d.,]+)([KMG])`))
    if (!match) return 0
    return Math.round(Number(match[1].replace(',', '.')) * { K: 1024, M: 1024 ** 2, G: 1024 ** 3 }[match[2]])
  }
  return { total: value('total'), used: value('used') }
}

const parseDu = (output) => Number(output.split('\t')[0] || 0) * 1024

// Formato -F do lsof: uma informação por linha, prefixada pela letra do campo.
function parseLsof(output) {
  const processes = []
  for (const line of output.split('\n')) {
    if (line[0] === 'p') processes.push({ pid: Number(line.slice(1)), files: [] })
    else if (line[0] === 'c') processes.at(-1).name = line.slice(1)
    else if (line[0] === 'n') processes.at(-1).files.push(line.slice(1))
  }
  return processes
}

// Soma os processos auxiliares ao app principal (o .app mais externo do caminho).
function groupByApp(processes) {
  const groups = new Map()
  for (const item of processes) {
    const app = item.command.match(/^(.*?\/([^/]+)\.app)\//)
    const key = app ? app[1] : item.command
    const group = groups.get(key) ?? { key, name: app ? app[2] : item.name, app: app ? app[1] : null, memory: 0, cpu: 0, pids: [] }
    group.memory += item.memory
    group.cpu += item.cpu
    group.pids.push(item.pid)
    groups.set(key, group)
  }
  return [...groups.values()].sort((a, b) => b.memory - a.memory)
}

module.exports = { parsePs, parseVmStat, parseSwap, parseDu, parseLsof, groupByApp }
