// Toda ação que apaga ou encerra passa por aqui.
import * as fs from 'node:fs/promises'
import * as os from 'node:os'
import * as path from 'node:path'
const inside = (child, parent) => child === parent || child.startsWith(parent + path.sep)

// Nunca podem ser apagados, nem que apareçam em uma análise por engano.
function isProtected(target, home = os.homedir()) {
  const resolved = path.resolve(target)
  const exact = ['/', '/Users', '/Applications', '/System', '/Library', home]
  for (const name of ['Desktop', 'Documents', 'Downloads', 'Library', 'Pictures', 'Movies', 'Music', 'Library/Caches', 'Library/Containers', 'Library/Application Support', 'Library/Preferences']) {
    exact.push(path.join(home, name))
  }
  if (exact.includes(resolved)) return true
  const private_ = ['Library/Keychains', 'Library/Cookies', 'Library/Messages', 'Library/Safari', 'Pictures/Photos Library.photoslibrary', '.ssh', '.gnupg', '.aws']
  return inside(resolved, '/System') || private_.some((name) => inside(resolved, path.join(home, name)))
}

// Só aceita caminhos registrados pela última análise.
function createTrashGuard(trashItem: (target: string) => any, home?: string) {
  let allowed = new Set()
  return {
    allow(paths) {
      allowed = new Set(paths)
    },
    async trash(target) {
      if (!allowed.has(target)) throw new Error('Item fora da última análise')
      if (isProtected(target, home)) throw new Error('Item protegido')
      const stats = await fs.lstat(target)
      if (stats.isSymbolicLink()) throw new Error('Atalho não é apagado')
      // Uma pasta trocada por atalho no meio do caminho levaria a outro lugar.
      if ((await fs.realpath(target)) !== path.join(await fs.realpath(path.dirname(target)), path.basename(target))) {
        throw new Error('Caminho mudou')
      }
      await trashItem(target)
      allowed.delete(target)
    },
  }
}

// Fica de fora o que é do sistema, de outro usuário ou do próprio app.
function canKill({ pid, uid, command }, { myUid, ownPids }) {
  return pid > 1 && uid === myUid && !ownPids.has(pid) && !/^\/(System|usr\/(libexec|sbin))\//.test(command)
}

// O PID pode ter sido reaproveitado desde que a lista foi exibida.
function sameProcess(listedCommand, current) {
  return Boolean(current) && listedCommand !== undefined && current.command === listedCommand
}

export { inside, isProtected, createTrashGuard, canKill, sameProcess }