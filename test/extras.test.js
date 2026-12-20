const test = require('node:test')
const assert = require('node:assert/strict')
const x = require('../src/core/extras')
const d = require('../src/core/duplicates')

test('bateria: capacidade, ciclos e conselhos', () => {
  const battery = x.parseBattery({ SPPowerDataType: [{ _name: 'spbattery_information', sppower_battery_charge_info: { sppower_battery_state_of_charge: 80, sppower_battery_is_charging: 'FALSE' }, sppower_battery_health_info: { sppower_battery_cycle_count: 1110, sppower_battery_health: 'Check Battery', sppower_battery_health_maximum_capacity: '78%' } }] })
  assert.deepEqual(battery, { cycles: 1110, capacity: 78, condition: 'Verificar', charge: 80, charging: false })
  assert.equal(x.batteryAdvice(battery).length, 2)
  assert.deepEqual(x.batteryAdvice({ capacity: 95, cycles: 100 }), [])
  assert.equal(x.parseBattery({ SPPowerDataType: [] }), null)
  assert.equal(x.parseLowPower(' lowpowermode         1'), true)
  assert.equal(x.parsePlugged("Now drawing from 'AC Power'"), true)
})

test('top: só a segunda amostra e nomes com espaço', () => {
  const out = 'PID    COMMAND          POWER\n1      velho            99.0\nPID    COMMAND          POWER\n93061  Code Helper (Plu 97.0 \n434    WindowServer     27.8 \n9      parado           0.0\n'
  assert.deepEqual(x.parseTopPower(out), [{ pid: 93061, name: 'Code Helper (Plu', power: 97 }, { pid: 434, name: 'WindowServer', power: 27.8 }])
})

test('itens de login: só os modernos, com estado', () => {
  const out = [
    '========',
    ' Items:',
    '',
    ' #1:',
    '                 UUID: A',
    '                 Name: Spotify',
    '       Developer Name: Spotify AB',
    '                 Type: app (0x2)',
    '          Disposition: [enabled, allowed, notified] (0xb)',
    '           Identifier: com.spotify',
    '                  URL: Contents/Library/LoginItems/x.app',
    '',
    ' #2:',
    '                 Name: ln',
    '                 Type: legacy daemon (0x10010)',
    '          Disposition: [enabled, allowed, notified] (0xb)',
    '',
    ' #3:',
    '                 Name: Dropbox',
    '       Developer Name: (null)',
    '                 Type: app (0x2)',
    '          Disposition: [enabled, disallowed, notified] (0x9)',
    '',
  ].join('\n')
  const items = x.parseBtm(out)
  assert.deepEqual(items.map((item) => [item.name, item.type, item.active, item.blocked]), [['Spotify', 'app', true, false], ['Dropbox', 'app', false, true]])
})

test('atualizações e pacotes', () => {
  const su = '* Label: macOS Tahoe 26.7.4-25G429\n\tTitle: macOS Tahoe 26.7.4, Version: 26.7.4, Size: 3165026KiB, Recommended: YES, Action: restart, \n* Label: Safari27.3\n\tTitle: Safari, Version: 27.3, Size: 254726KiB, Recommended: YES, \n'
  assert.deepEqual(x.parseSoftwareUpdate(su).map((item) => [item.title, item.restart]), [['macOS Tahoe 26.7.4', true], ['Safari', false]])
  assert.deepEqual(x.parseBrewOutdated({ formulae: [{ name: 'git', installed_versions: ['2.1'], current_version: '2.2' }], casks: [{ name: 'zoom', installed_versions: '1', current_version: '2' }] }).map((item) => [item.name, item.kind, item.installed]), [['git', 'formula', '2.1'], ['zoom', 'cask', '1']])
  assert.deepEqual(x.parseNpmOutdated({ npm: { current: '11', latest: '12' } }), [{ name: 'npm', installed: '11', current: '12' }])
})

test('docker: memória e linhas JSON', () => {
  assert.equal(x.parseDockerMemory('627.2MiB / 7.653GiB'), Math.round(627.2 * 1024 ** 2))
  assert.deepEqual(x.parseJsonLines('{"a":1}\n{"a":2}\n'), [{ a: 1 }, { a: 2 }])
})

test('duplicados: nunca remove todas as cópias', () => {
  const groups = [{ size: 10, files: [{ path: 'a' }, { path: 'b' }] }, { size: 5, files: [{ path: 'c' }, { path: 'd' }, { path: 'e' }] }]
  assert.deepEqual([...d.removable(groups, new Set(['a', 'b', 'c']))], ['c'])
  assert.deepEqual([...d.removable(groups, new Set(['a']))], ['a'])
  assert.equal(d.wasted(groups[1]), 10)
})
