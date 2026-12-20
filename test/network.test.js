const test = require('node:test')
const assert = require('node:assert/strict')
const n = require('../src/core/network')

test('ping: média, jitter e perda; 100% de perda não tem média', () => {
  const ok = n.parsePing('4 packets transmitted, 4 packets received, 0.0% packet loss\nround-trip min/avg/max/stddev = 21.163/24.524/27.565/2.469 ms')
  assert.deepEqual(ok, { loss: 0, avg: 24.524, max: 27.565, jitter: 2.469 })
  assert.deepEqual(n.parsePing('4 packets transmitted, 0 packets received, 100.0% packet loss'), { loss: 100, avg: null, max: null, jitter: null })
})

test('dig, DNS do sistema e do serviço', () => {
  assert.equal(n.parseDig(';; Query time: 25 msec'), 25)
  assert.equal(n.parseDig(';; connection timed out'), null)
  assert.deepEqual(n.parseDnsServers('DNS configuration\n\nresolver #1\n  nameserver[0] : 1.1.1.1\n  nameserver[1] : 8.8.8.8\n  if_index : 14\n\nresolver #2\n  nameserver[0] : 9.9.9.9'), ['1.1.1.1', '8.8.8.8'])
  assert.deepEqual(n.parseServiceDns("There aren't any DNS Servers set on Wi-Fi."), [])
  assert.deepEqual(n.parseServiceDns('1.1.1.1\n8.8.8.8\n'), ['1.1.1.1', '8.8.8.8'])
})

test('ordem dos serviços de rede', () => {
  const out = 'An asterisk...\n\n(1) Wi-Fi\n(Hardware Port: Wi-Fi, Device: en0)\n\n(2) USB 10/100 LAN\n(Hardware Port: USB 10/100/1000 LAN, Device: en5)\n\n(*) Antigo\n(Hardware Port: X, Device: )\n'
  assert.deepEqual(n.parseServiceOrder(out).map((item) => [item.name, item.device]), [['Wi-Fi', 'en0'], ['USB 10/100 LAN', 'en5'], ['Antigo', '']])
})

test('nettop: usa só a segunda amostra e ordena por tráfego', () => {
  const out = '   bytes_in   bytes_out\nfirefox.1  999999  999999\n   bytes_in   bytes_out\nGoogle Chrome H.22  3000  0\nfirefox.1  9000  300\nlaunchd.1  0  0\n'
  const items = n.parseNettop(out, 3)
  assert.deepEqual(items.map((item) => [item.name, item.pid, item.down, item.up]), [['firefox', 1, 3000, 100], ['Google Chrome H', 22, 1000, 0]])
})

test('wi-fi: banda, canal e relação sinal/ruído', () => {
  const profile = { SPAirPortDataType: [{ spairport_airport_interfaces: [{ spairport_current_network_information: { spairport_network_channel: '48 (5GHz, 80MHz)', spairport_network_phymode: '802.11ac', spairport_network_rate: 866, spairport_signal_noise: '-46 dBm / -89 dBm' } }] }] }
  assert.deepEqual(n.parseWifi(profile), { band: '5', channel: '48', width: '80', standard: '802.11ac', rate: 866, signal: -46, noise: -89, snr: 43 })
  assert.equal(n.parseWifi({}), null)
})

test('networkQuality: Mbps e a menor responsividade', () => {
  const r = n.parseQuality({ dl_throughput: 552337984, ul_throughput: 67457208, dl_responsiveness: 579, ul_responsiveness: 38, base_rtt: 39.7 })
  assert.deepEqual([Math.round(r.down), Math.round(r.up), r.rpm, r.rtt], [552, 67, 38, 39.7])
  assert.equal(n.rpmLabel(38), 'baixa')
  assert.equal(n.rpmLabel(1500), 'alta')
})

test('diagnóstico: separa Wi-Fi de provedor e avisa de bufferbloat', () => {
  const titles = (input) => n.diagnose(input).map((item) => item.title)
  assert.deepEqual(titles({ wifi: { band: '5', snr: 43 }, pings: { gateway: { avg: 3, loss: 0 }, cloudflare: { avg: 20, loss: 0, jitter: 2 } } }), [])
  assert.ok(titles({ wifi: { band: '2.4', snr: 20 } }).length === 2)
  assert.ok(titles({ pings: { gateway: { avg: 40, loss: 0 } } })[0].includes('roteador'))
  assert.ok(titles({ pings: { gateway: { avg: 3, loss: 0 }, cloudflare: { avg: 150, loss: 0, jitter: 1 } } })[0].includes('Latência alta'))
  assert.ok(titles({ speed: { rpm: 38 } })[0].includes('bufferbloat'))
  const dns = [{ name: 'Atual', current: true, median: 40 }, { name: 'Cloudflare', current: false, median: 10 }]
  assert.ok(titles({ dns })[0].includes('Cloudflare'))
  assert.ok(titles({ dns: [{ name: 'Atual', current: true, median: null }] })[0].includes('não respondeu'))
  const mixed = [{ name: 'Atual (1.1.1.1)', current: true, median: 26 }, { name: 'Atual (8.8.8.8)', current: true, median: 153 }]
  assert.ok(titles({ dns: mixed })[0].includes('mais lento'))
})
