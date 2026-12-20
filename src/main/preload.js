const { contextBridge, ipcRenderer } = require('electron')

// A tela chama afina.invoke('grupo.ação', ...). Só existem os canais registrados no main.
contextBridge.exposeInMainWorld('afina', { invoke: (channel, ...args) => ipcRenderer.invoke(channel, ...args) })
