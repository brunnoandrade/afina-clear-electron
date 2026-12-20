const main = document.getElementById('main')
const toastBox = document.getElementById('toast')

// Nomes de arquivos e apps entram sempre como texto, nunca como HTML.
function h(tag, props = {}, ...children) {
  const element = Object.assign(document.createElement(tag), props)
  element.append(...children.flat().filter((child) => child !== null && child !== false))
  return element
}

function bytes(value) {
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const index = value > 0 ? Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1) : 0
  return `${(value / 1024 ** index).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} ${units[index]}`
}

let toastTimer
function toast(message) {
  toastBox.textContent = message
  toastBox.hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (toastBox.hidden = true), 5000)
}

const fail = (error) => toast(error.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''))

// Desabilita o botão enquanto a ação roda e mostra qualquer erro.
function button(label, onClick, className = '') {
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

function header(title, subtitle, ...actions) {
  return h(
    'div',
    { className: 'head' },
    h('div', {}, h('h2', { textContent: title }), h('p', { className: 'muted', textContent: subtitle })),
    h('div', { className: 'actions' }, actions),
  )
}

const views = {}
let current = 'overview'

views.overview = async (show) => {
  const data = await window.afina.overview()
  const stat = (label, value, percent, detail) =>
    h(
      'div',
      { className: 'card stat' },
      h('span', { className: 'muted', textContent: label }),
      h('strong', { textContent: value }),
      h('progress', { max: 100, value: percent }),
      h('div', { className: 'muted', textContent: detail }),
    )
  const percent = ({ used, total }) => Math.round((used / total) * 100)
  show(
    header('Visão geral', `${data.chip} · macOS ${data.macos}`, button('Atualizar', render)),
    h(
      'div',
      { className: 'stats' },
      stat(
        'Processador',
        `${data.cpu}%`,
        data.cpu,
        data.thermal.throttled ? `Limitado por calor a ${data.thermal.limit}%` : 'Sem limitação térmica registrada',
      ),
      stat('Memória', `${percent(data.memory)}%`, percent(data.memory), `${bytes(data.memory.used)} de ${bytes(data.memory.total)}`),
      stat('Disco', `${percent(data.disk)}%`, percent(data.disk), `${bytes(data.disk.total - data.disk.used)} livres`),
    ),
    h('h3', { textContent: 'Processos que mais usam o processador' }),
    h(
      'div',
      { className: 'card' },
      data.processes.map((item) =>
        h(
          'div',
          { className: 'row' },
          h('span', { className: 'grow', textContent: item.name }),
          h('span', { className: 'num muted', textContent: bytes(item.memory) }),
          h('span', { className: 'num', textContent: `${item.cpu.toLocaleString('pt-BR')}%` }),
          h(
            'span',
            { className: 'kill' },
            item.killable &&
              button('Encerrar', async () => {
                if (!confirm(`Encerrar "${item.name}"?\n\nO que não foi salvo nele pode ser perdido.`)) return
                await window.afina.kill(item.pid)
                await new Promise((resolve) => setTimeout(resolve, 800))
                await render()
                toast(`Pedido de encerramento enviado para ${item.name}.`)
              }),
          ),
        ),
      ),
    ),
  )
}

views.cleanup = async (show) => {
  const selected = new Map()
  const results = h('div')
  const total = h('p', { className: 'muted' })

  const trashButton = button(
    'Mover para o Lixo',
    async () => {
      const size = [...selected.values()].reduce((sum, value) => sum + value, 0)
      if (!confirm(`Mover ${selected.size} itens (${bytes(size)}) para o Lixo?\n\nFeche os apps relacionados antes.`)) return
      const { moved, failed } = await window.afina.cleanup.trash([...selected.keys()])
      toast(`${moved} itens no Lixo.${failed.length ? ` Não foi possível mover: ${failed.join(', ')}.` : ''} O espaço é liberado ao esvaziar o Lixo.`)
      await analyze()
    },
    'danger',
  )

  function refresh() {
    const size = [...selected.values()].reduce((sum, value) => sum + value, 0)
    total.textContent = selected.size ? `${selected.size} selecionados, ${bytes(size)}` : 'Nada selecionado'
    trashButton.hidden = selected.size === 0
  }

  async function analyze() {
    selected.clear()
    refresh()
    results.replaceChildren(h('p', { textContent: 'Analisando, isso pode levar um minuto...' }))
    const categories = await window.afina.cleanup.scan()
    results.replaceChildren(
      ...categories.map((category) =>
        h(
          'details',
          { className: 'card' },
          h('summary', {
            textContent: `${category.label}: ${bytes(category.items.reduce((sum, item) => sum + item.size, 0))}`,
          }),
          category.items.map((item) =>
            h(
              'label',
              { className: 'row' },
              h('input', {
                type: 'checkbox',
                onchange: (event) => {
                  if (event.target.checked) selected.set(item.path, item.size)
                  else selected.delete(item.path)
                  refresh()
                },
              }),
              h('span', { className: 'grow', textContent: item.name, title: item.path }),
              h('span', { className: 'num', textContent: bytes(item.size) }),
            ),
          ),
        ),
      ),
    )
    if (categories.length === 0) results.replaceChildren(h('p', { textContent: 'Nada acima de 1 MB para limpar.' }))
  }

  refresh()
  show(
    header('Limpeza', 'Nada é apagado direto: o que você marcar vai para o Lixo.', button('Analisar', analyze, 'primary'), trashButton),
    total,
    results,
  )
}

views.maintenance = async (show) => {
  const tasks = await window.afina.maintenance.list()
  show(
    header('Manutenção', 'Use para resolver problemas específicos. Não é preciso rodar tudo.'),
    h(
      'div',
      { className: 'card' },
      tasks.map((task) => {
        const output = h('pre', { hidden: true })
        const runButton = button('Executar', async (element) => {
          element.textContent = 'Executando...'
          try {
            const text = await window.afina.maintenance.run(task.id)
            output.textContent = text
            output.hidden = !text
            toast(`${task.label}: concluído.`)
          } finally {
            element.textContent = 'Executar'
          }
        })
        return h(
          'div',
          {},
          h(
            'div',
            { className: 'row' },
            h(
              'div',
              { className: 'grow' },
              h('strong', { textContent: task.label }),
              h('p', { className: 'muted', textContent: task.description + (task.admin ? ' Pede senha.' : '') }),
            ),
            runButton,
          ),
          output,
        )
      }),
    ),
  )
}

views.tweaks = async (show) => {
  const tweaks = await window.afina.tweaks.list()
  const groups = Map.groupBy(tweaks, (tweak) => tweak.group)
  show(
    header('Ajustes', 'Opções ocultas do macOS. Desmarcar volta ao padrão. Finder e Dock reiniciam ao aplicar.'),
    [...groups].map(([group, items]) => [
      h('h3', { textContent: group }),
      h(
        'div',
        { className: 'card' },
        items.map((tweak) =>
          h(
            'label',
            { className: 'row' },
            h('span', { className: 'grow', textContent: tweak.label }),
            h('input', {
              type: 'checkbox',
              checked: tweak.enabled,
              onchange: async (event) => {
                const box = event.target
                box.disabled = true
                try {
                  await window.afina.tweaks.set(tweak.id, box.checked)
                } catch (error) {
                  box.checked = !box.checked
                  fail(error)
                }
                box.disabled = false
              },
            }),
          ),
        ),
      ),
    ]),
  )
}

// Mantém a última análise ao trocar de aba, porque medir o disco demora.
let projectList = null

views.projects = async (show) => {
  const folders = await window.afina.projects.folders()
  const selected = new Set()
  const results = h('div')
  const summary = h('p', { className: 'muted', style: 'margin: 12px 0' })
  const DAY = 24 * 60 * 60 * 1000

  const age = h(
    'select',
    { onchange: () => draw() },
    [
      ['0', 'Todos os projetos'],
      ['30', 'Parados há mais de 1 mês'],
      ['90', 'Parados há mais de 3 meses'],
      ['180', 'Parados há mais de 6 meses'],
      ['365', 'Parados há mais de 1 ano'],
    ].map(([value, textContent]) => h('option', { value, textContent })),
  )

  const since = (time) => {
    const days = Math.floor((Date.now() - time) / DAY)
    if (days < 1) return 'alterado hoje'
    if (days < 60) return `parado há ${days} dias`
    return `parado há ${Math.floor(days / 30)} meses`
  }

  const visible = () =>
    (projectList ?? []).filter((item) => Number(age.value) === 0 || Date.now() - item.modified > Number(age.value) * DAY)

  const total = (items) => bytes(items.reduce((sum, item) => sum + item.size, 0))

  const cleanButton = button(
    'Limpar node_modules',
    async () => {
      const items = projectList.filter((item) => selected.has(item.path))
      const unlocked = items.filter((item) => !item.locked).map((item) => item.name)
      const warning = unlocked.length ? `\n\nSem lockfile (a reinstalação pode trazer outras versões): ${unlocked.join(', ')}` : ''
      if (!confirm(`Mover o node_modules de ${items.length} projetos (${total(items)}) para o Lixo?${warning}`)) return
      const { moved, failed, busy } = await window.afina.projects.clean(items.map((item) => item.path))
      toast(
        `${moved} limpos.${busy.length ? ` Em execução, não mexi: ${busy.join(', ')}.` : ''}${failed.length ? ` Falhou: ${failed.join(', ')}.` : ''} Esvazie o Lixo para liberar o espaço.`,
      )
      await analyze()
    },
    'danger',
  )

  const selectAll = button('Selecionar listados', async () => {
    for (const item of visible()) if (!item.processes.length) selected.add(item.path)
    draw()
  })

  function update() {
    const items = (projectList ?? []).filter((item) => selected.has(item.path))
    cleanButton.hidden = items.length === 0
    selectAll.hidden = !projectList?.length
    if (!projectList) summary.textContent = 'Clique em "Analisar" para procurar os projetos.'
    else {
      const shown = visible()
      summary.textContent = `${shown.length} projetos, ${total(shown)} em node_modules${items.length ? `. Selecionados: ${items.length}, ${total(items)}` : ''}`
    }
  }

  function draw() {
    // O filtro nunca deixa selecionado algo que saiu da tela.
    const shown = visible()
    const paths = new Set(shown.map((item) => item.path))
    for (const path of selected) if (!paths.has(path)) selected.delete(path)
    results.replaceChildren(
      ...(shown.length
        ? [
            h(
              'div',
              { className: 'card' },
              shown.map((item) => {
                const running = item.processes.length > 0
                return h(
                  'div',
                  { className: 'row' },
                  h('input', {
                    type: 'checkbox',
                    ariaLabel: item.name,
                    checked: selected.has(item.path),
                    disabled: running,
                    onchange: (event) => {
                      if (event.target.checked) selected.add(item.path)
                      else selected.delete(item.path)
                      update()
                    },
                  }),
                  h(
                    'div',
                    { className: 'grow', title: item.path },
                    h('strong', { textContent: item.name }),
                    h('p', {
                      className: 'muted',
                      textContent: `${item.location} · ${since(item.modified)}${running ? ` · rodando (${item.processes.length})` : ''}`,
                    }),
                  ),
                  h('span', { className: 'num', textContent: bytes(item.size) }),
                  running &&
                    button('Encerrar', async () => {
                      if (!confirm(`Encerrar os processos de ${item.name}?`)) return
                      toast(`${await window.afina.projects.stop(item.path)} processos encerrados.`)
                      await new Promise((resolve) => setTimeout(resolve, 1000))
                      await analyze()
                    }),
                )
              }),
            ),
          ]
        : projectList
          ? [h('p', { textContent: 'Nenhum projeto neste filtro.' })]
          : []),
    )
    update()
  }

  async function analyze() {
    selected.clear()
    cleanButton.hidden = true
    results.replaceChildren(h('p', { textContent: 'Analisando, isso pode levar alguns minutos...' }))
    projectList = await window.afina.projects.scan()
    draw()
  }

  draw()
  show(
    header(
      'Projetos',
      'Procura node_modules em toda a sua pasta de usuário. O código não é tocado, e npm install traz tudo de volta.',
      button('Analisar', analyze, 'primary'),
    ),
    h(
      'div',
      { className: 'chips', style: 'padding: 0 0 12px; align-items: center' },
      folders.map((folder) =>
        button(`${folder}  ✕`, async () => {
          await window.afina.projects.removeFolder(folder)
          projectList = null
          await render()
        }),
      ),
      button('Adicionar pasta de fora', async () => {
        await window.afina.projects.addFolder()
        projectList = null
        await render()
      }),
    ),
    h('div', { className: 'actions' }, age, selectAll, cleanButton),
    summary,
    results,
  )
}

views.games = async (show) => {
  const [profiles, apps] = await Promise.all([window.afina.games.list(), window.afina.games.apps()])

  const card = (profile) => {
    // Apps já marcados continuam na lista mesmo que estejam fechados agora.
    const known = new Map(apps.map((item) => [item.id, item.name]))
    for (const id of profile.close) if (!known.has(id)) known.set(id, id)
    const chosen = new Set(profile.close)
    const check = (label, checked, onChange) =>
      h(
        'label',
        {},
        h('input', { type: 'checkbox', checked, onchange: (event) => onChange(event.target.checked).catch(fail) }),
        label,
      )
    return h(
      'div',
      { className: 'card', style: 'margin-bottom: 12px' },
      h(
        'div',
        { className: 'row' },
        h('strong', { className: 'grow', textContent: profile.name, title: profile.path }),
        button(
          'Remover',
          async () => {
            await window.afina.games.remove(profile.id)
            await render()
          },
          'danger',
        ),
        button(
          'Jogar',
          async () => {
            const { closed, failed } = await window.afina.games.play(profile.id)
            toast(`${closed} apps fechados.${failed.length ? ` Sem permissão ou sem resposta: ${failed.join(', ')}.` : ''}`)
          },
          'primary',
        ),
      ),
      h('p', { className: 'muted', style: 'padding: 10px 14px 6px', textContent: 'Fechar antes de jogar:' }),
      h(
        'div',
        { className: 'chips' },
        [...known].map(([id, name]) =>
          check(name, chosen.has(id), (on) => {
            if (on) chosen.add(id)
            else chosen.delete(id)
            return window.afina.games.update(profile.id, { close: [...chosen] })
          }),
        ),
      ),
      h(
        'div',
        { className: 'chips' },
        check('Mostrar FPS (HUD do Metal)', profile.hud, (on) => window.afina.games.update(profile.id, { hud: on })),
      ),
    )
  }

  show(
    header(
      'Jogos',
      'Fecha o que você escolher e abre o jogo. O HUD de FPS não aparece em todos, principalmente os abertos por launchers.',
      button('Reabrir apps fechados', async () => toast(`${await window.afina.games.restore()} apps reabertos.`)),
      button(
        'Adicionar jogo',
        async () => {
          await window.afina.games.add()
          await render()
        },
        'primary',
      ),
    ),
    profiles.length ? profiles.map(card) : h('p', { textContent: 'Nenhum jogo ainda. Clique em "Adicionar jogo".' }),
  )
}

let generation = 0
async function render() {
  const mine = ++generation
  // Uma tela lenta não pode sobrescrever outra que o usuário abriu depois.
  const show = (...nodes) => {
    if (mine === generation) main.replaceChildren(...nodes.flat(2))
  }
  try {
    await views[current](show)
  } catch (error) {
    fail(error)
  }
}

for (const item of document.querySelectorAll('nav button')) {
  item.addEventListener('click', () => {
    current = item.dataset.view
    for (const other of document.querySelectorAll('nav button')) other.toggleAttribute('aria-current', other === item)
    main.replaceChildren(h('p', { className: 'muted', textContent: 'Carregando...' }))
    render()
  })
}

document.querySelector('nav button').click()
