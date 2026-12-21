// Mantém a última análise ao trocar de aba, porque medir o disco demora.
let projectList = null
const DAY = 86400000
const projectFilter = { days: 0, kinds: new Set(['node_modules']) }

views.projects = {
  title: 'Projetos',
  steps: 1,
  async scan({ call }) {
    projectList = await call('projects.scan')
  },
  async render(show, { call, render }) {
    const folders = await call('projects.folders')
    const selected = new Set()
    const results = h('div')
    const summary = h('p', { className: 'muted', style: 'margin-bottom: 12px' })
    const sizeOf = (project) => project.artifacts.filter((item) => projectFilter.kinds.has(item.name)).reduce((sum, item) => sum + item.size, 0)
    const total = (items) => bytes(items.reduce((sum, item) => sum + sizeOf(item), 0))
    const visible = () =>
      (projectList ?? [])
        .filter((item) => sizeOf(item) > 0 && (!projectFilter.days || Date.now() - item.modified > projectFilter.days * DAY))
        .sort((a, b) => sizeOf(b) - sizeOf(a))

    const since = (time) => {
      const days = Math.floor((Date.now() - time) / DAY)
      if (days < 1) return 'alterado hoje'
      return days < 60 ? `parado há ${days} dias` : `parado há ${Math.floor(days / 30)} meses`
    }

    const clean = button(
      'Limpar selecionados',
      async () => {
        const items = projectList.filter((item) => selected.has(item.path))
        const unlocked = items.filter((item) => !item.locked).map((item) => item.name)
        const warning = unlocked.length ? `\n\nSem lockfile (reinstalar pode trazer outras versões): ${unlocked.join(', ')}` : ''
        if (!confirm(`Mover ${[...projectFilter.kinds].join(', ')} de ${items.length} projetos (${total(items)}) para o Lixo?${warning}`)) return
        const { moved, failed, busy } = await call('projects.clean', items.map((item) => item.path), [...projectFilter.kinds])
        toast(`${moved} pastas no Lixo.${busy.length ? ` Em execução, não mexi: ${busy.join(', ')}.` : ''}${failed.length ? ` Falhou: ${failed.join(', ')}.` : ''}`)
        await analyze()
      },
      'danger',
    )

    function update() {
      const items = (projectList ?? []).filter((item) => selected.has(item.path))
      clean.hidden = items.length === 0
      if (!projectList) summary.textContent = 'Clique em "Analisar" para procurar os projetos.'
      else summary.textContent = `${visible().length} projetos, ${total(visible())}${items.length ? `. Selecionados: ${items.length}, ${total(items)}` : ''}`
    }

    function draw() {
      const shown = visible()
      const paths = new Set(shown.map((item) => item.path))
      // O filtro nunca deixa selecionado algo que saiu da tela.
      for (const path of selected) if (!paths.has(path)) selected.delete(path)
      results.replaceChildren(
        shown.length
          ? card(
              shown.map((item) => {
                const running = item.processes.length > 0
                const notes = [item.location, since(item.modified)]
                if (running) notes.push(`rodando (${item.processes.length})`)
                if (item.dirty) notes.push('git com alterações não commitadas')
                if (item.noRemote) notes.push('git sem remoto')
                return row(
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
                  info(item.name, notes.join(' · '), item.artifacts.map((part) => `${part.name}: ${bytes(part.size)}`).join('\n')),
                  h('span', { className: 'num', textContent: bytes(sizeOf(item)) }),
                  running &&
                    button('Encerrar', async () => {
                      if (!confirm(`Encerrar os processos de ${item.name}?`)) return
                      toast(`${await call('projects.stop', item.path)} processos encerrados.`)
                      await wait(1000)
                      await analyze()
                    }),
                )
              }),
            )
          : projectList
            ? empty('Nenhum projeto neste filtro.')
            : '',
      )
      update()
    }

    async function analyze() {
      selected.clear()
      clean.hidden = true
      results.replaceChildren(empty('Analisando, isso pode levar alguns minutos...'))
      projectList = await call('projects.scan')
      draw()
    }

    const age = h(
      'select',
      {
        ariaLabel: 'Tempo parado',
        onchange: (event) => {
          projectFilter.days = Number(event.target.value)
          draw()
        },
      },
      [[0, 'Todos'], [30, 'Parados há mais de 1 mês'], [90, 'Há mais de 3 meses'], [180, 'Há mais de 6 meses'], [365, 'Há mais de 1 ano']].map(([value, textContent]) =>
        h('option', { value, textContent, selected: value === projectFilter.days }),
      ),
    )
    const kinds = ['node_modules', '.next', '.turbo', 'dist', 'build', 'target', '.venv'].map((kind) =>
      h(
        'label',
        {},
        h('input', {
          type: 'checkbox',
          checked: projectFilter.kinds.has(kind),
          onchange: (event) => {
            if (event.target.checked) projectFilter.kinds.add(kind)
            else projectFilter.kinds.delete(kind)
            draw()
          },
        }),
        kind,
      ),
    )
    const reset = async () => {
      projectList = null
      await render()
    }

    draw()
    show(
      header('Projetos', 'Dependências e builds de toda a sua pasta de usuário. O código não é tocado.', button('Analisar', analyze, 'primary')),
      h(
        'div',
        { className: 'toolbar' },
        folders.map((folder) => button(`${folder}  ✕`, async () => (await call('projects.removeFolder', folder), await reset()))),
        button('Adicionar pasta de fora', async () => (await call('projects.addFolder'), await reset())),
      ),
      h('div', { className: 'toolbar' }, kinds),
      h(
        'div',
        { className: 'toolbar' },
        age,
        button('Selecionar listados', async () => {
          for (const item of visible()) if (!item.processes.length) selected.add(item.path)
          draw()
        }),
        clean,
      ),
      summary,
      results,
    )
  },
}
