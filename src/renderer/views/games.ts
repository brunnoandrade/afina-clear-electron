views.games = {
  title: 'Jogos',
  steps: 2,
  async render(show, { call, render }) {
    const [profiles, apps] = await Promise.all([call('games.list'), call('games.apps')])

    const profileCard = (profile) => {
      // Apps já marcados continuam na lista mesmo que estejam fechados agora.
      const known = new Map(apps.map((item) => [item.id, item.name]))
      for (const id of profile.close) if (!known.has(id)) known.set(id, id)
      const chosen = new Set(profile.close)
      const check = (label, checked, onChange) => h('label', {}, h('input', { type: 'checkbox', checked, onchange: (event) => onChange(event.target.checked).catch(fail) }), label)
      return h(
        'div',
        { className: 'card', style: 'margin-bottom: 12px' },
        row(
          h('strong', { className: 'grow', textContent: profile.name, title: profile.path }),
          button('Remover', async () => (await call('games.remove', profile.id), await render()), 'danger'),
          button(
            'Jogar',
            async () => {
              const { closed, failed } = await call('games.play', profile.id)
              toast(`${closed} apps fechados.${failed.length ? ` Sem permissão ou sem resposta: ${failed.join(', ')}.` : ''}`)
            },
            'primary',
          ),
        ),
        h('p', { className: 'muted', style: 'padding: 10px 14px 6px', textContent: 'Fechar antes de jogar:' }),
        h(
          'div',
          { className: 'chips' },
          [...known].map(([id, name]) =>
            check(name, chosen.has(id), (on) => {
              if (on) chosen.add(id)
              else chosen.delete(id)
              return call('games.update', profile.id, { close: [...chosen] })
            }),
          ),
        ),
        h('div', { className: 'chips' }, check('Mostrar FPS (HUD do Metal)', profile.hud, (on) => call('games.update', profile.id, { hud: on }))),
      )
    }

    show(
      header(
        'Jogos',
        'Fecha o que você escolher e abre o jogo. O HUD de FPS não aparece em todos.',
        button('Reabrir apps fechados', async () => toast(`${await call('games.restore')} apps reabertos.`)),
        button('Adicionar jogo', async () => (await call('games.add'), await render()), 'primary'),
      ),
      profiles.length ? profiles.map(profileCard) : empty('Nenhum jogo ainda. Clique em "Adicionar jogo".'),
    )
  },
}
