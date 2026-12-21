let diskResult = null
let appList = null
let appChosen = null

views.storage = {
  title: 'Disco',
  steps: 1,
  async scan({ call }) {
    diskResult = await call('storage.scan')
  },
  async render(show, { call, render }) {
    const analyze = async () => {
      toast('Medindo o disco, isso pode levar alguns minutos...')
      diskResult = await call('storage.scan')
      await render()
    }
    const pick = picker('Mover para o Lixo', async (paths) => {
      const result = await call('storage.trash', paths)
      await analyze()
      return result
    })
    const reveal = (item) => button('Mostrar', () => call('storage.reveal', item.path))
    const largest = diskResult?.folders[0]?.size ?? 1
    const DAY = 86400000

    show(
      header('Disco', 'Para onde foi o espaço. Só arquivos grandes de Downloads podem ir para o Lixo por aqui.', button('Analisar', analyze, 'primary')),
      !diskResult && empty('Clique em "Analisar" para mapear o disco.'),
      diskResult && [
        h('h3', { textContent: 'Maiores pastas' }),
        card(
          diskResult.folders.map((item) => {
            const bar = h('div', { className: 'bar' })
            bar.style.width = `${(item.size / largest) * 100}%`
            return row(h('span', { className: 'grow', textContent: item.name }), h('div', { className: 'track' }, bar), h('span', { className: 'num', textContent: bytes(item.size) }), tag('view'), reveal(item))
          }),
        ),
        h('h3', { textContent: 'Arquivos com mais de 300 MB' }),
        pick.bar,
        card(
          diskResult.files.map((item) =>
            row(
              item.removable ? pick.box(item.path, item.size) : tag('view'),
              info(item.name, `aberto há ${Math.max(0, Math.floor((Date.now() - item.opened) / DAY))} dias`),
              h('span', { className: 'num', textContent: bytes(item.size) }),
              reveal(item),
            ),
          ),
        ),
      ],
    )
  },
}

views.apps = {
  title: 'Aplicativos',
  steps: 1,
  async render(show, { call, render }) {
    appList ??= await call('apps.list')
    const pick = picker('Desinstalar', async (paths) => {
      const result = await call('apps.uninstall', paths)
      appChosen = null
      appList = null
      await render()
      return result
    })
    const open = async (app) => {
      appChosen = await call('apps.inspect', app.path)
      await render()
      main.scrollTop = 0
    }
    show(
      header('Aplicativos', 'Desinstala o app junto com o que ele deixa na Library. Tudo vai para o Lixo.', button('Atualizar', async () => ((appList = null), (appChosen = null), await render()), 'primary')),
      appChosen && [
        h('h3', { textContent: `Arquivos de ${appChosen.name}` }),
        h('p', { className: 'muted', textContent: 'Desmarque o que quiser manter. Dados em Application Support e Containers podem ter seus documentos.' }),
        pick.bar,
        card(appChosen.files.map((file) => h('label', { className: 'row' }, pick.box(file.path, file.size, true), h('span', { className: 'grow', textContent: file.label }), h('span', { className: 'num', textContent: bytes(file.size) })))),
        h('h3', { textContent: 'Todos os aplicativos' }),
      ],
      card(appList.map((app) => row(info(app.name, app.id), h('span', { className: 'num', textContent: bytes(app.size) }), button('Ver sobras', () => open(app))))),
    )
  },
}
