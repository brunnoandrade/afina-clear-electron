import * as history from './history'
import { run, which } from './run'
import * as x from '../core/extras'
let known = new Set<string>()

async function status() {
  const docker = which('docker')
  if (!docker) return { installed: false, running: false, containers: [] }
  try {
    const [list, stats] = await Promise.all([
      run(docker, ['ps', '--format', '{{json .}}'], { timeout: 10000 }),
      run(docker, ['stats', '--no-stream', '--format', '{{json .}}'], { timeout: 20000 }),
    ])
    const usage = new Map<string, any>(x.parseJsonLines(stats).map((item: any) => [item.ID, item]))
    const containers = x.parseJsonLines(list).map((item) => ({
      id: item.ID,
      name: item.Names,
      image: item.Image,
      status: item.Status,
      ports: item.Ports,
      cpu: parseFloat(usage.get(item.ID)?.CPUPerc ?? '0'),
      memory: x.parseDockerMemory(usage.get(item.ID)?.MemUsage),
    }))
    known = new Set(containers.map((item) => item.id))
    return { installed: true, running: true, containers }
  } catch {
    // O Docker Desktop está fechado ou ainda iniciando.
    known = new Set()
    return { installed: true, running: false, containers: [] }
  }
}

async function stop(id: string) {
  if (!known.has(id)) throw new Error('Atualize a lista')
  await history.track(`Parou o contêiner ${id}`, () => run(which('docker'), ['stop', id], { timeout: 60000 }), { measure: true })
}

async function stopAll() {
  const ids: string[] = [...known]
  await history.track(`Parou ${ids.length} contêineres`, () => (ids.length ? run(which('docker')!, ['stop', ...ids], { timeout: 120000 }) : null), { measure: true })
  return ids.length
}

// Fechar o Docker Desktop também para a máquina virtual dele, que é onde a memória fica presa.
const quitDesktop = () =>
  history.track('Fechou o Docker Desktop', () => run('/usr/bin/osascript', ['-e', 'tell application id "com.electron.dockerdesktop" to quit']), { measure: true })

const openDesktop = () => history.track('Abriu o Docker Desktop', () => run('/usr/bin/open', ['-a', 'Docker']))

export { status, stop, stopAll, quitDesktop, openDesktop }