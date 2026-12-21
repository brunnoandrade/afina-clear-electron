views.performance = {
  title: 'Desempenho',
  steps: 4,
  async render(show, { call, render }) {
    const [groups, ports, services, history] = await Promise.all([
      call('performance.memory'),
      call('performance.ports'),
      call('performance.services').catch((error) => (fail(error), [])),
      call('system.history'),
    ])
    const after = async (message) => {
      await wait(1500)
      await render()
      toast(message)
    }
    const when = (time) => new Date(time).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
    const change = ({ before, after: next }) =>
      before && next ? `memória ${bytes(before.memory)} → ${bytes(next.memory)} · swap ${bytes(before.swap)} → ${bytes(next.swap)}` : ''

    show(
      header('Desempenho', 'O que ocupa memória, o que está escutando em portas e o que roda em segundo plano.', button('Atualizar', render, 'primary')),
      h('h3', { textContent: 'Memória por aplicativo' }),
      card(
        groups.map((group) =>
          row(
            info(group.name, `${group.pids.length} processos · ${group.cpu.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% de processador`, group.key),
            h('span', { className: 'num', textContent: bytes(group.memory) }),
            h(
              'span',
              { className: 'action' },
              group.killable &&
                button(group.app ? 'Fechar' : 'Encerrar', async () => {
                  if (!confirm(`Fechar "${group.name}"?\n\nSalve o que estiver aberto nele.`)) return
                  await call('performance.quit', group.key)
                  await after(`Pedido enviado para ${group.name}.`)
                }),
            ),
          ),
        ),
      ),
      h('h3', { textContent: 'Portas em uso' }),
      ports.length
        ? card(
            ports.map((item) =>
              row(
                info(item.name, `PID ${item.pid}`),
                h('span', { className: 'num', textContent: item.ports.join(', ') }),
                h(
                  'span',
                  { className: 'action' },
                  item.killable &&
                    button('Encerrar', async () => {
                      if (!confirm(`Encerrar "${item.name}" (portas ${item.ports.join(', ')})?`)) return
                      await call('system.kill', item.pid)
                      await after('Pedido de encerramento enviado.')
                    }),
                ),
              ),
            ),
          )
        : empty('Nenhuma porta aberta por processos seus.'),
      services.length > 0 && [
        h('h3', { textContent: 'Serviços do Homebrew' }),
        card(
          services.map((service) =>
            row(
              info(service.name, service.running ? 'rodando' : 'parado'),
              h(
                'span',
                { className: 'action' },
                button(service.running ? 'Parar' : 'Iniciar', async () => {
                  await call('performance.setService', service.name, !service.running)
                  await after(`${service.name}: ${service.running ? 'parado' : 'iniciado'}.`)
                }),
              ),
            ),
          ),
        ),
      ],
      h('h3', { textContent: 'Histórico: antes e depois' }),
      history.length
        ? card(history.slice(0, 20).map((entry) => row(info(entry.label, change(entry)), h('span', { className: 'num muted', textContent: when(entry.time) }))))
        : empty('Nada feito pelo Afina Clear ainda.'),
    )
  },
}

views.startup = {
  title: 'Inicialização',
  steps: 2,
  async render(show, { call, render }) {
    const [items, login] = await Promise.all([call('startup.list'), call('startup.btm')])
    show(
      header(
        'Inicialização',
        'O que sobe sozinho quando você liga o Mac. Desativar é reversível e não apaga nada.',
        button('Itens de login do macOS', () => call('startup.loginItems')),
        button('Atualizar', render, 'primary'),
      ),
      items.length
        ? card(
            items.map((item) => {
              const box = h('input', {
                type: 'checkbox',
                checked: item.enabled,
                ariaLabel: item.label,
                onchange: async () => {
                  if (!box.checked && !confirm(`Desativar "${item.label}" na inicialização?\n\n${item.note || 'O app dono dele pode perder alguma função em segundo plano.'}`)) {
                    box.checked = true
                    return
                  }
                  box.disabled = true
                  try {
                    await call('startup.set', item.id, box.checked)
                  } catch (error) {
                    fail(error)
                  }
                  await render()
                },
              })
              return row(
                box,
                info(item.label, `${item.where}${item.note ? ` · ${item.note}` : ''}`, item.program),
                h('span', { className: 'num muted', textContent: item.memory ? bytes(item.memory) : '' }),
              )
            }),
          )
        : empty('Nenhum item encontrado.'),
      h('h3', { textContent: 'Itens de login do macOS' }),
      h('p', { className: 'muted', style: 'margin-bottom: 10px', textContent: 'Só leitura: quem liga e desliga é o macOS. Use o botão "Itens de login do macOS" acima.' }),
      login.length
        ? card(login.map((item) => row(info(item.name ?? item.developer, `${item.developer && item.name ? `${item.developer} · ` : ''}${item.type}`, item.identifier), h('span', { className: item.active ? 'tag care' : 'tag safe', textContent: item.blocked ? 'Bloqueado' : item.active ? 'Ativo' : 'Desligado' }))))
        : empty('Nenhum item encontrado.'),
    )
  },
}
