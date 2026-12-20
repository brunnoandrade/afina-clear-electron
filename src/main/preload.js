const { contextBridge, ipcRenderer } = require('electron')

const call = (channel) => (...args) => ipcRenderer.invoke(channel, ...args)

contextBridge.exposeInMainWorld('afina', {
  overview: call('system:overview'),
  kill: call('system:kill'),
  cleanup: { scan: call('cleanup:scan'), trash: call('cleanup:trash') },
  maintenance: { list: call('maintenance:list'), run: call('maintenance:run') },
  tweaks: { list: call('tweaks:list'), set: call('tweaks:set') },
  projects: {
    folders: call('projects:folders'),
    addFolder: call('projects:addFolder'),
    removeFolder: call('projects:removeFolder'),
    scan: call('projects:scan'),
    clean: call('projects:clean'),
    stop: call('projects:stop'),
  },
  games: {
    list: call('games:list'),
    apps: call('games:apps'),
    add: call('games:add'),
    update: call('games:update'),
    remove: call('games:remove'),
    play: call('games:play'),
    restore: call('games:restore'),
  },
})
