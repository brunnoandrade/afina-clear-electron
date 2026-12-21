// Uma série por gráfico: o título identifica, sem legenda.
function lineChart(title: string, samples: any[], key: string, { max, format }: { max?: number; format: (value: number) => string }) {
  const W = 400
  const H = 130
  const top = max ?? Math.max(1, ...samples.map((item) => item[key])) * 1.15
  const start = samples[0].time
  const span = Math.max(1, samples.at(-1).time - start)
  const x = (item) => ((item.time - start) / span) * W
  const y = (item) => H - (item[key] / top) * H
  // Buracos maiores que 2 minutos (app fechado) quebram a linha.
  const path = samples.map((item, index) => `${index === 0 || item.time - samples[index - 1].time > 120000 ? 'M' : 'L'}${x(item).toFixed(1)},${y(item).toFixed(1)}`).join(' ')
  const clock = (time) => new Date(time).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
  const tip = h('span', { className: 'tip', textContent: format(samples.at(-1)[key]) })
  const cursor = s('line', { class: 'cursor', x1: 0, x2: 0, y1: 0, y2: H, visibility: 'hidden' })
  const svg = s(
    'svg',
    { viewBox: `0 0 ${W} ${H + 16}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': `${title}: atual ${format(samples.at(-1)[key])}` },
    [0, 0.5, 1].map((part) => s('line', { class: 'grid', x1: 0, x2: W, y1: H * part, y2: H * part })),
    s('path', { class: 'series', d: path, 'vector-effect': 'non-scaling-stroke' }),
    cursor,
    s('text', { x: 0, y: H + 13 }, clock(start)),
    s('text', { x: W, y: H + 13, 'text-anchor': 'end' }, clock(samples.at(-1).time)),
  )
  svg.addEventListener('pointermove', (event) => {
    const box = svg.getBoundingClientRect()
    const time = start + ((event.clientX - box.left) / box.width) * span
    const item = samples.reduce((best, next) => (Math.abs(next.time - time) < Math.abs(best.time - time) ? next : best))
    cursor.setAttribute('x1', x(item))
    cursor.setAttribute('x2', x(item))
    cursor.setAttribute('visibility', 'visible')
    tip.textContent = `${clock(item.time)} · ${format(item[key])}`
  })
  svg.addEventListener('pointerleave', () => {
    cursor.setAttribute('visibility', 'hidden')
    tip.textContent = format(samples.at(-1)[key])
  })
  return h('div', { className: 'card chart' }, h('p', { className: 'label', textContent: title }), tip, svg)
}

const chartState = { hours: 1, paused: false, table: false }

views.charts = {
  title: 'Gráficos',
  steps: 1,
  async render(show, { call, render }) {
    const all = await call('system.metrics')
    const samples = all.filter((item) => Date.now() - item.time <= chartState.hours * 3600000)
    const toggle = (label, pressed, change) => {
      const element = button(label, async () => {
        change()
        await render()
      })
      element.ariaPressed = String(pressed)
      return element
    }
    const percent = (value) => `${value}%`
    const percentOptions = { max: 100, format: percent }
    show(
      header(
        'Gráficos',
        'Coletados a cada 30 segundos enquanto o Afina Clear está aberto, guardados por 7 dias.',
        toggle('1 hora', chartState.hours === 1, () => (chartState.hours = 1)),
        toggle('24 horas', chartState.hours === 24, () => (chartState.hours = 24)),
        toggle('7 dias', chartState.hours === 168, () => (chartState.hours = 168)),
        toggle(chartState.paused ? 'Pausado' : 'Pausar', chartState.paused, () => (chartState.paused = !chartState.paused)),
        toggle('Tabela', chartState.table, () => (chartState.table = !chartState.table)),
      ),
      samples.length < 2
        ? empty('Ainda há poucas amostras. Deixe o app aberto por um minuto.')
        : chartState.table
          ? card(
              samples
                .slice(-60)
                .reverse()
                .map((item) =>
                  row(
                    h('span', { className: 'grow num', textContent: new Date(item.time).toLocaleString('pt-BR') }),
                    h('span', { className: 'num', textContent: `proc. ${item.cpu}% · mem. ${item.memory}% · swap ${bytes(item.swap)} · disco ${item.disk}%` }),
                  ),
                ),
            )
          : h(
              'div',
              { className: 'charts' },
              lineChart('Processador', samples, 'cpu', percentOptions),
              lineChart('Memória', samples, 'memory', percentOptions),
              lineChart('Swap', samples, 'swap', { format: bytes }),
              lineChart('Disco ocupado', samples, 'disk', percentOptions),
            ),
    )
  },
}

// Só os gráficos se movem sozinhos; as listas ficam paradas.
setInterval(() => {
  if (current === 'charts' && !chartState.paused && !chartState.table && !document.hidden && !main.querySelector('.chart:hover')) render()
}, 30000)
