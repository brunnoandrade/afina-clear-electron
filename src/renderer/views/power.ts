views.power = {
  title: 'Energia',
  steps: 1,
  async render(show, { call, render }) {
    const data = await call('power.info')
    const battery = data.battery
    let energy = null

    const list = h('div')
    const draw = () =>
      list.replaceChildren(
        energy
          ? energy.length
            ? card(
                energy.map((item) =>
                  row(
                    info(item.name, `PID ${item.pid}`),
                    h('span', { className: 'num', textContent: `impacto ${item.power.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}` }),
                    h('span', { className: 'action' }, item.killable && button('Encerrar', async () => {
                      if (!confirm(`Encerrar "${item.name}"?\n\nO que não foi salvo nele pode ser perdido.`)) return
                      await call('system.kill', item.pid)
                      await wait(800)
                      energy = await call('power.energy')
                      draw()
                    })),
                  ),
                ),
              )
            : empty('Nada consumindo energia de forma relevante.')
          : empty('Mede por alguns segundos quais processos mais gastam energia. Quanto maior o impacto, mais calor e menos bateria.'),
      )
    draw()

    const stat = (label, value, detail) => h('div', { className: 'card stat' }, h('p', { className: 'label', textContent: label }), h('strong', { textContent: value, style: 'font-size: 26px' }), h('p', { className: 'muted', textContent: detail }))

    show(
      header('Energia', 'Saúde da bateria, modo de baixo consumo e o que mais gasta energia.', button('Atualizar', render, 'primary')),
      battery
        ? [
            h(
              'div',
              { className: 'stats' },
              stat('Capacidade', battery.capacity === null ? '-' : `${battery.capacity}%`, 'da original'),
              stat('Ciclos', battery.cycles === null ? '-' : battery.cycles.toLocaleString('pt-BR'), 'cerca de 1.000 é o projetado'),
              stat('Estado', battery.condition || '-', 'segundo o macOS'),
              stat('Carga', battery.charge === null ? '-' : `${battery.charge}%`, battery.charging ? 'carregando' : data.plugged ? 'na tomada' : 'na bateria'),
            ),
            data.advice.length > 0 && [h('h3', { textContent: 'Atenção' }), card(data.advice.map((text) => row(info(text), tag('care'))))],
          ]
        : empty('Este Mac não tem bateria.'),
      h('h3', { textContent: 'Modo de baixo consumo' }),
      card(
        row(
          info('Reduz a velocidade para gastar menos', 'Menos calor e mais autonomia, com desempenho menor. Pede senha.'),
          h('span', { className: data.lowPower ? 'tag care' : 'tag safe', textContent: data.lowPower ? 'Ligado' : 'Desligado' }),
          button(data.lowPower ? 'Desligar' : 'Ligar', async () => {
            await call('power.setLowPower', !data.lowPower)
            await render()
          }),
        ),
      ),
      h('h3', { textContent: 'Quem mais gasta energia' }),
      h('div', { className: 'toolbar' }, button('Medir por alguns segundos', async () => {
        toast('Medindo, leva cerca de 5 segundos...')
        energy = await call('power.energy')
        draw()
      })),
      list,
    )
  },
}
