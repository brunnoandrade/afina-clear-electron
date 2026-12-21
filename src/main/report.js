const fs = require('node:fs/promises')
const { dialog, BrowserWindow } = require('electron')
const system = require('./system')
const performance = require('./performance')
const power = require('./power')
const history = require('./history')
const store = require('./store')

const GB = 1024 ** 3
const fmt = (value) => `${(value / GB).toFixed(1).replace('.', ',')} GB`

async function build() {
  const [data, groups, entries, speeds, battery] = await Promise.all([system.overview(), performance.memoryByApp(), history.list(), store.read('speedtests.json', []), power.battery()])
  const lines = [
    `# Relatório do Mac`,
    '',
    `Gerado em ${new Date().toLocaleString('pt-BR')} pelo Afina Clear.`,
    '',
    `${data.chip}, macOS ${data.macos}, ligado há ${Math.floor(data.uptime / 86400)} dias.`,
    '',
    `## Saúde: ${data.score.value} de 100`,
    '',
    ...(data.score.issues.length ? data.score.issues.map((issue) => `- ${issue.title}. ${issue.advice}`) : ['- Nada pedindo atenção.']),
    '',
    '## Recursos',
    '',
    `- Memória: ${fmt(data.memory.used)} de ${fmt(data.memory.total)}`,
    `- Swap: ${fmt(data.swap.used)}`,
    `- Disco: ${fmt(data.disk.total - data.disk.used)} livres de ${fmt(data.disk.total)}`,
    `- Itens que sobem sozinhos: ${data.startup}`,
    battery ? `- Bateria: ${battery.capacity}% da capacidade, ${battery.cycles} ciclos, estado ${battery.condition}` : '',
    '',
    '## Apps que mais usam memória',
    '',
    ...groups.slice(0, 8).map((group) => `- ${group.name}: ${fmt(group.memory)}`),
    '',
  ]
  if (speeds[0]) lines.push('## Internet', '', `- Último teste: ${Math.round(speeds[0].down)} Mbps baixando, ${Math.round(speeds[0].up)} Mbps enviando, responsividade ${speeds[0].rpm ?? '-'} RPM`, '')
  if (entries.length) lines.push('## Ações recentes do Afina Clear', '', ...entries.slice(0, 15).map((entry) => `- ${new Date(entry.time).toLocaleString('pt-BR')}: ${entry.label}`), '')
  return lines.filter((line) => line !== undefined).join('\n')
}

async function save(event) {
  const text = await build()
  const result = await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender), {
    title: 'Salvar relatório',
    defaultPath: `relatorio-mac-${new Date().toISOString().slice(0, 10)}.md`,
    filters: [{ name: 'Markdown', extensions: ['md'] }],
  })
  if (result.canceled) return null
  await fs.writeFile(result.filePath, text)
  return result.filePath
}

module.exports = { build, save }
