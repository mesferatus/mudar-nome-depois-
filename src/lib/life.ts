/*
 * Vida pessoal: gastos, metas e revisão semanal.
 */
import type { Data, Meta } from './types'
import { addDays, fmt, iso, startOfWeek } from './date'

// ---------------- gastos ----------------
export const CATS: Record<string, { icon: string; cor: string; palavras: string[] }> = {
  Mercado: { icon: '🛒', cor: '#7cc68a', palavras: ['mercado', 'supermercado', 'feira', 'hortifruti', 'padaria', 'acougue', 'atacadao', 'assai'] },
  Comida: { icon: '🍔', cor: '#ff9f6b', palavras: ['almoco', 'jantar', 'lanche', 'ifood', 'restaurante', 'pizza', 'cafe', 'hamburguer', 'sushi', 'acai', 'delivery', 'marmita'] },
  Transporte: { icon: '🚌', cor: '#7fb4ff', palavras: ['uber', '99', 'onibus', 'metro', 'gasolina', 'combustivel', 'estacionamento', 'pedagio', 'passagem', 'taxi', 'bilhete'] },
  Casa: { icon: '🏠', cor: '#c9a7ff', palavras: ['aluguel', 'luz', 'agua', 'internet', 'condominio', 'gas', 'conta', 'limpeza', 'iptu'] },
  Saúde: { icon: '💊', cor: '#ff8fab', palavras: ['farmacia', 'remedio', 'medico', 'consulta', 'exame', 'academia', 'dentista', 'terapia', 'plano'] },
  Lazer: { icon: '🎉', cor: '#ffd36b', palavras: ['cinema', 'show', 'bar', 'netflix', 'spotify', 'jogo', 'viagem', 'passeio', 'livro', 'streaming', 'festa'] },
  Compras: { icon: '🛍️', cor: '#f2a7c3', palavras: ['roupa', 'sapato', 'shopee', 'amazon', 'shein', 'presente', 'maquiagem', 'loja', 'mercado livre', 'tenis'] },
  Estudo: { icon: '📚', cor: '#8fd3c8', palavras: ['curso', 'faculdade', 'apostila', 'mensalidade', 'udemy', 'alura'] },
}
const nrm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
export function categorize(desc: string) {
  const n = nrm(desc)
  for (const [c, v] of Object.entries(CATS)) if (v.palavras.some(p => new RegExp(`\\b${p}\\b`).test(n))) return c
  return 'Outros'
}
export const catIcon = (c: string) => CATS[c]?.icon ?? '💸'
export const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

/** "gastei 35,90 no mercado" → { valor: 35.9, desc: 'mercado', cat: 'Mercado' } */
export function parseGasto(text: string) {
  const m = text.match(/(?:r\$\s*)?(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(?:reais|real|conto|pila|r\$)?/i)
  if (!m) return
  const raw = m[1], valor = /,\d{1,2}$/.test(raw) ? +raw.replace(/\./g, '').replace(',', '.') : /\.\d{3}$/.test(raw) ? +raw.replace(/\./g, '') : +raw.replace(',', '.')
  if (!valor || valor <= 0) return
  const desc = text.replace(m[0], ' ')
    .replace(/^\s*(kai,?\s*)?(eu\s+)?(gastei|paguei|comprei|torrei|foi|deu|gasto de|despesa de|registra(r)?( um)? gasto( de)?|anota( um)? gasto( de)?)\s*/i, '')
    .replace(/\b(gastei|paguei|reais|real|r\$|hoje|ontem)\b/gi, ' ')
    .replace(/^\s*(com|no|na|em|de|pra|para|pro|num|numa)\s+/i, '').replace(/\s+/g, ' ').trim()
  const d = desc || 'gasto'
  return { valor, desc: d.charAt(0).toUpperCase() + d.slice(1), cat: categorize(d) }
}

export function monthSpend(d: Data, key = iso(new Date()).slice(0, 7)) {
  const xs = (d.gastos ?? []).filter(g => g.date.startsWith(key))
  const total = xs.reduce((s, g) => s + g.valor, 0)
  const porCat = Object.entries(xs.reduce<Record<string, number>>((a, g) => { a[g.cat] = (a[g.cat] ?? 0) + g.valor; return a }, {})).sort((a, b) => b[1] - a[1])
  return { xs: xs.sort((a, b) => b.date.localeCompare(a.date)), total, porCat }
}

// ---------------- metas ----------------
/** Progresso de 0 a 1: pelo projeto (tarefas concluídas) ou pela contagem manual. */
export function goalProgress(d: Data, m: Meta) {
  if (m.done) return 1
  if (m.projectId) { const ts = d.tasks.filter(t => t.projectId === m.projectId); return ts.length ? ts.filter(t => t.status === 'done').length / ts.length : 0 }
  return m.alvo ? Math.min(1, (m.feito ?? 0) / m.alvo) : 0
}

// ---------------- revisão semanal ----------------
export function weeklyReview(d: Data, now = new Date()) {
  const ini = iso(startOfWeek(now, d.settings.weekStart ?? 1)), fim = iso(addDays(new Date(ini + 'T12:00'), 6)), prox = iso(addDays(new Date(ini + 'T12:00'), 7))
  const inW = (s?: string) => !!s && s.slice(0, 10) >= ini && s.slice(0, 10) <= fim
  const feitas = d.tasks.filter(t => inW(t.doneAt))
  const travadas = d.tasks.filter(t => t.status !== 'done' && t.due && t.due <= fim)
  const proximas = d.tasks.filter(t => t.status !== 'done' && t.due && t.due > fim && t.due <= iso(addDays(new Date(prox + 'T12:00'), 6)))
  const humor = (d.diario ?? []).filter(x => inW(x.date)), hm = humor.length ? humor.reduce((s, x) => s + x.mood, 0) / humor.length : 0
  const gasto = (d.gastos ?? []).filter(g => inW(g.date)).reduce((s, g) => s + g.valor, 0)
  const title = `Revisão da semana · ${fmt(ini)}`
  const body = [
    `# ${title}`, '', `> ✨ Montada pela Kai — complete com o que só você sabe.`, '',
    '## ✅ O que deu certo',
    ...(feitas.length ? feitas.map(t => `- ${t.title}`) : ['- (escreva aqui)']), '',
    '## 🧱 O que travou',
    ...(travadas.length ? travadas.map(t => `- ${t.title}${t.due ? ` (prazo ${fmt(t.due)})` : ''}`) : ['- Nada atrasado 🎉']), '',
    '## ➡️ Vai para a próxima semana',
    ...(proximas.length ? proximas.map(t => `- [ ] ${t.title} · ${fmt(t.due!)}`) : ['- [ ] ']), '',
    '## 💛 Como eu me senti',
    hm ? `- Humor médio: ${hm.toFixed(1)} de 5 em ${humor.length} dias` : '- (sem registro de humor)',
    gasto ? `- Gastos da semana: ${brl(gasto)}` : '', '',
    '## 🌱 Uma coisa para melhorar', '- ', '',
  ].filter(x => x !== undefined).join('\n')
  return { title, body, feitas: feitas.length, travadas: travadas.length }
}

// ---------------- compartilhar lista ----------------
/** Texto bonitinho de uma lista (para WhatsApp/Teams/e-mail). */
export function shareText(title: string, itens: { text: string; done?: boolean }[]) {
  return `📋 ${title}\n\n${itens.map(i => `${i.done ? '✅' : '⬜'} ${i.text}`).join('\n')}\n\n— enviado pelo Kairotec 🌙`
}
export async function shareList(title: string, itens: { text: string; done?: boolean }[]) {
  const text = shareText(title, itens)
  try { if (navigator.share) { await navigator.share({ title, text }); return 'shared' } } catch { /* cancelou */ return 'cancel' }
  try { await navigator.clipboard.writeText(text); return 'copied' } catch { return 'fail' }
}

// ---------------- estação (roupinhas sazonais) ----------------
export function season(now = new Date()): string | undefined {
  const m = now.getMonth() + 1, day = now.getDate()
  if (m === 12 && day >= 1) return 'natal'
  if (m === 1 && day <= 6) return 'anonovo'
  if (m === 10 && day >= 20) return 'halloween'
  if (m === 2 && day <= 28 && day >= 8) return 'carnaval'
  if (m === 6) return 'junina'
  const p = easter(now.getFullYear()), dd = (now.getTime() - p.getTime()) / 864e5
  if (dd >= -7 && dd <= 1) return 'pascoa'
  return undefined
}
/** Domingo de Páscoa (algoritmo de Meeus/Butcher). */
export function easter(y: number): Date {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451)
  const mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1
  return new Date(y, mo - 1, da)
}
