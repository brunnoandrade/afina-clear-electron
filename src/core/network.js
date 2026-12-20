// Leitura da saída dos comandos de rede e regras do diagnóstico. Funções puras.

// "4 packets transmitted, 4 packets received, 0.0% packet loss" + "round-trip min/avg/max/stddev = a/b/c/d ms"
function parsePing(output) {
  const loss = Number(output.match(/([\d.]+)% packet loss/)?.[1] ?? 100)
  const stats = output.match(/= ([\d.]+)\/([\d.]+)\/([\d.]+)\/([\d.]+) ms/)
  return { loss, avg: stats ? Number(stats[2]) : null, max: stats ? Number(stats[3]) : null, jitter: stats ? Number(stats[4]) : null }
}

const parseDig = (output) => {
  const value = output.match(/Query time: (\d+) msec/)?.[1]
  return value === undefined ? null : Number(value)
}

// Servidores do primeiro resolvedor do scutil --dns.
function parseDnsServers(output) {
  const first = output.split(/\nresolver #\d+/)[1] ?? ''
  return [...new Set([...first.matchAll(/nameserver\[\d+\] : ([\d.a-f:]+)/g)].map((match) => match[1]))]
}

const parseServiceDns = (output) => (/There aren't any DNS Servers/.test(output) ? [] : output.split('\n').map((line) => line.trim()).filter(Boolean))

// "(1) Wi-Fi\n(Hardware Port: Wi-Fi, Device: en0)"; serviços desligados vêm como "(*)".
function parseServiceOrder(output) {
  return [...output.matchAll(/\((?:\d+|\*)\) (.+)\n\(Hardware Port: (.+), Device: (\w*)\)/g)].map(([, name, port, device]) => ({ name, port, device }))
}

// Duas amostras do nettop em modo delta: só a segunda vale. Linha: "firefox.1199   1234   5678".
function parseNettop(output, seconds) {
  const sample = output.split(/^.*bytes_in.*$/m).at(-1)
  return sample
    .split('\n')
    .map((line) => line.trim().match(/^(.+)\.(\d+)\s+(\d+)\s+(\d+)$/))
    .filter(Boolean)
    .map(([, name, pid, received, sent]) => ({ name, pid: Number(pid), down: Number(received) / seconds, up: Number(sent) / seconds }))
    .filter((item) => item.down + item.up > 0)
    .sort((a, b) => b.down + b.up - (a.down + a.up))
}

function parseWifi(profile) {
  const interfaces = profile?.SPAirPortDataType?.[0]?.spairport_airport_interfaces ?? []
  const current = interfaces.map((item) => item.spairport_current_network_information).find(Boolean)
  if (!current) return null
  const [signal, noise] = (current.spairport_signal_noise ?? '').match(/-?\d+/g)?.map(Number) ?? []
  const channel = current.spairport_network_channel ?? ''
  return {
    band: channel.match(/\((\d(?:\.\d)?)GHz/)?.[1] ?? null,
    channel: channel.match(/^\d+/)?.[0] ?? null,
    width: channel.match(/(\d+)MHz/)?.[1] ?? null,
    standard: current.spairport_network_phymode ?? null,
    rate: current.spairport_network_rate ?? null,
    signal: signal ?? null,
    noise: noise ?? null,
    snr: signal !== undefined && noise !== undefined ? signal - noise : null,
  }
}

function parseQuality(json) {
  const down = json.dl_throughput / 1e6
  const up = json.ul_throughput / 1e6
  const rpm = [json.dl_responsiveness, json.ul_responsiveness, json.responsiveness].filter((value) => Number.isFinite(value))
  return { down, up, rtt: json.base_rtt, rpm: rpm.length ? Math.round(Math.min(...rpm)) : null }
}

// Escala da Apple: abaixo de 200 a conexão engasga quando alguém usa upload ou download pesado.
const rpmLabel = (rpm) => (rpm === null ? '' : rpm < 200 ? 'baixa' : rpm < 1000 ? 'média' : 'alta')
const snrLabel = (snr) => (snr === null ? '' : snr >= 40 ? 'excelente' : snr >= 25 ? 'boa' : snr >= 15 ? 'fraca' : 'muito fraca')

// Cada regra só fala quando tem o dado; o texto diz o que fazer.
function diagnose({ wifi, pings, speed, dns, traffic }) {
  const out = []
  const add = (level, title, advice) => out.push({ level, title, advice })

  if (wifi?.band === '2.4') add('care', 'Wi-Fi na faixa de 2,4 GHz', 'A faixa de 5 GHz é bem mais rápida e menos congestionada. Conecte-se a ela se o roteador oferecer.')
  if (wifi?.snr !== null && wifi?.snr !== undefined && wifi.snr < 25) add('care', `Sinal do Wi-Fi ${snrLabel(wifi.snr)}`, 'Aproxime-se do roteador ou tire obstáculos. Sinal fraco derruba velocidade e aumenta a latência.')

  const gateway = pings?.gateway
  if (gateway && (gateway.loss > 0 || (gateway.avg ?? 0) > 15)) {
    add('care', 'Problema entre o Mac e o roteador', `Até o roteador a latência é de ${gateway.avg?.toFixed(0) ?? '?'} ms com ${gateway.loss}% de perda. Isso aponta para o Wi-Fi, e não para o provedor.`)
  }
  const net = pings?.cloudflare
  if (net && gateway && net.loss === 0 && gateway.loss === 0 && (net.avg ?? 0) > 80) add('care', 'Latência alta até a internet', `${net.avg.toFixed(0)} ms até a internet com o roteador respondendo bem: o gargalo está no provedor ou na rota.`)
  if (net && (net.jitter ?? 0) > 15) add('care', 'Conexão instável (jitter alto)', `Variação de ${net.jitter.toFixed(0)} ms. Prejudica chamadas de vídeo e jogos.`)
  if (net && net.loss > 1) add('care', `Perda de ${net.loss}% dos pacotes`, 'Perda de pacotes causa travamentos. Teste de novo, de preferência com cabo.')

  if (speed?.rpm !== null && speed?.rpm !== undefined && speed.rpm < 200) {
    add('care', 'Conexão engasga sob carga (bufferbloat)', `Responsividade ${speed.rpm} RPM. Quando algo usa muita banda, tudo fica lento. Ative QoS ou SQM no roteador e limite upload e download a cerca de 90% da velocidade contratada.`)
  }

  if (dns?.length) {
    const current = dns.find((item) => item.current)
    const mine = dns.filter((item) => item.current && item.median !== null)
    const slow = mine.length > 1 && mine.reduce((a, b) => (b.median > a.median ? b : a))
    if (slow && slow.median - Math.min(...mine.map((item) => item.median)) >= 50) {
      add('safe', 'Um dos seus servidores DNS é bem mais lento', `${slow.name} leva ${slow.median} ms. O macOS pode usá-lo de vez em quando. Prefira dois servidores do mesmo provedor, como Cloudflare (1.1.1.1 e 1.0.0.1).`)
    }
    const best = dns.filter((item) => item.median !== null).sort((a, b) => a.median - b.median)[0]
    if (current?.median === null) add('care', 'O DNS atual não respondeu', 'Troque para um DNS público na seção de DNS.')
    else if (current && best && !best.current && current.median - best.median >= 15) add('safe', `O DNS ${best.name} responde mais rápido`, `${best.median} ms contra ${current.median} ms no atual.`)
  }

  const heavy = traffic?.find((item) => item.down > 2 * 1024 * 1024)
  if (heavy) add('care', `${heavy.name} está baixando ${(heavy.down / 1024 / 1024).toFixed(1).replace('.', ',')} MB/s`, 'Se ele não é essencial agora, pause ou feche para liberar banda.')

  return out
}

module.exports = { parsePing, parseDig, parseDnsServers, parseServiceDns, parseServiceOrder, parseNettop, parseWifi, parseQuality, rpmLabel, snrLabel, diagnose }
