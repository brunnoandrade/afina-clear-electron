const { runPartial } = require('./run')
const { parseDu } = require('../core/parsers')

const sizeOf = async (target) => parseDu(await runPartial('/usr/bin/du', ['-sk', target]))

// Poucos de cada vez para não sufocar o disco.
async function pool(items, worker, limit = 4) {
  const results = new Array(items.length)
  let next = 0
  await Promise.all(
    Array.from({ length: limit }, async () => {
      while (next < items.length) {
        const index = next++
        results[index] = await worker(items[index])
      }
    }),
  )
  return results
}

module.exports = { sizeOf, pool }
