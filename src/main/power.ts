// system também importa este módulo: carregar só quando precisa evita o ciclo.
const system = { readProcesses: () => require('./system').readProcesses(), remember: (items) => require('./system').remember(items), context: () => require('./system').context() }
import * as history from './history'
import { run, runPartial, runAsAdmin } from './run'
import { canKill } from '../core/guard'
import * as x from '../core/extras'
let cache = { time: 0, value: null }

// A leitura do system_profiler leva cerca de 1 s: guarda por 5 minutos.
async function battery() {
  if (Date.now() - cache.time < 300000) return cache.value
  let value = null
  try {
    value = x.parseBattery(JSON.parse(await runPartial('/usr/sbin/system_profiler', ['-json', 'SPPowerDataType'])))
  } catch {
    // Mac de mesa ou saída diferente: sem bloco de bateria.
  }
  cache = { time: Date.now(), value }
  return value
}

async function info() {
  const [bat, settings, batt] = await Promise.all([battery(), run('/usr/bin/pmset', ['-g']), run('/usr/bin/pmset', ['-g', 'batt'])])
  return { battery: bat, advice: x.batteryAdvice(bat), lowPower: x.parseLowPower(settings), plugged: x.parsePlugged(batt) }
}

async function setLowPower(on) {
  // Só 0 ou 1 chegam ao comando.
  await history.track(`Modo de baixo consumo ${on ? 'ligado' : 'desligado'}`, () => runAsAdmin(`/usr/bin/pmset -a lowpowermode ${on ? 1 : 0}`))
}

async function energy() {
  const [output, processes] = await Promise.all([
    run('/usr/bin/top', ['-l', '2', '-s', '2', '-o', 'power', '-n', '12', '-stats', 'pid,command,power'], { timeout: 30000 }),
    system.readProcesses(),
  ])
  system.remember(processes)
  const context = system.context()
  return x.parseTopPower(output).slice(0, 10).map((item) => {
    const current = processes.find((other) => other.pid === item.pid)
    // O top corta o nome em 16 letras; o nome completo vem do ps.
    return { ...item, name: current?.name ?? item.name, killable: Boolean(current) && canKill(current, context) }
  })
}

export { battery, info, setLowPower, energy }