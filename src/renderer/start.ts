const brand = h('h1', {}, 'Afina Clear', h('span', { textContent: '_' }))

// Atualizar tudo: sempre as telas rápidas; as análises pesadas só se você marcar.
const heavy = h('input', { type: 'checkbox', id: 'heavy' })
const refreshAllBox = h(
  'div',
  { className: 'refreshall' },
  button('Atualizar tudo', () => refreshAll(heavy.checked)),
  h('div', { className: 'pbar' }, h('i')),
  h('label', { title: 'Limpeza, Duplicados, Disco, Projetos, Atualizações e testes de Internet. Pode levar alguns minutos.' }, heavy, ' Incluir análises pesadas'),
)

const themeBox = h('div', { className: 'themes', role: 'group', ariaLabel: 'Tema' })
const THEMES: [string, string][] = [['system', 'Sistema'], ['light', 'Claro'], ['dark', 'Escuro']]
for (const [mode, label] of THEMES) {
  const item = h('button', { textContent: label, onclick: async () => paintTheme((await window.afina.invoke('theme.set', mode)).mode) })
  item.dataset.mode = mode
  themeBox.append(item)
}
const paintTheme = (mode: string) => {
  for (const item of themeBox.querySelectorAll('button')) item.setAttribute('aria-pressed', String(item.dataset.mode === mode))
}
window.afina.invoke('theme.get').then((theme) => paintTheme(theme.mode))

document.querySelector('nav').append(
  brand,
  refreshAllBox,
  ...ORDER.filter((name) => views[name]).map((name) => {
    const view = views[name]
    const item = h('button', { onclick: () => go(name) }, h('span', { textContent: view.title }), h('i', { className: 'dot' }))
    item.dataset.view = name
    return item
  }),
  themeBox,
)
go('overview')
