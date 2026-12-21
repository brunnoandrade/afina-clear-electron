views.report = {
  title: 'Alertas e relatório',
  steps: 1,
  async render(show, { call, render }) {
    const alerts = await call('alerts.get')
    const field = (label, key, unit, min, max, step = 1) => {
      const input = h('input', { type: 'number', value: alerts[key], min, max, step, ariaLabel: label, style: 'width: 80px' })
      input.addEventListener('change', async () => {
        const next = await call('alerts.set', { [key]: Number(input.value) })
        input.value = next[key]
      })
      return h('label', { className: 'row' }, h('span', { className: 'grow', textContent: label }), input, h('span', { className: 'muted', textContent: unit }))
    }
    const enabled = h('input', {
      type: 'checkbox',
      checked: alerts.enabled,
      ariaLabel: 'Ligar alertas',
      onchange: async () => {
        await call('alerts.set', { enabled: enabled.checked })
        toast(enabled.checked ? 'Alertas ligados. O Afina Clear continua na barra de menus quando você fecha a janela.' : 'Alertas desligados.')
      },
    })

    show(
      header('Alertas e relatório', 'Receba um aviso quando algo passar do limite e guarde um resumo do estado do Mac.'),
      h('h3', { textContent: 'Alertas' }),
      card(
        h('label', { className: 'row' }, info('Avisar quando algo passar do limite', 'Com isso ligado, fechar a janela não encerra o app: ele fica na barra de menus. Um aviso do mesmo tipo vem no máximo a cada 2 horas.'), enabled),
        field('Memória acima de', 'memory', '%', 50, 99),
        field('Swap acima de', 'swap', 'GB', 0.5, 32, 0.5),
        field('Disco livre abaixo de', 'diskFree', '%', 2, 50),
      ),
      h('div', { className: 'toolbar', style: 'margin-top: 12px' }, button('Enviar notificação de teste', () => call('alerts.test'))),
      h('h3', { textContent: 'Relatório' }),
      h('p', { className: 'muted', style: 'margin-bottom: 10px', textContent: 'Um arquivo de texto com a nota, os problemas, a memória por app, a bateria, a internet e o que o Afina Clear fez. Fica só com você.' }),
      h('div', { className: 'toolbar' }, button('Salvar relatório', async () => {
        const file = await call('report.save')
        if (file) toast(`Relatório salvo em ${file}`)
      }, 'primary')),
    )
  },
}
