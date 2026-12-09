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
 *  3. Regressão logística (softmax) treinada por gradiente — aprende o peso certo de cada pista,
 *     inclusive pistas que pesam CONTRA uma intenção.
 *
 * Extras: entende negação ("não terminei" ≠ "terminei") e corrige erro de digitação comparando
 * palavras desconhecidas com o vocabulário que ela já conhece.
 *
 * Os três modelos votam; a resposta traz a intenção, a confiança e as 3 melhores alternativas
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
    if (i > 0 && (w[i - 1] === 'nao' || w[i - 1] === 'nunca' || w[i - 1] === 'sem')) add('!' + x, W.word)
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
  lr?: Record<string, Map<string, number>>
  words?: string[]
}

/** Regressão logística multinomial (poucas épocas de SGD; rápida até no celular). */
function trainLR(classes: string[], xs: Map<string, number>[], ys: string[], ws: number[], epochs = 6): Record<string, Map<string, number>> {
  const W: Record<string, Map<string, number>> = Object.fromEntries(classes.map(c => [c, new Map()]))
  const order = xs.map((_, i) => i)
  for (let ep = 0; ep < epochs; ep++) {
    const eta = .5 / (1 + ep)
    for (let i = order.length - 1; i > 0; i--) { const j = (i * 7919 + ep * 104729) % (i + 1); [order[i], order[j]] = [order[j], order[i]] }
    for (const i of order) {
      const x = xs[i], sc = classes.map(c => { let z = W[c].get('·b') ?? 0; x.forEach((v, k) => { z += v * (W[c].get(k) ?? 0) }); return z })
      const mx = Math.max(...sc), ex = sc.map(z => Math.exp(z - mx)), se = ex.reduce((a, b) => a + b, 0)
      classes.forEach((c, ci) => { const g = ((c === ys[i] ? 1 : 0) - ex[ci] / se) * eta * ws[i]; if (Math.abs(g) < 1e-4) return
        const m = W[c]; x.forEach((v, k) => m.set(k, (m.get(k) ?? 0) * .9995 + g * v)); m.set('·b', (m.get('·b') ?? 0) + g * .1) })
    }
  }
  return W
}
/** Distância de edição ≤ 1 (uma letra trocada, sobrando ou faltando). */
function near1(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1 || a === b) return false
  let i = 0, j = 0, e = 0
  while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue } if (++e > 1) return false
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++ } }
  return e + (a.length - i) + (b.length - j) <= 1
}

export function train(samples: Sample[], fast = false): Model {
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
  const lr = fast || classes.length < 2 ? undefined : trainLR(classes, vecs.map(x => { const u = new Map<string, number>(); x.v.forEach((v, k) => u.set(k, v / x.norm)); return u }), samples.map(s => s.label), samples.map(s => s.weight ?? 1), samples.length > 2500 ? 3 : 6)
  const words = [...df.keys()].filter(k => /^[a-z0-9]{4,}$/.test(k))
  return { classes, prior: Object.fromEntries(classes.map(c => [c, Math.log(count[c] / n)])), like, total, vocab: df.size, idf, vecs, lr, words }
}

const softmax = (xs: [string, number][]) => {
  const mx = Math.max(...xs.map(x => x[1])), e = xs.map(([c, v]) => [c, Math.exp(v - mx)] as [string, number]), s = e.reduce((a, [, v]) => a + v, 0)
  return Object.fromEntries(e.map(([c, v]) => [c, v / s]))
}

export interface Prediction { label?: string; conf: number; known: number; top: { label: string; p: number }[] }

/** Devolve a intenção mais provável, a confiança (0 a 1), quanto da frase o modelo conhece e as 3 melhores. */
export function predict(m: Model, text: string): Prediction {
  const f = features(text)
  // corrige erro de digitação: palavra desconhecida → a conhecida mais parecida (1 letra de diferença)
  if (m.words) for (const k of [...f.keys()]) if (/^[a-z0-9]{4,}$/.test(k) && m.idf[k] === undefined) {
    const fix = m.words.find(w => near1(k, w)); if (fix) { f.set(fix, (f.get(fix) ?? 0) + W.word * .8); if (fix.length > 5) f.set('~' + fix.slice(0, 5), (f.get('~' + fix.slice(0, 5)) ?? 0) + W.stem * .8) }
  }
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
  // 3) regressão logística
  let lrp: Record<string, number> | undefined
  if (m.lr) { const u = new Map<string, number>(); q.forEach((v, k) => u.set(k, v / qn))
    lrp = softmax(m.classes.map(c => { const Wc = m.lr![c]; let z = Wc?.get('·b') ?? 0; u.forEach((v, k) => { z += v * (Wc?.get(k) ?? 0) }); return [c, z * 4] })) }
  const mix = m.classes.map(c => { const base = (1 - a) * nb[c] + a * (ks ? (knn[c] ?? 0) / ks : 0); return { label: c, p: lrp ? .6 * base + .4 * lrp[c] : base } }).sort((x, y) => y.p - x.p)
  return { label: mix[0].label, conf: mix[0].p, known, top: mix.slice(0, 3) }
}

/** Avalia o modelo "deixando um de fora": quanto ele acerta frases que nunca viu (0 a 1). */
export function accuracy(samples: Sample[]): number {
  if (samples.length < 4) return 0
  // com muitas frases, testa uma amostra espalhada (fica rápido até no celular)
  const step = Math.max(1, Math.ceil(samples.length / 120))
  let ok = 0, n = 0
  for (let i = 0; i < samples.length; i += step) { const m = train(samples.filter((_, j) => j !== i), samples.length > 300); if (predict(m, samples[i].text).label === samples[i].label) ok++; n++ }
  return ok / n
}
