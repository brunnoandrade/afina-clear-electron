import { runPartial } from './run'
import { parseDu } from '../core/parsers'
import * as progress from './progress'
const sizeOf = async (target) => parseDu(await runPartial('/usr/bin/du', ['-sk', target]))

// Poucos de cada vez para não sufocar o disco.
async function pool(items, worker, limit = 4, label?: string) {
  const results = new Array(items.length)
  let next = 0
  let done = 0
  await Promise.all(
    Array.from({ length: limit }, async () => {
      while (next < items.length) {
        const index = next++
        results[index] = await worker(items[index])
        progress.report(++done / items.length, label)
      }
    }),
  )
  return results
}

export { sizeOf, pool }