// Abas persistentes: cada uma mantém o seu painel e as suas tarefas rodando mesmo
// quando você está em outra. Daqui saem o progresso, as esperas por permissão e o "atualizar tudo".
const STALE_MS = 60_000

const LABELS: Record<string, string> = {
  'system.overview': 'Lendo saúde, memória e processos',
  'system.metrics': 'Lendo o histórico de uso',
  'system.history': 'Lendo o histórico de ações',
  'performance.memory': 'Somando a memória por app',
  'performance.ports': 'Procurando portas abertas',
  'performance.services': 'Lendo os serviços',
  'network.info': 'Lendo a conexão',
  'network.ping': 'Medindo a latência',
  'network.speed': 'Testando a velocidade',
  'network.dns': 'Comparando servidores DNS',
  'network.usage': 'Medindo o tráfego por app',
  'network.diagnose': 'Montando o diagnóstico',
  'power.info': 'Lendo a bateria',
  'power.energy': 'Medindo o consumo por app',
  'alerts.get': 'Lendo os alertas',
  'docker.status': 'Consultando o Docker',
  'browsers.list': 'Medindo os caches dos navegadores',
  'duplicates.scan': 'Procurando arquivos duplicados',
  'updates.check': 'Procurando atualizações',
  'startup.list': 'Lendo os itens de inicialização',
  'startup.btm': 'Lendo os itens de login',
  'cleanup.scan': 'Medindo caches e registros',
  'storage.scan': 'Medindo o disco',
  'dev.list': 'Procurando ferramentas de desenvolvimento',
  'apps.list': 'Medindo os apps instalados',
  'apps.inspect': 'Inspecionando o app',
  'projects.folders': 'Lendo as pastas de projetos',
  'projects.scan': 'Procurando projetos',
  'maintenance.list': 'Lendo as tarefas de manutenção',
  'tweaks.list': 'Lendo os ajustes',
  'games.list': 'Lendo os perfis de jogo',
  'games.apps': 'Lendo os apps abertos',
}

// Quanto cada comando costuma levar, em segundos, para a barra andar mesmo sem andamento real.
const TYPICAL: Record<string, number> = { 'duplicates.scan': 60, 'storage.scan': 40, 'cleanup.scan': 30, 'projects.scan': 30, 'apps.list': 20, 'updates.check': 45, 'network.speed': 25, 'network.dns': 10, 'power.info': 6, 'network.usage': 5 }

// Comandos que mexem em pastas protegidas: se demorarem, pode ser o aviso de permissão do macOS.
const PROTECTED_AREAS = new Set(['cleanup.scan', 'duplicates.scan', 'storage.scan', 'projects.scan', 'apps.list', 'apps.inspect', 'dev.list', 'browsers.list', 'updates.check'])

const PERMISSIONS: Record<string, { title: string; how: string }> = {
  files: { title: 'O macOS bloqueou o acesso a arquivos', how: 'Em Ajustes do Sistema > Privacidade e Segurança > Acesso Total ao Disco, ligue o Afina Clear.' },
  automation: { title: 'O macOS bloqueou o controle de outro app', how: 'Em Ajustes do Sistema > Privacidade e Segurança > Automação, ligue o Afina Clear.' },
}

type Task = { id: number; channel: string; label: string; fraction: number; reported: boolean; started: number; signal: number; waiting: string | null; blocked: null | { kind: string; message: string; retry: () => void; cancel: () => void } }
type Tab = {
  name: string
  pane: HTMLElement
  bar: HTMLElement
  notice: HTMLElement
  stamp: HTMLElement
  content: HTMLElement
  status: 'idle' | 'loading' | 'done' | 'error'
  gen: number
  tasks: Map<number, Task>
  issued: number
  finished: number
  expected: number
  updatedAt: number
  hints: Set<string>
  running: Promise<void> | null
  hasContent: boolean
  unseen: boolean
  failed: boolean
  scroll: number
  noticeKey: string
}

let current = 'overview'
let sequence = 0
const tabs: Record<string, Tab> = {}
const owner = new Map<number, Tab>()
const refreshAllState = { running: false, done: 0, total: 0 }

function tabFor(name: string): Tab {
  if (tabs[name]) return tabs[name]
  const bar = h('div', { className: 'loadbar' }, h('div', { className: 'pbar' }, h('i')), h('p', { className: 'status' }))
  const notice = h('div', { className: 'notice', hidden: true })
  const stamp = h('p', { className: 'stamp muted' })
  const content = h('div', { className: 'content' })
  const pane = h('section', { className: 'pane', hidden: true }, bar, notice, content, stamp)
  pane.dataset.view = name
  document.getElementById('main').append(pane)
  const tab: Tab = { name, pane, bar, notice, stamp, content, status: 'idle', gen: 0, tasks: new Map(), issued: 0, finished: 0, expected: 1, updatedAt: 0, hints: new Set(), running: null, hasContent: false, unseen: false, failed: false, scroll: 0, noticeKey: '' }
  content.append(skeleton())
  tabs[name] = tab
  return tab
}

const skeleton = () => h('div', { className: 'skeleton' }, h('i'), h('i'), h('i'))

const cleanMessage = (message: string) => message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '').replace(/^CANCEL:/, '')

// Todas as chamadas da tela passam por aqui: contam para a aba que as pediu.
function callFor(tab: Tab | null, channel: string, args: any[]): Promise<any> {
  const id = ++sequence
  if (!tab) return window.afina.invoke(channel, ...args)
  if (tab.tasks.size === 0 && tab.status !== 'loading') {
    tab.issued = 0
    tab.finished = 0
  }
  const task: Task = { id, channel, label: LABELS[channel] ?? 'Trabalhando', fraction: 0, reported: false, started: Date.now(), signal: Date.now(), waiting: null, blocked: null }
  tab.tasks.set(id, task)
  tab.issued++
  owner.set(id, tab)
  paint(tab)

  const settle = (failed: boolean) => {
    tab.tasks.delete(id)
    owner.delete(id)
    if (!failed) tab.finished++
    paint(tab)
  }
  return new Promise((resolve, reject) => {
    const attempt = () => {
      task.blocked = null
      task.signal = Date.now()
      window.afina.track(id, channel, args).then(
        (value) => (settle(false), resolve(value)),
        (error) => {
          const message = cleanMessage(String(error?.message ?? error))
          const permission = /^PERM:(\w+):/.exec(message)
          if (permission) {
            // Não falha: espera a permissão e continua de onde parou.
            task.blocked = {
              kind: permission[1],
              message: message.replace(/^PERM:\w+:/, ''),
              retry: attempt,
              cancel: () => (settle(true), reject(new Error('Etapa cancelada: faltou permissão do macOS.'))),
            }
            paint(tab)
            return
          }
          settle(true)
          reject(new Error(message))
        },
      )
    }
    attempt()
  })
}

// Chamada feita por um clique: pertence à aba que está aberta.
const call = (channel: string, ...args: any[]) => callFor(tabs[current] ?? null, channel, args)

window.afina.onProgress((message) => {
  const tab = owner.get(message.id)
  const task = tab?.tasks.get(message.id)
  if (!tab || !task) return
  task.signal = Date.now()
  if (message.type === 'progress') {
    task.fraction = message.fraction
    task.reported = true
    if (message.label) task.label = message.label
  } else if (message.type === 'waiting') {
    task.waiting = message.reason
  } else if (message.type === 'hint') {
    tab.hints.add(message.kind)
  }
  paint(tab)
})

function estimate(task: Task) {
  if (task.reported) return task.fraction
  const typical = (TYPICAL[task.channel] ?? 3) * 1000
  return Math.min(0.9, 1 - Math.exp(-(Date.now() - task.started) / typical))
}

const busy = (tab: Tab) => tab.status === 'loading' || tab.tasks.size > 0

function fraction(tab: Tab) {
  if (!busy(tab)) return 1
  const total = Math.max(tab.issued, tab.status === 'loading' ? tab.expected : 0, 1)
  let partial = 0
  for (const task of tab.tasks.values()) partial += estimate(task)
  return Math.min(0.97, (tab.finished + partial) / total)
}

function describe(tab: Tab) {
  const tasks = [...tab.tasks.values()]
  const waiting = tasks.find((task) => task.waiting)
  if (waiting) return `${waiting.waiting}. Continuo assim que você responder.`
  const blocked = tasks.find((task) => task.blocked)
  if (blocked) return 'Pausado: falta uma permissão do macOS. Libere e eu continuo sozinho.'
  const lead = tasks.sort((a, b) => b.fraction - a.fraction)[0]
  const step = Math.min(tab.finished + 1, Math.max(tab.issued, tab.status === 'loading' ? tab.expected : 0))
  const total = Math.max(tab.issued, tab.status === 'loading' ? tab.expected : 0)
  const percent = `${Math.round(fraction(tab) * 100)}%`
  if (!lead) return `Montando a tela... ${percent}`
  const slow = Date.now() - lead.signal > 8000
  const where = total > 1 ? `etapa ${step} de ${total} · ` : ''
  const hint = slow && PROTECTED_AREAS.has(lead.channel) ? ' Demorando: se o macOS pediu permissão para acessar pastas, responda ao aviso. Continuo sozinho depois.' : slow ? ' Ainda trabalhando...' : ''
  return `${where}${lead.label} · ${percent}.${hint}`
}

function paintNotice(tab: Tab) {
  const blocked = [...tab.tasks.values()].find((task) => task.blocked)
  const hint = [...tab.hints][0]
  const key = blocked ? `b:${blocked.id}:${blocked.blocked.kind}` : hint ? `h:${hint}` : ''
  if (key === tab.noticeKey) return
  tab.noticeKey = key
  tab.notice.replaceChildren()
  tab.notice.hidden = !key
  if (!key) return
  const kind = blocked?.blocked.kind ?? hint
  const info = PERMISSIONS[kind] ?? PERMISSIONS.files
  const open = button('Abrir Ajustes', () => window.afina.invoke('permissions.open', kind), 'primary')
  if (blocked) {
    tab.notice.append(
      h('div', { className: 'grow' }, h('strong', { textContent: info.title }), h('p', { className: 'muted', textContent: `${info.how} Quando você voltar para o app, a análise continua de onde parou.` })),
      open,
      button('Continuar agora', () => blocked.blocked.retry()),
      button('Cancelar', () => blocked.blocked.cancel(), 'danger'),
    )
  } else {
    tab.notice.append(
      h('div', { className: 'grow' }, h('strong', { textContent: 'Resultado incompleto' }), h('p', { className: 'muted', textContent: `Algumas pastas protegidas ficaram de fora. ${info.how}` })),
      open,
      button('Analisar de novo', () => load(tab.name)),
    )
  }
}

function paint(tab: Tab) {
  const isBusy = busy(tab)
  const value = fraction(tab)
  const blocked = [...tab.tasks.values()].some((task) => task.blocked)
  const state = blocked ? 'blocked' : isBusy ? 'loading' : tab.failed ? 'error' : tab.unseen ? 'new' : 'idle'
  tab.pane.dataset.state = state
  tab.bar.style.setProperty('--p', String(value))
  tab.bar.querySelector('.status').textContent = isBusy ? describe(tab) : ''
  tab.stamp.textContent = tab.updatedAt ? `Atualizado às ${new Date(tab.updatedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : ''
  paintNotice(tab)
  const item = document.querySelector<HTMLElement>(`nav button[data-view="${tab.name}"]`)
  if (item) {
    item.dataset.state = state
    item.style.setProperty('--p', String(value))
    item.title = isBusy ? describe(tab) : tab.failed ? 'A última tentativa falhou' : tab.unseen ? 'Atualizada em segundo plano' : ''
  }
}

// A tela de cada aba escreve no próprio painel, esteja ele visível ou não.
function load(name: string): Promise<void> {
  const tab = tabFor(name)
  if (tab.running) return tab.running
  const view = views[name]
  const gen = ++tab.gen
  tab.status = 'loading'
  tab.failed = false
  tab.issued = 0
  tab.finished = 0
  tab.hints.clear()
  tab.expected = view.steps ?? 1
  const index = String(ORDER.indexOf(name) + 1).padStart(2, '0')
  const show = (...nodes: any[]) => {
    if (gen !== tab.gen) return
    tab.content.replaceChildren(...nodes.flat(Infinity).filter(Boolean))
    const eyebrow = tab.content.querySelector('.eyebrow')
    if (eyebrow) eyebrow.textContent = `// ${index} - afina clear`
    tab.hasContent = true
  }
  const context = { call: (channel: string, ...args: any[]) => callFor(tab, channel, args), render: () => load(name) }
  paint(tab)
  tab.running = (async () => {
    try {
      await view.render(show, context)
      tab.updatedAt = Date.now()
    } catch (error) {
      tab.failed = true
      if (!tab.hasContent) show(empty('Não foi possível carregar esta tela.'), button('Tentar de novo', () => load(name), 'primary'))
      fail(error)
    } finally {
      tab.status = 'done'
      tab.running = null
      tab.unseen = name !== current && !tab.failed
      paint(tab)
    }
  })()
  return tab.running
}

function go(name: string) {
  const previous = tabs[current]
  if (previous) previous.scroll = document.getElementById('main').scrollTop
  current = name
  for (const item of document.querySelectorAll('nav button[data-view]')) item.toggleAttribute('aria-current', (item as HTMLElement).dataset.view === name)
  const tab = tabFor(name)
  for (const other of Object.values(tabs)) other.pane.hidden = other !== tab
  tab.unseen = false
  document.getElementById('main').scrollTop = tab.scroll
  paint(tab)
  if (tab.status === 'idle' || (!busy(tab) && Date.now() - tab.updatedAt > STALE_MS)) return load(name)
  return tab.running ?? Promise.resolve()
}

// Atualiza o que a aba atual mostra (os botões "Atualizar" das telas usam isto).
const render = () => load(current)

// Roda a análise pesada da aba (quando ela tem) e depois remonta a tela.
async function scanTab(name: string) {
  const tab = tabFor(name)
  if (busy(tab)) return tab.running
  await views[name].scan({ call: (channel: string, ...args: any[]) => callFor(tab, channel, args) })
  tab.updatedAt = Date.now()
  return load(name)
}

async function refreshAll(heavy: boolean) {
  if (refreshAllState.running) return
  const names = ORDER.filter((name) => views[name])
  Object.assign(refreshAllState, { running: true, done: 0, total: names.length })
  paintRefreshAll()
  let next = 0
  // Duas de cada vez: o Mac continua usável enquanto atualiza.
  await Promise.all(
    Array.from({ length: 2 }, async () => {
      while (next < names.length) {
        const name = names[next++]
        // Uma aba esperando permissão não segura as outras: conta como pausada e segue.
        const work = heavy && views[name].scan ? scanTab(name) : load(name)
        await untilSettledOrBlocked(tabFor(name), work)
        refreshAllState.done++
        paintRefreshAll()
      }
    }),
  )
  refreshAllState.running = false
  paintRefreshAll()
  const waiting = Object.values(tabs).filter((tab) => [...tab.tasks.values()].some((task) => task.blocked)).length
  toast(waiting ? `Atualizado, mas ${waiting} aba(s) esperam uma permissão do macOS. Libere e elas continuam.` : heavy ? 'Tudo atualizado, incluindo as análises pesadas.' : 'Tudo atualizado.')
}

const untilSettledOrBlocked = (tab: Tab, work: Promise<any>) =>
  new Promise<void>((resolve) => {
    let finished = false
    const end = () => ((finished = true), resolve())
    work.then(end, end)
    const timer = setInterval(() => {
      if (finished || [...tab.tasks.values()].some((task) => task.blocked)) (clearInterval(timer), resolve())
    }, 300)
  })

function paintRefreshAll() {
  const box = document.querySelector<HTMLElement>('.refreshall')
  if (!box) return
  const { running, done, total } = refreshAllState
  box.dataset.running = String(running)
  box.style.setProperty('--p', String(total ? done / total : 0))
  box.querySelector('button').textContent = running ? `Atualizando ${done}/${total}...` : 'Atualizar tudo'
  box.querySelector('button').disabled = running
}

// Repinta as abas ocupadas: a barra anda mesmo quando o comando não informa andamento.
setInterval(() => {
  for (const tab of Object.values(tabs)) if (busy(tab)) paint(tab)
}, 400)

// Voltar dos Ajustes do Sistema retoma as etapas que estavam esperando permissão.
window.addEventListener('focus', () => {
  for (const tab of Object.values(tabs)) for (const task of tab.tasks.values()) task.blocked?.retry()
})
