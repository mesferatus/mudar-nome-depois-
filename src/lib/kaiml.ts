/*
 * O "cérebro" de aprendizado de máquina da Kai: um classificador Naive Bayes de texto.
 * Treina no próprio aparelho, em milissegundos, com:
 *   • frases de exemplo de cada intenção (vêm com o app)
 *   • as frases que você ensina (ficam salvas e sincronizadas)
 * Cada palavra vira uma "pista": o modelo aprende quais palavras aparecem em cada pedido
 * e calcula a probabilidade de uma frase nova ser cada intenção. Quanto mais você ensina, melhor fica.
 */
const STOP = new Set('a o as os de da do das dos e em no na nos nas um uma pra para por com que me meu minha meus minhas eu voce kai favor ai la isso esse essa'.split(' '))
export const tokens = (s: string) => {
  const w = s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(x => x.length > 1 && !STOP.has(x))
  // palavra inteira + raiz (5 letras) para pegar variações: "atrasada/atrasadas/atrasado"
  return [...w, ...w.filter(x => x.length > 5).map(x => '~' + x.slice(0, 5))]
}

export interface Model { classes: string[]; prior: Record<string, number>; like: Record<string, Record<string, number>>; total: Record<string, number>; vocab: number }

export function train(samples: { text: string; label: string }[]): Model {
  const count: Record<string, number> = {}, words: Record<string, Record<string, number>> = {}, total: Record<string, number> = {}, vocab = new Set<string>()
  for (const s of samples) {
    count[s.label] = (count[s.label] ?? 0) + 1; words[s.label] ??= {}; total[s.label] ??= 0
    for (const t of tokens(s.text)) { words[s.label][t] = (words[s.label][t] ?? 0) + 1; total[s.label]++; vocab.add(t) }
  }
  const n = samples.length, classes = Object.keys(count)
  return { classes, prior: Object.fromEntries(classes.map(c => [c, Math.log(count[c] / n)])), like: words, total, vocab: vocab.size }
}

/** Devolve a intenção mais provável e a confiança (0 a 1). */
export function predict(m: Model, text: string): { label?: string; conf: number; known: number } {
  const tk = tokens(text); if (!tk.length || !m.classes.length) return { conf: 0, known: 0 }
  const known = tk.filter(t => m.classes.some(c => m.like[c][t])).length
  const scores = m.classes.map(c => [c, m.prior[c] + tk.reduce((s, t) => s + Math.log(((m.like[c][t] ?? 0) + 1) / (m.total[c] + m.vocab)), 0)] as const)
  const mx = Math.max(...scores.map(s => s[1])), exp = scores.map(([c, v]) => [c, Math.exp(v - mx)] as const), sum = exp.reduce((s, [, v]) => s + v, 0)
  const best = exp.reduce((a, b) => (b[1] > a[1] ? b : a))
  return { label: best[0], conf: best[1] / sum, known: known / tk.length }
}
