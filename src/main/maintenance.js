const os = require('node:os')
const path = require('node:path')
const fs = require('node:fs/promises')
const { shell } = require('electron')
const { run, runAsAdmin } = require('./run')
const history = require('./history')

async function mailIndex() {
  const mail = path.join(os.homedir(), 'Library/Mail')
  const versions = await fs.readdir(mail).catch((error) => {
    throw new Error(error.code === 'EPERM' ? 'Dê Acesso Total ao Disco ao app nos Ajustes do Sistema' : 'O Mail não está configurado')
  })
  if ((await run('/bin/ps', ['-Ao', 'comm='])).includes('/Mail.app/')) throw new Error('Feche o Mail antes')
  let count = 0
  for (const version of versions.filter((name) => /^V\d+$/.test(name))) {
    const data = path.join(mail, version, 'MailData')
    for (const name of await fs.readdir(data).catch(() => [])) {
      // Só o índice, que o Mail recria. As mensagens ficam onde estão.
      if (name.startsWith('Envelope Index')) {
        await shell.trashItem(path.join(data, name))
        count += 1
      }
    }
  }
  return `${count} arquivos de índice no Lixo. Abra o Mail para recriar.`
}

async function snapshots() {
  const output = await run('/usr/bin/tmutil', ['listlocalsnapshots', '/'])
  return [...output.matchAll(/\d{4}-\d{2}-\d{2}-\d{6}/g)].map((match) => match[0])
}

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
    id: 'smart',
    label: 'Saúde do SSD (S.M.A.R.T.)',
    description: 'Só consulta o estado informado pelo disco.',
    action: async () => (await run('/usr/sbin/diskutil', ['info', 'disk0'])).match(/SMART Status:.*/)?.[0] ?? 'Sem informação',
  },
  {
    id: 'snapshots',
    label: 'Apagar snapshots locais',
    description: 'Libera espaço preso pelo Time Machine. Você perde os pontos de restauração locais.',
    warning: true,
    admin: true,
    action: async () => {
      const dates = await snapshots()
      if (!dates.length) return 'Não há snapshots locais.'
      // As datas passaram pela expressão regular, então são seguras no comando.
      await runAsAdmin(dates.map((date) => `/usr/bin/tmutil deletelocalsnapshots ${date}`).join('; '))
      return `${dates.length} snapshots apagados.`
    },
  },
  {
    id: 'mail',
    label: 'Reconstruir o índice do Mail',
    description: 'Para Mail lento ou com busca errada. As mensagens não são tocadas.',
    warning: true,
    action: mailIndex,
  },
  {
    id: 'trash',
    label: 'Esvaziar o Lixo',
    description: 'Apaga de vez tudo que está no Lixo. Não dá para desfazer.',
    warning: true,
    action: () => run('/usr/bin/osascript', ['-e', 'tell application "Finder" to empty trash']),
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
  const output = await history.track(task.label, task.action, { measure: id === 'purge' })
  return output.trim().split('\n').slice(-12).join('\n')
}

module.exports = { list, execute }
