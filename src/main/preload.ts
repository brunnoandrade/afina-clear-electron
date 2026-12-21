import { contextBridge, ipcRenderer } from 'electron'
// A tela chama afina.invoke('grupo.ação', ...). Só existem os canais registrados no main.
// track() leva um id junto, para o main mandar andamento, espera e avisos de permissão daquela chamada.
contextBridge.exposeInMainWorld('afina', {
  invoke: (channel: string, ...args: any[]) => ipcRenderer.invoke(channel, ...args),
  track: (id: number, channel: string, args: any[]) => ipcRenderer.invoke('afina:call', id, channel, args),
  onProgress: (listener: (message: any) => void) => {
    ipcRenderer.on('afina:progress', (_event, message) => listener(message))
  },
})
