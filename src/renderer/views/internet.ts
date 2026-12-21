// Resultados ficam guardados ao trocar de aba: o teste de velocidade é demorado.
const internet = { info: null, pings: null, dns: null, traffic: null, speed: null }

const mbps = (value) => `${value.toLocaleString('pt-BR', { maximumFractionDigits: value < 10 ? 1 : 0 })} Mbps`
const ms = (value) => (value === null || value === undefined ? '-' : `${value.toLocaleString('pt-BR', { maximumFractionDigits: 0 })} ms`)
const RPM = { baixa: 'Baixa', média: 'Média', alta: 'Alta' }
const rpmLabel = (rpm) => (rpm === null ? '' : rpm < 200 ? 'baixa' : rpm < 1000 ? 'média' : 'alta')
const snrLabel = (snr) => (snr === null ? '' : snr >= 40 ? 'excelente' : snr >= 25 ? 'boa' : snr >= 15 ? 'fraca' : 'muito fraca')

views.internet = {
  title: 'Internet',
  steps: 2,
  async scan({ call }) {
    internet.traffic = await call('network.usage')
    internet.pings = await call('network.ping')
    internet.dns = await call('network.dns')
    internet.speed = await call('network.speed')
  },
  async render(show, { call, render }) {
    internet.info = await call('network.info')
    const { info: data } = internet
    const again = () => render()

    const measure = (label: string, channel: string, key: string, message: string, confirmText?: string) =>
      button(label, async () => {
        if (confirmText && !confirm(confirmText)) return
        toast(message)
        const result = await call(channel)
        internet[key] = result
        await again()
      })

    const diagnosis = await call('network.diagnose', {
      wifi: data.wifi,
      pings: internet.pings,
      speed: internet.speed?.result,
      dns: internet.dns,
      traffic: internet.traffic,
    })

    const connection = [
      data.wifi && netStat('Sinal do Wi-Fi', snrLabel(data.wifi.snr) || '-', `${data.wifi.signal} dBm de sinal, ${data.wifi.noise} dBm de ruído`),
      data.wifi && netStat('Faixa e canal', data.wifi.band ? `${data.wifi.band} GHz` : '-', `canal ${data.wifi.channel}, ${data.wifi.width} MHz, ${data.wifi.standard}`),
      data.wifi && netStat('Velocidade do link', data.wifi.rate ? `${data.wifi.rate} Mbps` : '-', 'entre o Mac e o roteador'),
      !data.isWifi && netStat('Conexão', data.service ?? '-', 'sem Wi-Fi'),
      netStat('DNS em uso', data.dns[0] ?? '-', `${data.manualDns ? 'definido por você' : 'automático'}${data.dns.length > 1 ? `, ${data.dns.length} servidores` : ''}`),
      netStat('Roteador', data.gateway ?? '-', data.device ?? ''),
    ]

    const ping = (label, entry) =>
      entry && row(info(label), h('span', { className: 'num', textContent: `${ms(entry.avg)} · jitter ${ms(entry.jitter)} · perda ${entry.loss}%` }))

    const fastest = internet.dns?.find((item) => item.median !== null)
    const slowest = Math.max(1, ...(internet.dns ?? []).map((item) => item.median ?? 0))
    const dnsRow = (item) => {
      const bar = h('div', { className: 'bar' })
      bar.style.width = `${((item.median ?? slowest) / slowest) * 100}%`
      return row(
        info(item.name, item.failed ? `${item.failed} consultas falharam` : ''),
        h('div', { className: 'track' }, bar),
        h('span', { className: 'num', textContent: ms(item.median) }),
        item === fastest && tag('safe'),
      )
    }

    const setDns = (preset, label) =>
      button(label, async () => {
        if (!confirm(`Trocar o DNS para "${label}"?\n\nO DNS vê os sites que você acessa. Troque só por um provedor em quem confia. Dá para voltar ao automático. Pede senha.`)) return
        await call('network.setDns', preset)
        toast(`DNS: ${label}.`)
        internet.dns = null
        await again()
      })

    const speedHistory = internet.speed?.speeds ?? data.speeds
    const last = speedHistory[0]

    show(
      header(
        'Internet',
        'Mede e aponta onde está o gargalo: Wi-Fi, roteador, provedor, DNS ou algum app.',
        button('Medir tudo', async () => {
          if (!confirm('Medir tudo: tráfego por app, latência, DNS e velocidade.\n\nO teste de velocidade usa até cerca de 1 GB de dados. Leva cerca de 1 minuto e meio. Continuar?')) return
          toast('Medindo, não use a internet por 1 a 2 minutos...')
          internet.traffic = await call('network.usage')
          internet.pings = await call('network.ping')
          internet.dns = await call('network.dns')
          internet.speed = await call('network.speed')
          await again()
        }, 'primary'),
      ),
      h('div', { className: 'stats' }, connection),

      h('h3', { textContent: 'O que fazer' }),
      diagnosis.length
        ? card(diagnosis.map((item) => row(info(item.title, item.advice), tag(item.level))))
        : empty(internet.pings || internet.speed ? 'Nada pedindo atenção nas medições feitas.' : 'Rode "Medir tudo" para receber um diagnóstico.'),

      h('h3', { textContent: 'Velocidade' }),
      h('div', { className: 'toolbar' }, measure('Testar velocidade', 'network.speed', 'speed', 'Testando, leva cerca de 40 segundos...', 'O teste usa até cerca de 1 GB de dados e satura a conexão por alguns segundos. Continuar?')),
      last
        ? h(
            'div',
            { className: 'stats' },
            netStat('Download', mbps(last.down), new Date(last.time).toLocaleString('pt-BR')),
            netStat('Upload', mbps(last.up), ''),
            netStat('Latência base', ms(last.rtt), 'sem carga'),
            netStat('Responsividade', last.rpm === null ? '-' : `${last.rpm} RPM`, `${RPM[rpmLabel(last.rpm)] ?? ''} sob carga`),
          )
        : empty('Nenhum teste ainda.'),
      speedHistory.length > 1 &&
        card(speedHistory.slice(1, 8).map((item) => row(h('span', { className: 'grow num muted', textContent: new Date(item.time).toLocaleString('pt-BR') }), h('span', { className: 'num', textContent: `↓ ${mbps(item.down)} · ↑ ${mbps(item.up)} · ${item.rpm ?? '-'} RPM` })))),

      h('h3', { textContent: 'Latência' }),
      h('div', { className: 'toolbar' }, measure('Medir latência', 'network.ping', 'pings', 'Medindo, leva cerca de 3 segundos...')),
      internet.pings ? card(ping('Roteador', internet.pings.gateway), ping('Cloudflare (1.1.1.1)', internet.pings.cloudflare), ping('Google (8.8.8.8)', internet.pings.google)) : empty('Compara o roteador com a internet para separar problema de Wi-Fi de problema do provedor.'),

      h('h3', { textContent: 'DNS' }),
      h(
        'div',
        { className: 'toolbar' },
        measure('Comparar servidores', 'network.dns', 'dns', 'Comparando, leva cerca de 30 segundos...'),
        setDns('cloudflare', 'Cloudflare'),
        setDns('google', 'Google'),
        setDns('quad9', 'Quad9'),
        data.manualDns && setDns('auto', 'Automático'),
        button('Limpar cache de DNS', async () => toast(`${await call('maintenance.run', 'dns')}Cache de DNS limpo.`)),
      ),
      internet.dns ? card(internet.dns.map(dnsRow)) : empty('Mede o tempo de resposta de cada servidor com sites conhecidos. Menor é melhor.'),

      h('h3', { textContent: 'Quem está usando a internet' }),
      h('div', { className: 'toolbar' }, measure('Medir por 3 segundos', 'network.usage', 'traffic', 'Medindo...')),
      internet.traffic
        ? internet.traffic.length
          ? card(
              internet.traffic.map((item) =>
                row(
                  info(item.name, `PID ${item.pid}`),
                  h('span', { className: 'num', textContent: `↓ ${bytes(item.down)}/s · ↑ ${bytes(item.up)}/s` }),
                  h('span', { className: 'action' }, item.killable && button('Encerrar', async () => {
                    if (!confirm(`Encerrar "${item.name}"?\n\nO que não foi salvo nele pode ser perdido.`)) return
                    await call('system.kill', item.pid)
                    await wait(800)
                    internet.traffic = null
                    await again()
                  })),
                ),
              ),
            )
          : empty('Quase nenhum tráfego nesses 3 segundos.')
        : empty('Mostra quais apps estão baixando ou enviando dados agora.'),

      data.isWifi && [
        h('h3', { textContent: 'Reparo rápido' }),
        h('div', { className: 'toolbar' }, button('Reiniciar o Wi-Fi', async () => {
          if (!confirm('Desligar e ligar o Wi-Fi?\n\nVocê fica alguns segundos sem internet.')) return
          await call('network.restartWifi')
          toast('Wi-Fi reiniciado.')
        })),
      ],
    )
  },
}

function netStat(label, value, detail) {
  return h('div', { className: 'card stat' }, h('p', { className: 'label', textContent: label }), h('strong', { textContent: value, style: 'font-size: 22px' }), h('p', { className: 'muted', textContent: detail }))
}
