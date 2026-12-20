let cleanupResult = null

views.cleanup = {
  title: 'Limpeza',
  async render(show) {
    const tools = await call('dev.list')
    const pick = picker('Mover para o Lixo', async (paths) => {
      const result = await call('cleanup.trash', paths)
      await analyze()
      return result
    })

    async function analyze() {
      toast('Analisando, isso pode levar um minuto...')
      cleanupResult = await call('cleanup.scan')
      await render()
    }

    const size = (items) => bytes(items.reduce((sum, item) => sum + item.size, 0))

    show(
      header('Limpeza', 'Arquivos vão para o Lixo. As ações das ferramentas de desenvolvimento apagam direto.', button('Analisar', analyze, 'primary')),
      pick.bar,
      cleanupResult === null && empty('Clique em "Analisar" para medir caches e registros.'),
      cleanupResult?.map((category) =>
        h(
          'details',
          { className: 'card' },
          h('summary', {}, `${category.label}: ${size(category.items)} `, tag(category.level)),
          h('p', { className: 'muted', style: 'padding: 0 14px 10px', textContent: category.effect }),
          category.items.map((item) =>
            h('label', { className: 'row' }, pick.box(item.path, item.size), h('span', { className: 'grow', textContent: item.name, title: item.path }), h('span', { className: 'num', textContent: bytes(item.size) })),
          ),
        ),
      ),
      h('h3', { textContent: 'Ferramentas de desenvolvimento' }),
      h('p', { className: 'muted', textContent: `Simuladores ocupam ${bytes(tools.simulators)}.` }),
      tools.usage && h('pre', { textContent: `Docker\n${tools.usage}` }),
      card(
        tools.tools.map((tool) => {
          const output = h('pre', { hidden: true })
          return h(
            'div',
            {},
            row(
              info(tool.label, tool.effect),
              tag('care'),
              button('Executar', async () => {
                if (!confirm(`${tool.label}\n\n${tool.effect}\n\nIsso não passa pelo Lixo. Continuar?`)) return
                output.textContent = await call('dev.run', tool.id)
                output.hidden = !output.textContent
                toast(`${tool.label}: concluído.`)
              }),
            ),
            output,
          )
        }),
      ),
    )
  },
}
