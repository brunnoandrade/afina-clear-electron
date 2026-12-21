import * as system from './system'
import * as history from './history'
import { run, runPartial, which } from './run'
import { groupByApp, parseLsof } from '../core/parsers'
import { canKill } from '../core/guard'
let apps = new Map()

async function memoryByApp() {
  const processes = await system.readProcesses()
  system.remember(processes)
  const context = system.context()
  const groups = groupByApp(processes)
    .slice(0, 15)
    .map((group) => {
      const members = processes.filter((item) => group.pids.includes(item.pid))
      return { ...group, killable: members.every((item) => canKill(item, context)) }
    })
  apps = new Map(groups.filter((group) => group.killable).map((group) => [group.key, group]))
  return groups
}

// Apps recebem um pedido de saída (como Cmd+Q); o resto, um SIGTERM.
async function quitApp(key) {
  const group = apps.get(key)
  if (!group) throw new Error('Atualize a lista')
  if (!group.app) return system.kill(group.pids[0])
  await history.track(
    `Fechou ${group.name}`,
    () => run('/usr/bin/osascript', ['-e', 'on run argv', '-e', 'tell application (item 1 of argv) to quit', '-e', 'end run', group.app]),
    { measure: true },
  )
}

async function ports() {
  const output = await runPartial('/usr/sbin/lsof', ['-nP', '-iTCP', '-sTCP:LISTEN', '-Fpcn'])
  const processes = await system.readProcesses()
  system.remember(processes)
  const context = system.context()
  return parseLsof(output)
    .map((item) => {
      const current = processes.find((other) => other.pid === item.pid)
      return {
        pid: item.pid,
        name: current?.name ?? item.name,
        ports: [...new Set(item.files.map((file: string) => Number(file.split(':').pop())))].filter(Boolean).sort((a: number, b: number) => a - b),
        killable: Boolean(current) && canKill(current, context),
      }
    })
    .filter((item) => item.ports.length)
    .sort((a: any, b: any) => a.ports[0] - b.ports[0])
}

let known = new Set()

async function services() {
  const brew = which('brew')
  if (!brew) return []
  const list = JSON.parse(await run(brew, ['services', 'list', '--json']))
  known = new Set(list.map((item) => item.name))
  return list.map((item) => ({ name: item.name, running: item.status === 'started' }))
}

async function setService(name, running) {
  if (!known.has(name)) throw new Error('Serviço desconhecido')
  await history.track(`${running ? 'Iniciou' : 'Parou'} o serviço ${name}`, () => run(which('brew'), ['services', running ? 'start' : 'stop', name]), { measure: true })
}

export { memoryByApp, quitApp, ports, services, setService }