const { run, runAsAdmin } = require('./run')

const LSREGISTER =
  '/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister'

const TASKS = [
  {
    id: 'dns',
    label: 'Limpar cache de DNS',
    description: 'Resolve sites que não abrem depois de uma troca de rede ou de servidor.',
    admin: true,
    action: () => runAsAdmin('/usr/bin/dscacheutil -flushcache; /usr/bin/killall -HUP mDNSResponder'),
  },
  {
    id: 'launchservices',
    label: 'Reconstruir o menu "Abrir com"',
    description: 'Remove apps duplicados ou antigos da lista de abertura de arquivos.',
    action: () => run(LSREGISTER, ['-r', '-f', '-domain', 'local', '-domain', 'user']),
  },
  {
    id: 'quicklook',
    label: 'Recriar miniaturas do Quick Look',
    description: 'Corrige pré-visualizações em branco ou desatualizadas.',
    action: () => run('/usr/bin/qlmanage', ['-r', 'cache']),
  },
  {
    id: 'fonts',
    label: 'Limpar cache de fontes',
    description: 'Corrige fontes com aparência errada. Reinicie o Mac depois.',
    action: () => run('/usr/bin/atsutil', ['databases', '-removeUser']),
  },
  {
    id: 'spotlight',
    label: 'Reindexar o Spotlight',
    description: 'Refaz a busca do zero. A indexação pode levar horas e esquentar o Mac.',
    admin: true,
    action: () => runAsAdmin('/usr/bin/mdutil -E /'),
  },
  {
    id: 'purge',
    label: 'Liberar memória inativa',
    description: 'Esvazia o cache de disco em memória. O efeito é temporário.',
    admin: true,
    action: () => runAsAdmin('/usr/sbin/purge'),
  },
  {
    id: 'verify',
    label: 'Verificar o disco',
    description: 'Só verifica, não altera nada. O Mac pode travar por alguns instantes.',
    action: () => run('/usr/sbin/diskutil', ['verifyVolume', '/']),
  },
]

function list() {
  return TASKS.map(({ action, ...task }) => task)
}

async function execute(id) {
  const task = TASKS.find((item) => item.id === id)
  if (!task) throw new Error('Tarefa desconhecida')
  const output = await task.action()
  return output.trim().split('\n').slice(-12).join('\n')
}

module.exports = { list, execute }
