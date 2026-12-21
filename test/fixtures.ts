// Respostas falsas para todos os canais. Cada chamada fica registrada para os testes.
const GB = 1024 ** 3
const calls = []
globalThis.afinaCalls = calls

const now = Date.now()
const project = (name, days, extra = {}) => ({
  path: `/fake/${name}`,
  name,
  location: '~/fake',
  artifacts: [{ name: 'node_modules', path: `/fake/${name}/node_modules`, size: GB }],
  size: GB,
  modified: now - days * 86400000,
  locked: true,
  dirty: false,
  noRemote: false,
  processes: [],
  ...extra,
})

const data = {
  'theme.get': { mode: 'system', dark: true },
  'system.overview': {
    chip: 'Apple M1 Pro',
    macos: '26.0',
    cpu: 30,
    memory: { total: 16 * GB, used: 13 * GB },
    swap: { total: 4 * GB, used: 2 * GB },
    disk: { total: 1000 * GB, used: 830 * GB },
    thermal: { throttled: false, limit: 100 },
    uptime: 9 * 86400,
    startup: 8,
    score: { value: 62, issues: [{ points: 15, title: 'Swap de 2,0 GB', advice: 'Feche apps pesados.', view: 'performance' }] },
    processes: [{ pid: 10, name: 'ExemploApp', command: '/Applications/ExemploApp.app/x', memory: GB, cpu: 12.5, killable: true }],
  },
  'system.metrics': Array.from({ length: 40 }, (_, i) => ({ time: now - (40 - i) * 30000, cpu: 20 + ((i * 7) % 40), memory: 70 + (i % 10), swap: GB + i * 1e7, disk: 83 })),
  'system.history': [{ time: now, label: 'Fechou ExemploApp', before: { memory: 13 * GB, swap: 2 * GB }, after: { memory: 11 * GB, swap: GB } }],
  'performance.memory': [{ key: '/Applications/ExemploApp.app', name: 'ExemploApp', app: '/Applications/ExemploApp.app', memory: 3 * GB, cpu: 5, pids: [10, 11], killable: true }],
  'performance.ports': [{ pid: 20, name: 'node', ports: [3000], killable: true }],
  'performance.services': [{ name: 'mysql', running: true }],
  'network.info': { gateway: '192.168.0.1', device: 'en0', service: 'Wi-Fi', isWifi: true, wifi: { band: '2.4', channel: '6', width: '20', standard: '802.11n', rate: 144, signal: -70, noise: -90, snr: 20 }, dns: ['1.1.1.1'], manualDns: true, speeds: [] },
  'network.ping': { gateway: { avg: 4, jitter: 1, loss: 0, max: 6 }, cloudflare: { avg: 25, jitter: 3, loss: 0, max: 30 }, google: { avg: 27, jitter: 3, loss: 0, max: 31 } },
  'network.speed': { result: { time: now, down: 300, up: 40, rtt: 30, rpm: 80 }, speeds: [{ time: now, down: 300, up: 40, rtt: 30, rpm: 80 }] },
  'network.dns': [{ name: 'Cloudflare', server: '1.1.1.1', current: false, median: 10, failed: 0 }, { name: 'Atual (9.9.9.9)', server: '9.9.9.9', current: true, median: 40, failed: 0 }],
  'network.usage': [{ name: 'firefox', pid: 40, down: 5 * 1024 * 1024, up: 1000, killable: true }],
  'network.diagnose': [{ level: 'care', title: 'Wi-Fi na faixa de 2,4 GHz', advice: 'Use 5 GHz.' }],
  'power.info': { battery: { cycles: 1110, capacity: 78, condition: 'Verificar', charge: 80, charging: false }, advice: ['A bateria guarda 78% da capacidade original.'], lowPower: false, plugged: true },
  'power.energy': [{ pid: 50, name: 'ExemploApp', power: 55, killable: true }],
  'alerts.get': { enabled: false, memory: 90, swap: 4, diskFree: 10 },
  'alerts.set': { enabled: true, memory: 90, swap: 4, diskFree: 10 },
  'docker.status': { installed: true, running: true, containers: [{ id: 'abc123abc123', name: 'banco', image: 'postgres:17', status: 'Up 1 hour', ports: '5432', cpu: 0.5, memory: 200 * 1024 ** 2 }] },
  'docker.stopAll': 1,
  'browsers.list': [{ id: 'chrome', name: 'Google Chrome', size: 3 * GB, path: '/fake/chrome', running: false }, { id: 'firefox', name: 'Firefox', size: GB, path: '/fake/ff', running: true }],
  'browsers.clean': { moved: 1, failed: [] },
  'duplicates.scan': { groups: [{ size: 10 * 1024 ** 2, files: [{ path: '/fake/Downloads/a.zip', name: '~/Downloads/a.zip', mtime: now, removable: true }, { path: '/fake/Docs/a.zip', name: '~/Documents/a.zip', mtime: now - 1000, removable: false }] }], wasted: 10 * 1024 ** 2, truncated: false },
  'duplicates.clean': { moved: 1, failed: [] },
  'updates.check': { macos: [{ label: 'x', title: 'macOS Exemplo', version: '99', size: GB, restart: true }], brew: [{ name: 'git', kind: 'formula', installed: '2.1', current: '2.2' }], npm: [], hasBrew: true },
  'report.save': '/fake/relatorio.md',
  'startup.btm': [{ name: 'Spotify', developer: 'Spotify AB', type: 'app', identifier: 'com.spotify', active: true, blocked: false }],
  'tweaks.restoreAll': 1,
  'startup.list': [{ id: 'user:exemplo', label: 'com.exemplo.agente', where: 'Seu usuário', program: '/x', memory: 0, enabled: true, note: '' }],
  'cleanup.scan': [{ id: 'caches', label: 'Caches de apps', level: 'care', effect: 'Recria depois.', items: [{ path: '/fake/cache', name: 'com.exemplo', size: GB }] }],
  'cleanup.trash': { moved: 1, failed: [] },
  'storage.scan': { folders: [{ path: '/fake/dir', name: '~/Downloads', size: 10 * GB }], files: [{ path: '/fake/v.zip', name: '~/Downloads/v.zip', size: GB, opened: now - 90 * 86400000, removable: true }] },
  'dev.list': { usage: '', simulators: 7 * GB, tools: [{ id: 'brew', label: 'Versões antigas do Homebrew', effect: 'Remove downloads antigos.' }] },
  'apps.list': [{ path: '/Applications/ExemploApp.app', id: 'com.exemplo.app', name: 'ExemploApp', size: GB }],
  'apps.inspect': { name: 'ExemploApp', files: [{ path: '/Applications/ExemploApp.app', size: GB, label: 'O aplicativo' }] },
  'projects.folders': [],
  'projects.scan': [project('antigo', 400), project('recente', 1), project('rodando', 500, { processes: [{ pid: 30, name: 'node' }] })],
  'projects.clean': { moved: 1, failed: [], busy: [] },
  'maintenance.list': [{ id: 'trash', label: 'Esvaziar o Lixo', description: 'Apaga de vez.', warning: true }],
  'maintenance.run': 'ok',
  'tweaks.list': [{ id: 'hidden', group: 'Finder', label: 'Mostrar arquivos ocultos', enabled: true, changed: true }],
  'games.list': [],
  'games.apps': [],
}

const channels = [
  ...Object.keys(data),
  'system.kill', 'performance.quit', 'performance.setService', 'startup.set', 'startup.loginItems', 'storage.reveal', 'storage.trash',
  'dev.run', 'network.setDns', 'network.restartWifi', 'power.setLowPower', 'alerts.test', 'docker.stop', 'docker.quit', 'docker.open', 'duplicates.reveal', 'updates.brew', 'updates.npm', 'updates.macos', 'apps.uninstall', 'projects.addFolder', 'projects.removeFolder', 'projects.stop', 'tweaks.set',
  'theme.set', 'permissions.open', 'games.add', 'games.update', 'games.remove', 'games.play', 'games.restore',
]

export default Object.fromEntries(
  channels.map((channel) => [
    channel,
    [
      async (...args) => {
        calls.push({ channel, args })
        // Os testes podem atrasar um canal ou fingir que o macOS bloqueou a permissão.
        await new Promise((resolve) => setTimeout(resolve, globalThis.afinaDelay?.[channel] ?? 0))
        if (globalThis.afinaBlocked?.has(channel)) throw new Error('Operation not permitted')
        if (channel === 'theme.set') return { mode: args[0], dark: args[0] !== 'light' }
        return structuredClone(data[channel] ?? null)
      },
    ],
  ]),
)
