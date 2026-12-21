let dupes = null

views.duplicates = {
  title: 'Duplicados',
  steps: 1,
  async scan({ call }) {
    dupes = await call('duplicates.scan')
  },
  async render(show, { call, render }) {
    const pick = picker('Mover cópias para o Lixo', async (paths) => {
      const result = await call('duplicates.clean', paths)
      await analyze()
      return result
    })

    async function analyze() {
      toast('Procurando cópias em Downloads, Desktop, Documentos e Filmes. Pode levar alguns minutos...')
      dupes = await call('duplicates.scan')
      await render()
    }

    show(
      header('Duplicados', 'Arquivos idênticos de 5 MB ou mais. Só as cópias em Downloads podem ir para o Lixo, e sempre sobra uma.', button('Analisar', analyze, 'primary')),
      !dupes && empty('Clique em "Analisar" para procurar arquivos repetidos.'),
      dupes && [
        h('p', { className: 'muted', style: 'margin-bottom: 10px', textContent: `${dupes.groups.length} grupos, ${bytes(dupes.wasted)} ocupados por cópias.${dupes.truncated ? ' A análise parou no limite de leitura: há mais.' : ''}` }),
        pick.bar,
        dupes.groups.map((group) =>
          h(
            'details',
            { className: 'card', open: false },
            h('summary', {}, `${group.files[0].name.split('/').pop()} · ${group.files.length} cópias de ${bytes(group.size)}`),
            group.files.map((file, index) =>
              row(
                file.removable ? pick.box(file.path, file.size) : tag('view'),
                info(file.name, `${index === 0 ? 'mais antigo, ' : ''}modificado em ${new Date(file.mtime).toLocaleDateString('pt-BR')}`),
                button('Mostrar', () => call('duplicates.reveal', file.path)),
              ),
            ),
          ),
        ),
      ],
    )
  },
}
