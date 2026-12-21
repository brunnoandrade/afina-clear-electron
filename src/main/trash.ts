import * as path from 'node:path'
import { shell } from 'electron'
import { createTrashGuard } from '../core/guard'
import * as history from './history'
// Cada tela tem a sua trava, preenchida pela própria análise.
function createTrash(label) {
  const guard = createTrashGuard((target) => shell.trashItem(target))
  return {
    allow: guard.allow,
    async many(paths) {
      const failed = []
      let moved = 0
      for (const target of paths) {
        try {
          await guard.trash(target)
          moved += 1
        } catch (error) {
          failed.push(`${path.basename(target)} (${error.message})`)
        }
      }
      if (moved) await history.add({ label: `${label}: ${moved} itens para o Lixo` })
      return { moved, failed }
    },
  }
}

export { createTrash }