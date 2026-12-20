const brand = h('h1', {}, 'Afina', h('span', { textContent: '_' }))
document.querySelector('nav').append(
  brand,
  ...Object.entries(views).map(([name, view]) => {
    const item = h('button', { textContent: view.title, onclick: () => go(name) })
    item.dataset.view = name
    return item
  }),
)
go('overview')
