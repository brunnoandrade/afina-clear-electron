const brand = h('h1', {}, 'Afina Clear', h('span', { textContent: '_' }))
document.querySelector('nav').append(
  brand,
  ...ORDER.filter((name) => views[name]).map((name) => {
    const view = views[name]
    const item = h('button', { textContent: view.title, onclick: () => go(name) })
    item.dataset.view = name
    return item
  }),
)
go('overview')
