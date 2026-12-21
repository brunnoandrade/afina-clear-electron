import { AsyncLocalStorage } from 'node:async_hooks'

// Cada chamada vinda da tela roda dentro de um contexto; qualquer código dela
// pode informar andamento sem saber quem está olhando.
type Message = { id: number; type: 'progress' | 'waiting' | 'hint'; fraction?: number; label?: string; reason?: string | null; kind?: string }
type Context = { id: number; send: (message: Message) => void }

const storage = new AsyncLocalStorage<Context>()

const track = <T>(context: Context, work: () => Promise<T>) => storage.run(context, work)

function report(fraction: number, label?: string) {
  const context = storage.getStore()
  if (context) context.send({ id: context.id, type: 'progress', fraction: Math.max(0, Math.min(1, fraction)), label })
}

// Motivo de espera que não depende do app: senha do administrador, por exemplo.
function waiting(reason: string | null) {
  const context = storage.getStore()
  if (context) context.send({ id: context.id, type: 'waiting', reason })
}

// A análise continua, mas parte dela foi bloqueada pelo macOS.
function hint(kind: string) {
  const context = storage.getStore()
  if (context) context.send({ id: context.id, type: 'hint', kind })
}

// Para comandos de um programa só, sem andamento real: avança pelo tempo esperado.
function timed(seconds: number, label: string) {
  const start = Date.now()
  report(0, label)
  const timer = setInterval(() => report(Math.min(0.95, (Date.now() - start) / (seconds * 1000)), label), 500)
  return () => clearInterval(timer)
}

// Traduz a falha do sistema em um tipo de permissão que a tela sabe explicar.
function permissionKind(message: string): string | null {
  if (/not authorized to send apple events|-1743/i.test(message)) return 'automation'
  if (/operation not permitted|EPERM|permission denied|EACCES|not authorized/i.test(message)) return 'files'
  return null
}

export { track, report, waiting, hint, timed, permissionKind }
export type { Message, Context }
