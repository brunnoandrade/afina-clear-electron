views.docker = {
  title: 'Docker',
  steps: 1,
  async render(show, { call, render }) {
    const data = await call('docker.status')
    const after = async (message) => {
      await wait(1500)
      await render()
      toast(message)
    }
    const total = data.containers.reduce((sum, item) => sum + item.memory, 0)

    show(
      header(
        'Docker',
        'Contêineres rodando e quanta memória usam. Parar o Docker Desktop libera a máquina virtual dele.',
        data.running && button('Fechar o Docker Desktop', async () => {
          if (!confirm('Fechar o Docker Desktop?\n\nTodos os contêineres param. Os dados nos volumes ficam guardados.')) return
          await call('docker.quit')
          await after('Docker Desktop fechado.')
        }),
        button('Atualizar', render, 'primary'),
      ),
      !data.installed && empty('O Docker não está instalado.'),
      data.installed && !data.running && [
        empty('O Docker Desktop está fechado.'),
        h('div', { className: 'toolbar', style: 'margin-top: 12px' }, button('Abrir o Docker Desktop', async () => {
          await call('docker.open')
          await after('Docker Desktop abrindo.')
        })),
      ],
      data.running && [
        h(
          'div',
          { className: 'toolbar' },
          h('span', { className: 'muted', textContent: `${data.containers.length} contêineres, ${bytes(total)} de memória` }),
          data.containers.length > 0 && button('Parar todos', async () => {
            if (!confirm(`Parar os ${data.containers.length} contêineres?\n\nO que está só na memória deles se perde. Volumes não são apagados.`)) return
            await after(`${await call('docker.stopAll')} contêineres parados.`)
          }),
        ),
        data.containers.length
          ? card(
              data.containers.map((item) =>
                row(
                  info(item.name, `${item.image} · ${item.status}`, item.ports),
                  h('span', { className: 'num muted', textContent: `${item.cpu.toLocaleString('pt-BR')}%` }),
                  h('span', { className: 'num', textContent: bytes(item.memory) }),
                  button('Parar', async () => {
                    if (!confirm(`Parar "${item.name}"?`)) return
                    await call('docker.stop', item.id)
                    await after(`${item.name} parado.`)
                  }),
                ),
              ),
            )
          : empty('Nenhum contêiner rodando.'),
      ],
    )
  },
}
