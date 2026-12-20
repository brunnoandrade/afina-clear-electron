// Nota de 0 a 100 com regras visíveis: cada desconto vira uma recomendação.
const GB = 1024 ** 3

function score({ memory, swap, disk, thermal, startup, uptime, battery }) {
  const issues = []
  const add = (points, title, advice, view) => points > 0 && issues.push({ points, title, advice, view })

  const used = memory.used / memory.total
  add(used > 0.85 ? 20 : used > 0.75 ? 10 : 0, `Memória em ${Math.round(used * 100)}%`, 'Encerre os apps que mais ocupam memória.', 'performance')
  add(swap.used > 4 * GB ? 25 : swap.used > 1.5 * GB ? 15 : swap.used > 0.5 * GB ? 5 : 0, `Swap de ${(swap.used / GB).toFixed(1).replace('.', ',')} GB`, 'O Mac está usando o SSD como memória. Feche apps pesados ou reinicie.', 'performance')
  const free = 1 - disk.used / disk.total
  add(free < 0.1 ? 25 : free < 0.2 ? 10 : 0, `Só ${Math.round(free * 100)}% de disco livre`, 'Libere espaço em Limpeza, Projetos ou Disco.', 'cleanup')
  add(thermal.throttled ? 15 : 0, 'Processador limitado por calor', 'Veja o que está consumindo processador.', 'overview')
  add(startup > 10 ? 15 : startup > 5 ? 8 : 0, `${startup} itens sobem sozinhos`, 'Desative o que você não usa todo dia.', 'startup')
  add(uptime > 14 * 86400 ? 10 : uptime > 7 * 86400 ? 5 : 0, `Ligado há ${Math.floor(uptime / 86400)} dias`, 'Reiniciar libera memória e swap.', 'overview')

  const capacity = battery?.capacity ?? 100
  add(capacity < 70 ? 10 : capacity < 80 ? 5 : 0, `Bateria com ${capacity}% da capacidade`, 'Veja a aba Energia. A troca pode devolver autonomia e estabilidade.', 'power')

  issues.sort((a, b) => b.points - a.points)
  return { value: Math.max(0, 100 - issues.reduce((sum, item) => sum + item.points, 0)), issues }
}

module.exports = { score }
