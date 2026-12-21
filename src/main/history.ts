import * as store from './store'
import { run } from './run'
import { parseVmStat, parseSwap } from '../core/parsers'
async function snapshot() {
  const [vm, swap] = await Promise.all([run('/usr/bin/vm_stat'), run('/usr/sbin/sysctl', ['vm.swapusage'])])
  return { memory: parseVmStat(vm), swap: parseSwap(swap).used }
}

const list = () => store.read('history.json', [])

let queue = Promise.resolve()
function add(entry) {
  queue = queue.then(async () => store.write('history.json', [{ time: Date.now(), ...entry }, ...(await list())].slice(0, 300)))
  return queue
}

// Registra a ação com memória e swap antes e depois, para saber se adiantou.
async function track(label, action, { measure = false } = {}) {
  const before = measure ? await snapshot() : null
  const result = await action()
  if (!measure) await add({ label })
  else {
    setTimeout(async () => add({ label, before, after: await snapshot() }), 3000)
  }
  return result
}

export { list, add, track, snapshot }