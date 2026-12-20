const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const parsers = require('../src/core/parsers')
const guard = require('../src/core/guard')

test('ps: lê uid, vírgula decimal e nomes com espaço', () => {
  const [item] = parsers.parsePs('  42   501  12,5  2048 /Applications/Foo Bar.app/Contents/MacOS/Foo Bar\n')
  assert.deepEqual([item.pid, item.uid, item.cpu, item.memory, item.name], [42, 501, 12.5, 2097152, 'Foo Bar'])
})

test('vm_stat e swap', () => {
  const vm = 'page size of 16384 bytes\nAnonymous pages: 10.\nPages purgeable: 2.\nPages wired down: 3.\nPages occupied by compressor: 1.'
  assert.equal(parsers.parseVmStat(vm), 12 * 16384)
  assert.deepEqual(parsers.parseSwap('total = 4096.00M  used = 1.50G  free = 1M'), { total: 4096 * 1024 ** 2, used: 1.5 * 1024 ** 3 })
})

test('du e lsof', () => {
  assert.equal(parsers.parseDu('10\t/x\n'), 10240)
  assert.deepEqual(parsers.parseLsof('p7\ncnode\nfcwd\nn/tmp/a\n'), [{ pid: 7, name: 'node', files: ['/tmp/a'] }])
})

test('agrupa auxiliares no app principal', () => {
  const ps = parsers.parsePs(
    '1 501 1 10 /Applications/Code.app/Contents/MacOS/Code\n2 501 1 20 /Applications/Code.app/Contents/Frameworks/Code Helper.app/Contents/MacOS/Code Helper',
  )
  const [group] = parsers.groupByApp(ps)
  assert.deepEqual([group.name, group.memory, group.pids], ['Code', 30720, [1, 2]])
})

test('encerrar: recusa sistema, outro usuário, o próprio app, launchd e PID reaproveitado', () => {
  const context = { myUid: 501, ownPids: new Set([99]) }
  const ok = { pid: 10, uid: 501, command: '/Applications/A.app/x' }
  assert.equal(guard.canKill(ok, context), true)
  for (const bad of [{ ...ok, uid: 0 }, { ...ok, pid: 99 }, { ...ok, pid: 1 }, { ...ok, command: '/System/Library/x' }]) {
    assert.equal(guard.canKill(bad, context), false)
  }
  assert.equal(guard.sameProcess('/a', { command: '/b' }), false)
  assert.equal(guard.sameProcess(undefined, undefined), false)
})

test('apagar: recusa fora da análise, pastas protegidas e atalhos', async () => {
  const home = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'afina-')))
  const moved = []
  const trash = guard.createTrashGuard(async (target) => moved.push(target), home)
  const file = path.join(home, 'lixo')
  const link = path.join(home, 'atalho')
  const key = path.join(home, '.ssh', 'id')
  await fs.writeFile(file, 'x')
  await fs.symlink(file, link)
  await fs.mkdir(path.join(home, '.ssh'))
  await fs.writeFile(key, 'x')

  await assert.rejects(trash.trash(file), /fora da última análise/)
  trash.allow([link, key, home, file])
  await assert.rejects(trash.trash(link), /Atalho/)
  await assert.rejects(trash.trash(key), /protegido/)
  await assert.rejects(trash.trash(home), /protegido/)
  await trash.trash(file)
  await assert.rejects(trash.trash(file), /fora da última análise/)
  assert.deepEqual(moved, [file])
  await fs.rm(home, { recursive: true })
})
