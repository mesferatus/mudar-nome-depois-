/*
 * O "cérebro" de aprendizado de máquina da Kai — um pequeno conjunto (ensemble) de modelos
 * que treina no próprio aparelho, em milissegundos, sem internet:
 *
 *  1. Naive Bayes multinomial (complementado por TF-IDF) — aprende quais pistas aparecem em cada pedido.
 *  2. Vizinhos mais próximos (k-NN por cosseno) — compara com as frases mais parecidas já vistas.
 *     As frases que VOCÊ ensinou pesam o dobro.
 *
 * Pistas (features) de cada frase:
 *  • palavras inteiras            "atrasada"
 *  • raízes (5 letras)            "~atras"  → pega atrasado/atrasadas/atrasou
 *  • pares de palavras (bigramas) "muda_prazo"
 *  • pedacinhos de 3 letras       "#atr" "#tra"… → tolera erro de digitação ("atrazada")
 *
 * Os dois modelos votam; a resposta traz a intenção, a confiança e as 3 melhores alternativas
 * (usadas no "você quis dizer…?").
 */
const STOP = new Set('a o as os de da do das dos e em no na nos nas um uma pra para por com que me meu minha meus minhas eu voce kai favor ai la isso esse essa pfv por favor ta'.split(' '))
const W = { word: 1, stem: 1, bi: .4, tri: .4 }

/** Sinônimos → uma palavra só: o modelo aprende "tarefa" uma vez e entende "atividade", "pendência"… */
const SYN: Record<string, string> = Object.fromEntries(Object.entries({
  tarefa: 'atividade pendencia task demanda afazer coisa coisas tarefas atividades pendencias demandas',
  reuniao: 'call meet meeting alinhamento daily encontro reunioes',
  atrasado: 'atrasada atrasadas atrasados vencida vencidas vencido devendo passou tras',
  agenda: 'compromisso compromissos calendario marcado agendado',
  hoje: 'agora hj',
  gastar: 'gastei gasto gastos paguei pagar comprei torrei despesa despesas financas dinheiro grana',
  lembrar: 'lembra lembre lembrete avisa avise cutuca chama notifica esquecer',
  focar: 'foco concentrar concentracao pomodoro procrastinar cronometro',
  terminar: 'terminei acabei finalizei conclui feito pronto resolvido entreguei fechei enviei',
  adiar: 'adia empurra prorroga remarca atrasa joga posterga',
  resumo: 'status report relatorio atualizacao',
  meta: 'metas objetivo objetivos okr',
  semana: 'semanal semanas',
}).flatMap(([k, v]) => v.split(' ').map(w => [w, k])))
const clean = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(x => x.length > 1 && !STOP.has(x)).map(x => SYN[x] ?? x)

/** Pistas com peso de uma frase. */
export function features(s: string): Map<string, number> {
  const w = clean(s), f = new Map<string, number>()
  const add = (k: string, v: number) => f.set(k, (f.get(k) ?? 0) + v)
  w.forEach((x, i) => {
    add(x, W.word)
    if (x.length > 5) add('~' + x.slice(0, 5), W.stem)
    if (i > 0) add(w[i - 1] + '_' + x, W.bi)
    if (x.length > 3) for (let j = 0; j + 3 <= x.length; j++) add('#' + x.slice(j, j + 3), W.tri)
  })
  return f
}
/** Compatibilidade: lista simples de pistas (palavras + raízes). */
export const tokens = (s: string) => { const w = clean(s); return [...w, ...w.filter(x => x.length > 5).map(x => '~' + x.slice(0, 5))] }

type Sample = { text: string; label: string; weight?: number }
export interface Model {
  classes: string[]
  prior: Record<string, number>
  like: Record<string, Record<string, number>>
  total: Record<string, number>
  vocab: number
  idf: Record<string, number>
  vecs: { label: string; v: Map<string, number>; norm: number; weight: number }[]
}

export function train(samples: Sample[]): Model {
  const count: Record<string, number> = {}, like: Record<string, Record<string, number>> = {}, total: Record<string, number> = {}
  const df = new Map<string, number>(), feats = samples.map(s => features(s.text))
  feats.forEach(f => f.forEach((_, k) => df.set(k, (df.get(k) ?? 0) + 1)))
  const N = samples.length, idf: Record<string, number> = {}
  df.forEach((n, k) => { idf[k] = Math.log(1 + N / n) })
  samples.forEach((s, i) => {
    const wt = s.weight ?? 1
    count[s.label] = (count[s.label] ?? 0) + wt; like[s.label] ??= {}; total[s.label] ??= 0
    feats[i].forEach((v, k) => { const x = v * idf[k] * wt; like[s.label][k] = (like[s.label][k] ?? 0) + x; total[s.label] += x })
  })
  const classes = Object.keys(count), n = classes.reduce((s, c) => s + count[c], 0)
  const vecs = samples.map((s, i) => {
    const v = new Map<string, number>(); feats[i].forEach((x, k) => v.set(k, x * idf[k]))
    return { label: s.label, v, norm: Math.hypot(...v.values()) || 1, weight: s.weight ?? 1 }
  })
  return { classes, prior: Object.fromEntries(classes.map(c => [c, Math.log(count[c] / n)])), like, total, vocab: df.size, idf, vecs }
}

const softmax = (xs: [string, number][]) => {
  const mx = Math.max(...xs.map(x => x[1])), e = xs.map(([c, v]) => [c, Math.exp(v - mx)] as [string, number]), s = e.reduce((a, [, v]) => a + v, 0)
  return Object.fromEntries(e.map(([c, v]) => [c, v / s]))
}

export interface Prediction { label?: string; conf: number; known: number; top: { label: string; p: number }[] }

/** Devolve a intenção mais provável, a confiança (0 a 1), quanto da frase o modelo conhece e as 3 melhores. */
export function predict(m: Model, text: string): Prediction {
  const f = features(text)
  if (!f.size || !m.classes.length) return { conf: 0, known: 0, top: [] }
  const words = [...f.keys()].filter(k => !k.startsWith('#'))
  const known = words.length ? words.filter(k => m.idf[k] !== undefined).length / words.length : 0
  // 1) Naive Bayes (pistas desconhecidas são ignoradas)
  const nb = softmax(m.classes.map(c => [c, m.prior[c] + [...f].reduce((s, [k, v]) => m.idf[k] === undefined ? s : s + v * Math.log(((m.like[c][k] ?? 0) + .1) / (m.total[c] + .1 * m.vocab)), 0)]))
  // 2) k-NN por cosseno
  const q = new Map<string, number>(); f.forEach((v, k) => { if (m.idf[k] !== undefined) q.set(k, v * m.idf[k]) })
  const qn = Math.hypot(...q.values()) || 1
  const sims = m.vecs.map(s => { let dot = 0; q.forEach((v, k) => { const x = s.v.get(k); if (x) dot += v * x }); return { label: s.label, sim: dot / (qn * s.norm) * s.weight } }).sort((a, b) => b.sim - a.sim).slice(0, 5)
  const knn: Record<string, number> = {}; let ks = 0
  sims.forEach(s => { if (s.sim > 0) { knn[s.label] = (knn[s.label] ?? 0) + s.sim; ks += s.sim } })
  const best = sims[0]?.sim ?? 0
  // voto: NB + kNN (o kNN só pesa se achou algo parecido)
  const a = Math.min(.6, best)
  const mix = m.classes.map(c => ({ label: c, p: (1 - a) * nb[c] + a * (ks ? (knn[c] ?? 0) / ks : 0) })).sort((x, y) => y.p - x.p)
  return { label: mix[0].label, conf: mix[0].p, known, top: mix.slice(0, 3) }
}

/** Avalia o modelo "deixando um de fora": quanto ele acerta frases que nunca viu (0 a 1). */
export function accuracy(samples: Sample[]): number {
  if (samples.length < 4) return 0
  // com muitas frases, testa uma amostra espalhada (fica rápido até no celular)
  const step = Math.max(1, Math.ceil(samples.length / 120))
  let ok = 0, n = 0
  for (let i = 0; i < samples.length; i += step) { const m = train(samples.filter((_, j) => j !== i)); if (predict(m, samples[i].text).label === samples[i].label) ok++; n++ }
  return ok / n
}
