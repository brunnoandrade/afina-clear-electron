views.maintenance = {
  title: 'Manutenção',
  steps: 1,
  async render(show, { call, render }) {
    const tasks = await call('maintenance.list')
    show(
      header('Manutenção', 'Use para resolver problemas específicos. Não é preciso rodar tudo.'),
      card(
        tasks.map((task) => {
          const output = h('pre', { hidden: true })
          return h(
            'div',
            {},
            row(
              info(task.label, task.description + (task.admin ? ' Pede senha.' : '')),
              task.warning && tag('care'),
              button('Executar', async (element) => {
                if (task.warning && !confirm(`${task.label}\n\n${task.description}\n\nContinuar?`)) return
                element.textContent = 'Executando...'
                try {
                  output.textContent = await call('maintenance.run', task.id)
                  output.hidden = !output.textContent
                  toast(`${task.label}: concluído.`)
                } finally {
                  element.textContent = 'Executar'
                }
              }),
            ),
            output,
          )
        }),
      ),
    )
  },
}

views.tweaks = {
  title: 'Ajustes',
  steps: 1,
  async render(show, { call, render }) {
    const tweaks: any[] = await call('tweaks.list')
    const groups = Map.groupBy(tweaks, (item) => item.group)
    show(
      header(
        'Ajustes',
        'Opções ocultas do macOS. Desmarcar devolve o valor que você tinha antes. Finder e Dock reiniciam ao aplicar.',
        tweaks.some((item) => item.changed) &&
          button('Restaurar tudo que o Afina Clear mudou', async () => {
            if (!confirm('Devolver todos os ajustes que o Afina Clear mudou ao valor que você tinha antes?\n\nFinder e Dock vão reiniciar.')) return
            toast(`${await call('tweaks.restoreAll')} ajustes restaurados.`)
            await render()
          }),
      ),
      [...groups].map(([group, items]) => [
        h('h3', { textContent: group }),
        card(
          items.map((item) => {
            const box = h('input', {
              type: 'checkbox',
              checked: item.enabled,
              onchange: async () => {
                box.disabled = true
                try {
                  await call('tweaks.set', item.id, box.checked)
                } catch (error) {
                  box.checked = !box.checked
                  fail(error)
                }
                box.disabled = false
              },
            })
            return h('label', { className: 'row' }, h('span', { className: 'grow', textContent: item.label }), box)
          }),
        ),
      ]),
    )
  },
}
