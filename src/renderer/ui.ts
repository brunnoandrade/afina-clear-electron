// Utilitários compartilhados. Cada arquivo em views/ registra uma aba.
const main = document.getElementById('main')
const toastBox = document.getElementById('toast')
const views: Record<string, any> = {}
const ORDER = ['overview', 'performance', 'power', 'docker', 'internet', 'startup', 'charts', 'cleanup', 'duplicates', 'projects', 'storage', 'apps', 'updates', 'maintenance', 'tweaks', 'games', 'report']
const call = (channel: string, ...args: any[]) => window.afina.invoke(channel, ...args)
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

// Nomes de arquivos e apps entram sempre como texto, nunca como HTML.
function h(tag: string, props: any = {}, ...children: any[]): any {
  const element = Object.assign(document.createElement(tag), props)
  element.append(...children.flat(Infinity).filter((child) => child !== null && child !== undefined && child !== false))
  return element
}

function s(tag: string, attributes: any = {}, ...children: any[]): any {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value))
  element.append(...children.flat(Infinity))
  return element
}

function bytes(value: number) {
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const index = value > 0 ? Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1) : 0
  return `${(value / 1024 ** index).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} ${units[index]}`
}

let toastTimer
function toast(message: string) {
  toastBox.textContent = message
  toastBox.hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (toastBox.hidden = true), 6000)
}

const fail = (error: Error) => toast(error.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''))

// Desabilita o botão enquanto a ação roda e mostra qualquer erro.
function button(label: string, onClick: (event?: any) => any, className = ''): any {
  const element = h('button', { className, textContent: label })
  element.addEventListener('click', async () => {
    element.disabled = true
    try {
      await onClick(element)
    } catch (error) {
      fail(error)
    } finally {
      element.disabled = false
    }
  })
  return element
}

const LEVELS = { safe: 'Seguro', care: 'Cuidado', view: 'Só ver' }
const tag = (level: string) => h('span', { className: `tag ${level}`, textContent: LEVELS[level] })

const card = (...rows: any[]) => h('div', { className: 'card' }, rows)
const row = (...children: any[]) => h('div', { className: 'row' }, children)
const info = (title: string, detail?: any, tip?: string) =>
  h('div', { className: 'grow', title: tip ?? '' }, h('strong', { textContent: title }), detail && h('p', { className: 'muted', textContent: detail }))
const empty = (text: string) => h('p', { className: 'muted', textContent: text })

function header(title: string, subtitle?: string, ...actions: any[]) {
  const index = String(ORDER.indexOf(current) + 1).padStart(2, '0')
  return h(
    'div',
    { className: 'head' },
    h('div', {}, h('p', { className: 'eyebrow', textContent: `// ${index} - afina clear` }), h('h2', { textContent: title }), h('p', { className: 'muted', textContent: subtitle })),
    h('div', { className: 'actions' }, actions),
  )
}

// Lista com seleção e envio para o Lixo, usada por Limpeza, Disco e Apps.
function picker(label: string, onTrash: (paths: string[]) => any): any {
  const selected = new Map()
  const total = h('span', { className: 'muted' })
  const action = button(
    label,
    async () => {
      const size = [...selected.values()].reduce((sum, value) => sum + value, 0)
      if (!confirm(`Mover ${selected.size} itens (${bytes(size)}) para o Lixo?\n\nFeche os apps relacionados antes.`)) return
      const { moved, failed } = await onTrash([...selected.keys()])
      toast(`${moved} itens no Lixo.${failed.length ? ` Não movi: ${failed.join(', ')}.` : ''} O espaço é liberado ao esvaziar o Lixo.`)
      selected.clear()
      refresh()
    },
    'danger',
  )
  function refresh() {
    const size = [...selected.values()].reduce((sum, value) => sum + value, 0)
    total.textContent = selected.size ? `${selected.size} selecionados, ${bytes(size)}` : ''
    action.hidden = selected.size === 0
  }
  const box = (path, size, checked = false) => {
    if (checked) selected.set(path, size)
    refresh()
    return h('input', {
      type: 'checkbox',
      checked,
      ariaLabel: path,
      onchange: (event) => {
        if (event.target.checked) selected.set(path, size)
        else selected.delete(path)
        refresh()
      },
    })
  }
  refresh()
  return { box, bar: h('div', { className: 'toolbar' }, action, total), clear: () => (selected.clear(), refresh()) }
}

let current = 'overview'
let generation = 0
async function render() {
  const mine = ++generation
  // Uma tela lenta não pode sobrescrever outra aberta depois.
  const show = (...nodes) => {
    if (mine === generation) main.replaceChildren(...nodes.flat(Infinity).filter(Boolean))
  }
  try {
    await views[current].render(show)
  } catch (error) {
    show(empty('Não foi possível carregar esta tela.'))
    fail(error)
  }
}

function go(name) {
  current = name
  for (const item of document.querySelectorAll('nav button')) item.toggleAttribute('aria-current', (item as HTMLElement).dataset.view === name)
  main.replaceChildren(empty('Carregando...'))
  main.scrollTop = 0
  return render()
}
