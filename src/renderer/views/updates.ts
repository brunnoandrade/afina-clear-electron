let updatesResult = null

views.updates = {
  title: 'Atualizações',
  steps: 1,
  async scan({ call }) {
    updatesResult = await call('updates.check')
  },
  async render(show, { call, render }) {
    async function check() {
      toast('Verificando, leva cerca de 1 minuto...')
      updatesResult = await call('updates.check')
      await render()
    }
    const upgrade = (channel, item, label) =>
      button('Atualizar', async () => {
        if (!confirm(`Atualizar ${item.name} (${label})?\n\n${item.installed} → ${item.current}\n\nPode demorar e alterar o que o seu código usa.`)) return
        toast(`Atualizando ${item.name}...`)
        await call(channel, item.name)
        updatesResult = null
        await check()
      })

    const data = updatesResult
    const section = (title, items, kind, channel) =>
      items.length > 0 && [
        h('h3', { textContent: title }),
        card(items.map((item) => row(info(item.name, `${item.installed} → ${item.current}`), h('span', { className: 'action' }, upgrade(channel, item, kind))))),
      ]

    show(
      header('Atualizações', 'Versões antigas causam lentidão e falhas. Aqui você vê o que está pendente.', button('Verificar', check, 'primary')),
      !data && empty('Clique em "Verificar" para ver macOS, Homebrew e pacotes globais do npm.'),
      data && [
        h('h3', { textContent: 'macOS' }),
        data.macos.length
          ? card(
              data.macos.map((item) => row(info(item.title, `${item.version} · ${bytes(item.size)}${item.restart ? ' · reinicia o Mac' : ''}`))),
              row(button('Abrir Atualização de Software', () => call('updates.macos'))),
            )
          : empty('O macOS está em dia.'),
        data.hasBrew && (section('Homebrew', data.brew, 'Homebrew', 'updates.brew') || [h('h3', { textContent: 'Homebrew' }), empty('Tudo em dia.')]),
        section('Pacotes globais do npm', data.npm, 'npm', 'updates.npm') || [h('h3', { textContent: 'npm global' }), empty('Tudo em dia.')],
      ],
    )
  },
}
