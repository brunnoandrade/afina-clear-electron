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
  'tweaks.list': [{ id: 'hidden', group: 'Finder', label: 'Mostrar arquivos ocultos', enabled: false }],
  'games.list': [],
  'games.apps': [],
}

const channels = [
  ...Object.keys(data),
  'system.kill', 'performance.quit', 'performance.setService', 'startup.set', 'startup.loginItems', 'storage.reveal', 'storage.trash',
  'dev.run', 'apps.uninstall', 'projects.addFolder', 'projects.removeFolder', 'projects.stop', 'tweaks.set',
  'games.add', 'games.update', 'games.remove', 'games.play', 'games.restore',
]

module.exports = Object.fromEntries(
  channels.map((channel) => [
    channel,
    [
      async (...args) => {
        calls.push({ channel, args })
        return structuredClone(data[channel] ?? null)
      },
    ],
  ]),
)
