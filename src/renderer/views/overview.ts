function ring(value) {
  const length = 2 * Math.PI * 52
  const circle = (color, dash) => s('circle', { cx: 60, cy: 60, r: 52, fill: 'none', stroke: color, 'stroke-width': 8, 'stroke-dasharray': length, 'stroke-dashoffset': dash, transform: 'rotate(-90 60 60)' })
  return h(
    'div',
    { className: 'card ring' },
    s('svg', { viewBox: '0 0 120 120', role: 'img', 'aria-label': `Saúde ${value} de 100` }, circle('var(--line)', 0), circle('var(--purple)', length * (1 - value / 100)), s('text', { x: 60, y: 72, 'text-anchor': 'middle' }, String(value))),
    h('p', { className: 'label', textContent: 'Saúde do Mac' }),
  )
}

function stat(label, value, percent, detail) {
  const fill = h('i')
  fill.style.width = `${percent}%`
  return h('div', { className: 'card stat' }, h('p', { className: 'label', textContent: label }), h('strong', { textContent: value }), h('div', { className: 'meter' }, fill), h('p', { className: 'muted', textContent: detail }))
}

views.overview = {
  title: 'Visão geral',
  steps: 1,
  async render(show, { call, render }) {
    const data = await call('system.overview')
    const percent = ({ used, total }) => Math.round((used / total) * 100)
    const days = Math.floor(data.uptime / 86400)
    show(
      header('Visão geral', `${data.chip} · macOS ${data.macos} · ligado há ${days} dias`, button('Atualizar', render, 'primary')),
      h(
        'div',
        { className: 'hero' },
        ring(data.score.value),
        card(
          data.score.issues.length
            ? data.score.issues.map((issue) => row(info(issue.title, issue.advice), h('span', { className: 'num muted', textContent: `-${issue.points}` }), button('Ver', () => go(issue.view))))
            : row(info('Nada pedindo atenção', 'O Mac está bem.')),
        ),
      ),
      h(
        'div',
        { className: 'stats' },
        stat('Processador', `${data.cpu}%`, data.cpu, data.thermal.throttled ? `Limitado por calor a ${data.thermal.limit}%` : 'Sem limitação térmica'),
        stat('Memória', `${percent(data.memory)}%`, percent(data.memory), `${bytes(data.memory.used)} de ${bytes(data.memory.total)}`),
        stat('Swap', bytes(data.swap.used), data.swap.total ? percent(data.swap) : 0, 'memória que foi para o SSD'),
        stat('Disco', `${percent(data.disk)}%`, percent(data.disk), `${bytes(data.disk.total - data.disk.used)} livres`),
      ),
      h('h3', { textContent: 'Processos que mais usam o processador' }),
      card(
        data.processes.map((item) =>
          row(
            h('span', { className: 'grow', textContent: item.name, title: item.command }),
            h('span', { className: 'num muted', textContent: bytes(item.memory) }),
            h('span', { className: 'num', textContent: `${item.cpu.toLocaleString('pt-BR')}%` }),
            h(
              'span',
              { className: 'action' },
              item.killable &&
                button('Encerrar', async () => {
                  if (!confirm(`Encerrar "${item.name}"?\n\nO que não foi salvo nele pode ser perdido.`)) return
                  await call('system.kill', item.pid)
                  await wait(800)
                  await render()
                  toast(`Pedido de encerramento enviado para ${item.name}.`)
                }),
            ),
          ),
        ),
      ),
    )
  },
}
