import { shell } from 'electron'

// Só abre painéis fixos dos Ajustes do Sistema; o tipo vem de uma lista, nunca de texto livre.
const PANES = {
  files: 'x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles',
  automation: 'x-apple.systempreferences:com.apple.preference.security?Privacy_Automation',
}

async function open(kind: string) {
  const url = PANES[kind] ?? PANES.files
  await shell.openExternal(url)
  return true
}

export { open }
