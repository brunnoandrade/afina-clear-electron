// Abre o app com dados falsos e clica nas telas. Nada no sistema é alterado.
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { _electron } = require('playwright')
const handlers = require('../channels')

test('telas e fluxos com confirmação', { timeout: 120000 }, async (t) => {
  const app = await _electron.launch({ args: [path.join(__dirname, '../..')], env: { ...process.env, AFINA_FAKE: '1' } })
  t.after(() => app.close())
  const page = await app.firstWindow()
  const errors = []
  await page.emulateMedia({ colorScheme: 'dark' })
  page.on('pageerror', (error) => errors.push(error.message))
  let answer = true
  page.on('dialog', (dialog) => (answer ? dialog.accept() : dialog.dismiss()))

  const calls = (channel) => app.evaluate((_, name) => globalThis.afinaCalls.filter((item) => item.channel === name), channel)
  const open = async (view, title) => {
    await page.click(`nav button[data-view=${view}]`)
    await page.locator('h2', { hasText: title }).waitFor()
    if (process.env.AFINA_SHOTS) await page.screenshot({ path: path.join(process.env.AFINA_SHOTS, `${view}.png`) })
  }

  await t.test('todos os canais têm resposta falsa', async () => {
    const fake = await app.evaluate(({ ipcMain }) => [...ipcMain._invokeHandlers.keys()])
    assert.deepEqual(handlers.filter((channel) => !fake.includes(channel)), [])
  })

  await t.test('todas as abas abrem', async () => {
    const views = await page.$$eval('nav button', (items) => items.map((item) => [item.dataset.view, item.textContent]))
    assert.equal(views.length, 17)
    for (const [view, title] of views) await open(view, title)
  })

  await t.test('cancelar a confirmação não encerra nada', async () => {
    await open('overview', 'Visão geral')
    answer = false
    await page.getByRole('button', { name: 'Encerrar' }).click()
    assert.equal((await calls('system.kill')).length, 0)
    answer = true
    await page.getByRole('button', { name: 'Encerrar' }).click()
    await page.waitForTimeout(1200)
    assert.deepEqual((await calls('system.kill'))[0].args, [10])
  })

  await t.test('projetos: filtro, bloqueio do que está rodando e limpeza', async () => {
    await open('projects', 'Projetos')
    await page.getByRole('button', { name: 'Analisar' }).click()
    await page.getByText('3 projetos').waitFor()
    await page.selectOption('select', '365')
    await page.getByText('2 projetos').waitFor()
    await page.getByRole('button', { name: 'Selecionar listados' }).click()
    await page.getByRole('button', { name: 'Limpar selecionados' }).click()
    await page.waitForTimeout(500)
    assert.deepEqual((await calls('projects.clean'))[0].args, [['/fake/antigo'], ['node_modules']])
  })

  await t.test('internet: medir tudo pede confirmação e trocar DNS exige confirmar', async () => {
    await open('internet', 'Internet')
    answer = false
    await page.getByRole('button', { name: 'Medir tudo' }).click()
    assert.equal((await calls('network.speed')).length, 0)
    await page.getByRole('button', { name: 'Cloudflare', exact: true }).click()
    assert.equal((await calls('network.setDns')).length, 0)
    answer = true
    await page.getByRole('button', { name: 'Medir tudo' }).click()
    await page.getByText('300 Mbps').waitFor()
    await page.getByRole('button', { name: 'Google', exact: true }).click()
    await page.waitForTimeout(300)
    assert.deepEqual((await calls('network.setDns'))[0].args, ['google'])
  })

  await t.test('ajustes: restaurar tudo pede confirmação', async () => {
    await open('tweaks', 'Ajustes')
    answer = false
    await page.getByRole('button', { name: 'Restaurar tudo que o Afina Clear mudou' }).click()
    assert.equal((await calls('tweaks.restoreAll')).length, 0)
    answer = true
    await page.getByRole('button', { name: 'Restaurar tudo que o Afina Clear mudou' }).click()
    await page.waitForTimeout(300)
    assert.equal((await calls('tweaks.restoreAll')).length, 1)
  })

  await t.test('duplicados: só Downloads tem caixa de seleção', async () => {
    await open('duplicates', 'Duplicados')
    await page.getByRole('button', { name: 'Analisar' }).click()
    await page.getByText('1 grupos').waitFor()
    await page.getByText('2 cópias').click()
    assert.equal(await page.locator('details input[type=checkbox]').count(), 1)
    await page.locator('details input[type=checkbox]').check()
    await page.getByRole('button', { name: 'Mover cópias para o Lixo' }).click()
    await page.waitForTimeout(300)
    assert.deepEqual((await calls('duplicates.clean'))[0].args, [['/fake/Downloads/a.zip']])
  })

  await t.test('alertas, docker, atualizações e navegador em uso', async () => {
    await open('report', 'Alertas e relatório')
    await page.getByLabel('Ligar alertas').check()
    await page.waitForTimeout(300)
    assert.deepEqual((await calls('alerts.set'))[0].args, [{ enabled: true }])

    await open('docker', 'Docker')
    answer = false
    await page.getByRole('button', { name: 'Parar todos' }).click()
    assert.equal((await calls('docker.stopAll')).length, 0)
    answer = true

    await open('updates', 'Atualizações')
    await page.getByRole('button', { name: 'Verificar' }).click()
    await page.getByText('macOS Exemplo').waitFor()
    await page.getByRole('button', { name: 'Atualizar' }).click()
    await page.waitForTimeout(300)
    assert.deepEqual((await calls('updates.brew'))[0].args, ['git'])

    await open('cleanup', 'Limpeza')
    await page.getByText('aberto: feche antes de limpar').waitFor()
    assert.equal(await page.getByRole('button', { name: 'Limpar', exact: true }).count(), 1)
  })

  await t.test('limpeza: nada vem marcado', async () => {
    await open('cleanup', 'Limpeza')
    await page.getByRole('button', { name: 'Analisar' }).click()
    await page.getByText('Caches de apps').click()
    assert.equal(await page.locator('details input:checked').count(), 0)
    assert.equal(await page.getByRole('button', { name: 'Mover para o Lixo' }).isVisible(), false)
  })

  assert.deepEqual(errors, [])
})
