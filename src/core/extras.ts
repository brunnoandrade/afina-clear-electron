// Leituras de bateria, energia, itens de login, atualizações e Docker. Funções puras.

const CONDITIONS = { Good: 'Boa', Normal: 'Normal', Fair: 'Regular', Poor: 'Ruim', 'Check Battery': 'Verificar', 'Service Recommended': 'Manutenção recomendada', 'Replace Soon': 'Trocar em breve', 'Replace Now': 'Trocar agora' }

function parseBattery(profile) {
  const item = profile?.SPPowerDataType?.find((entry) => entry._name === 'spbattery_information')
  if (!item) return null
  const health = item.sppower_battery_health_info ?? {}
  const charge = item.sppower_battery_charge_info ?? {}
  return {
    cycles: health.sppower_battery_cycle_count ?? null,
    capacity: parseInt(health.sppower_battery_health_maximum_capacity, 10) || null,
    condition: CONDITIONS[health.sppower_battery_health] ?? health.sppower_battery_health ?? '',
    charge: charge.sppower_battery_state_of_charge ?? null,
    charging: charge.sppower_battery_is_charging === 'TRUE',
  }
}

const parseLowPower = (output) => /lowpowermode\s+1/.test(output)
const parsePlugged = (output) => /AC Power/.test(output)

// A Apple projeta as baterias do Mac para cerca de 1000 ciclos completos.
function batteryAdvice(battery) {
  if (!battery) return []
  const out = []
  if (battery.capacity !== null && battery.capacity < 80) out.push(`A bateria guarda ${battery.capacity}% da capacidade original. Abaixo de 80% a Apple considera a troca, e o Mac pode desligar de repente ou limitar o desempenho em picos.`)
  if (battery.cycles !== null && battery.cycles >= 1000) out.push(`${battery.cycles} ciclos de carga, acima dos cerca de 1.000 para os quais ela foi projetada.`)
  return out
}

// Saída do top com -l 2: só a segunda amostra tem a energia medida de verdade.
function parseTopPower(output) {
  const sample = output.split(/^PID\s+COMMAND\s+POWER.*$/m).at(-1)
  return sample
    .split('\n')
    .map((line) => line.trim().match(/^(\d+)\s+(.+?)\s+([\d.]+)$/))
    .filter(Boolean)
    .map(([, pid, name, power]) => ({ pid: Number(pid), name, power: Number(power) }))
    .filter((item) => item.power > 0)
}

// Itens de login e de segundo plano do macOS (sfltool dumpbtm). Os "legacy" já aparecem na aba Inicialização.
function parseBtm(output) {
  return output
    .split(/\n\s+#\d+:\n/)
    .slice(1)
    .map((block) => {
      const field = (name) => block.match(new RegExp(`^\\s+${name}: (.+)$`, 'm'))?.[1]?.trim()
      const disposition = field('Disposition') ?? ''
      return {
        name: field('Name') && field('Name') !== '(null)' ? field('Name') : null,
        developer: field('Developer Name') && field('Developer Name') !== '(null)' ? field('Developer Name') : null,
        type: field('Type')?.replace(/\s*\(0x[0-9a-f]+\)/, '') ?? '',
        identifier: field('Identifier') ?? '',
        url: field('URL') && field('URL') !== '(null)' ? field('URL') : null,
        active: /\benabled\b/.test(disposition) && /\ballowed\b/.test(disposition),
        blocked: /disallowed/.test(disposition),
      }
    })
    .filter((item) => ['app', 'login item', 'agent', 'daemon'].includes(item.type) && (item.name || item.developer))
}

function parseSoftwareUpdate(output) {
  return [...output.matchAll(/\* Label: (.+)\n\s+Title: (.+?), Version: (.+?), Size: (\d+)KiB, Recommended: (\w+),( Action: (\w+),)?/g)].map((match) => ({
    label: match[1],
    title: match[2],
    version: match[3],
    size: Number(match[4]) * 1024,
    restart: match[7] === 'restart',
  }))
}

// brew outdated --json=v2: { formulae: [...], casks: [...] }
function parseBrewOutdated(json) {
  const map = (kind) => (list) => list.map((item) => ({ name: item.name, kind, installed: [].concat(item.installed_versions ?? item.installed ?? []).join(', '), current: item.current_version }))
  return [...map('formula')(json.formulae ?? []), ...map('cask')(json.casks ?? [])]
}

const parseNpmOutdated = (json: Record<string, any>) => Object.entries(json).map(([name, item]) => ({ name, installed: item.current, current: item.latest }))

const memoryUnits = { B: 1, kB: 1000, KiB: 1024, MiB: 1024 ** 2, GiB: 1024 ** 3, MB: 1e6, GB: 1e9 }
function parseDockerMemory(text) {
  const match = text?.match(/^([\d.]+)\s*(\w+)/)
  return match ? Math.round(Number(match[1]) * (memoryUnits[match[2]] ?? 1)) : 0
}

const parseJsonLines = (output) => output.split('\n').filter(Boolean).map((line) => JSON.parse(line))

export { parseBattery, parseLowPower, parsePlugged, batteryAdvice, parseTopPower, parseBtm, parseSoftwareUpdate, parseBrewOutdated, parseNpmOutdated, parseDockerMemory, parseJsonLines }