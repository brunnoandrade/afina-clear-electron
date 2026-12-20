// Limpezas feitas pelas próprias ferramentas. Não passam pelo Lixo.
const os = require('node:os')
const path = require('node:path')
const { run, which } = require('./run')
const history = require('./history')
const { sizeOf } = require('./size')

const TOOLS = [
  {
    id: 'docker-images',
    label: 'Imagens do Docker sem uso',
    tool: 'docker',
    effect: 'Apaga imagens que nenhum contêiner usa. Serão baixadas ou montadas de novo. Volumes (seus bancos) não são tocados.',
    args: ['image', 'prune', '-a', '-f'],
  },
  { id: 'docker-build', label: 'Cache de build do Docker', tool: 'docker', effect: 'O próximo build fica mais lento.', args: ['builder', 'prune', '-a', '-f'] },
  { id: 'simulators', label: 'Simuladores indisponíveis', tool: 'xcrun', effect: 'Remove só simuladores de versões que o Xcode não tem mais.', args: ['simctl', 'delete', 'unavailable'] },
  { id: 'brew', label: 'Versões antigas do Homebrew', tool: 'brew', effect: 'Remove downloads e versões que já foram atualizadas.', args: ['cleanup', '--prune=all'] },
  { id: 'pnpm', label: 'Pacotes órfãos do pnpm', tool: 'pnpm', effect: 'Remove do depósito o que nenhum projeto usa.', args: ['store', 'prune'] },
]

const binary = (tool) => (tool === 'xcrun' ? '/usr/bin/xcrun' : which(tool))

async function list() {
  const docker = which('docker')
  const usage = docker
    ? await run(docker, ['system', 'df', '--format', '{{.Type}}: {{.Size}} ({{.Reclaimable}} recuperável)'], { timeout: 15000 }).catch(
        () => 'Docker não está aberto',
      )
    : ''
  const simulators = await sizeOf(path.join(os.homedir(), 'Library/Developer/CoreSimulator'))
  return { usage: usage.trim(), simulators, tools: TOOLS.filter((item) => binary(item.tool)).map(({ args, ...item }) => item) }
}

async function execute(id) {
  const item = TOOLS.find((tool) => tool.id === id)
  if (!item) throw new Error('Ação desconhecida')
  const output = await history.track(item.label, () => run(binary(item.tool), item.args, { timeout: 600000 }))
  return output.trim().split('\n').slice(-6).join('\n')
}

module.exports = { list, execute }
