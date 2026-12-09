import type { Data, Note, Prop, Kpi } from './types'
import { lateForecast } from './kaiplus'

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const toMin = (hm: string) => { const [h, m] = hm.split(':').map(Number); return h * 60 + (m || 0) }
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

/** Resumo da manhã que a Kai fala/mostra ao abrir o app no dia. */
export function morningBrief(d: Data, now = new Date()): string {
  const hoje = iso(now), nome = d.settings.userName?.split(' ')[0]
  const h = now.getHours(), oi = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
  const open = d.tasks.filter(t => t.status !== 'done')
  const due = open.filter(t => t.due === hoje), late = open.filter(t => t.due && t.due < hoje)
  const ev = d.events.filter(e => e.date === hoje).sort((a, b) => a.start.localeCompare(b.start))
  const parts = [`${oi}${nome ? ', ' + nome : ''}!`]
  if (!due.length && !ev.length && !late.length) parts.push('Hoje está livre. Ótimo dia para adiantar algo importante.')
  else {
    if (due.length) parts.push(`Você tem ${due.length} ${due.length === 1 ? 'entrega' : 'entregas'} hoje${due.length <= 2 ? ': ' + due.map(t => t.title).join(' e ') : ''}.`)
    if (ev.length) parts.push(`${ev.length === 1 ? 'Um compromisso' : ev.length + ' compromissos'}, o primeiro às ${ev[0].start}${ev.length === 1 ? ' — ' + ev[0].title : ''}.`)
    if (late.length) parts.push(`E ${late.length} ${late.length === 1 ? 'coisa atrasada' : 'coisas atrasadas'} esperando você.`)
  }
  try { const f = lateForecast(d, now); if (f.risco.length) parts.push(`No seu ritmo, ${f.risco[0].t.title} pode atrasar.`) } catch { /* sem dados */ }
  return parts.join(' ')
}

/** Horários livres do dia (entre inicio e fim), descontando compromissos. */
export function freeSlots(d: Data, day: string, from = '08:00', to = '18:00', minLen = 45): { start: string; end: string }[] {
  const busy = d.events.filter(e => e.date === day).map(e => [toMin(e.start), toMin(e.end)] as const).sort((a, b) => a[0] - b[0])
  const out: { start: string; end: string }[] = []
  let cur = toMin(from); const end = toMin(to)
  const now = new Date(); if (day === iso(now)) cur = Math.max(cur, Math.ceil((now.getHours() * 60 + now.getMinutes()) / 15) * 15)
  for (const [s, e] of busy) { if (s - cur >= minLen) out.push({ start: hm(cur), end: hm(s) }); cur = Math.max(cur, e) }
  if (end - cur >= minLen) out.push({ start: hm(cur), end: hm(end) })
  return out
}

/** Sugere blocos de foco: as tarefas mais urgentes nos horários livres (até 2h por bloco). */
export function suggestFocus(d: Data, day: string): { taskId: string; title: string; start: string; end: string }[] {
  const tasks = d.tasks.filter(t => t.status !== 'done').sort((a, b) => {
    const pa = { alta: 0, media: 1, baixa: 2 }[a.priority], pb = { alta: 0, media: 1, baixa: 2 }[b.priority]
    return (a.due ?? '9999').localeCompare(b.due ?? '9999') || pa - pb
  })
  const out: { taskId: string; title: string; start: string; end: string }[] = []
  let i = 0
  for (const s of freeSlots(d, day)) {
    let cur = toMin(s.start); const end = toMin(s.end)
    while (i < tasks.length && end - cur >= 45) {
      const len = Math.min(120, Math.max(45, Math.round((tasks[i].estimate ?? 1) * 60 / 15) * 15), end - cur)
      out.push({ taskId: tasks[i].id, title: tasks[i].title, start: hm(cur), end: hm(cur + len) })
      cur += len + 15; i++
    }
    if (out.length >= 4) break
  }
  return out.slice(0, 4)
}

/** Humor × entregas por dia no mês (para o gráfico). */
export function moodVsDone(d: Data, days = 30, now = new Date()): { date: string; mood?: number; done: number }[] {
  return Array.from({ length: days }, (_, i) => {
    const x = new Date(now); x.setDate(x.getDate() - (days - 1 - i)); const ds = iso(x)
    return { date: ds, mood: d.diario?.find(e => e.date === ds)?.mood, done: d.tasks.filter(t => t.doneAt?.startsWith(ds)).length }
  })
}

/** Correlação simples (−1 a 1) entre humor e entregas. */
export function correl(rows: { mood?: number; done: number }[]): number | null {
  const r = rows.filter(x => x.mood !== undefined) as { mood: number; done: number }[]
  if (r.length < 5) return null
  const mx = r.reduce((a, b) => a + b.mood, 0) / r.length, my = r.reduce((a, b) => a + b.done, 0) / r.length
  let n = 0, dx = 0, dy = 0
  for (const x of r) { n += (x.mood - mx) * (x.done - my); dx += (x.mood - mx) ** 2; dy += (x.done - my) ** 2 }
  return dx && dy ? n / Math.sqrt(dx * dy) : 0
}

/** Situação de um indicador: último valor, variação e se bate a meta. */
export function kpiStatus(k: Kpi) {
  const p = [...k.pontos].sort((a, b) => a.date.localeCompare(b.date))
  const last = p[p.length - 1], prev = p[p.length - 2]
  const delta = last && prev ? last.v - prev.v : undefined
  const bom = k.meta === undefined || !last ? undefined : (k.maiorMelhor ?? true) ? last.v >= k.meta : last.v <= k.meta
  return { last, delta, bom, serie: p }
}

/* ---------- fórmulas nos bancos de dados ---------- */
/** Avalia uma fórmula tipo `Horas * Valor` ou `prop("Horas") + 2` (só números, + − × ÷, parênteses e funções simples). */
export function evalFormula(expr: string, row: Note, props: Prop[]): number | string | undefined {
  if (!expr.trim()) return undefined
  const byName = (n: string) => props.find(p => p.name.toLowerCase() === n.trim().toLowerCase())
  const valOf = (n: string): number => {
    if (n.toLowerCase() === 'hoje') return Math.floor(Date.now() / 864e5)
    const p = byName(n); if (!p) throw new Error(`não existe “${n}”`)
    const v = row.props?.[p.id]
    if (p.type === 'date' && typeof v === 'string') return Math.floor(new Date(v + 'T12:00').getTime() / 864e5)
    if (p.type === 'checkbox') return v ? 1 : 0
    const n2 = typeof v === 'number' ? v : Number(v); return isNaN(n2) ? 0 : n2
  }
  // tokenizador
  const names = props.map(p => p.name).sort((a, b) => b.length - a.length)
  const toks: (string | number)[] = []; let s = expr.replace(/prop\(\s*"([^"]+)"\s*\)/gi, (_, n) => `\u00ab${n}\u00bb`)
  while (s.length) {
    s = s.replace(/^\s+/, ''); if (!s) break
    let m: RegExpMatchArray | null
    if ((m = s.match(/^\u00ab([^\u00bb]+)\u00bb/))) { toks.push(valOf(m[1])); s = s.slice(m[0].length); continue }
    if ((m = s.match(/^\d+(?:[.,]\d+)?/))) { toks.push(Number(m[0].replace(',', '.'))); s = s.slice(m[0].length); continue }
    if ((m = s.match(/^(min|max|arred|abs)\s*\(/i))) { toks.push(m[1].toLowerCase()); toks.push('('); s = s.slice(m[0].length); continue }
    if ('+-*/(),×÷'.includes(s[0])) { toks.push(s[0] === '×' ? '*' : s[0] === '÷' ? '/' : s[0]); s = s.slice(1); continue }
    const nm = [...names, 'hoje'].find(n => s.toLowerCase().startsWith(n.toLowerCase()))
    if (nm) { toks.push(valOf(nm)); s = s.slice(nm.length); continue }
    return 'erro: ' + s.slice(0, 12)
  }
  let i = 0
  const peek = () => toks[i], next = () => toks[i++]
  const expr0 = (): number => { let v = term(); while (peek() === '+' || peek() === '-') { const o = next(); const r = term(); v = o === '+' ? v + r : v - r } return v }
  const term = (): number => { let v = fac(); while (peek() === '*' || peek() === '/') { const o = next(); const r = fac(); v = o === '*' ? v * r : r === 0 ? NaN : v / r } return v }
  const fac = (): number => {
    const t = next()
    if (t === '-') return -fac()
    if (typeof t === 'number') return t
    if (t === '(') { const v = expr0(); if (next() !== ')') throw new Error(')'); return v }
    if (t === 'min' || t === 'max' || t === 'arred' || t === 'abs') {
      next(); const args = [expr0()]; while (peek() === ',') { next(); args.push(expr0()) } if (next() !== ')') throw new Error(')')
      return t === 'min' ? Math.min(...args) : t === 'max' ? Math.max(...args) : t === 'abs' ? Math.abs(args[0]) : Math.round(args[0] * 10 ** (args[1] ?? 0)) / 10 ** (args[1] ?? 0)
    }
    throw new Error('fórmula incompleta')
  }
  try { const v = expr0(); if (i < toks.length) return 'erro'; return isFinite(v) ? Math.round(v * 100) / 100 : 'erro: divisão por zero' }
  catch (e) { return 'erro: ' + (e instanceof Error ? e.message : '') }
}

/* ---------- CSV → banco de dados ---------- */
export function parseCsv(text: string): string[][] {
  const sep = (text.split('\n')[0].match(/;/g)?.length ?? 0) > (text.split('\n')[0].match(/,/g)?.length ?? 0) ? ';' : text.includes('\t') ? '\t' : ','
  const rows: string[][] = []; let row: string[] = [], cell = '', q = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++ } else if (c === '"') q = false; else cell += c }
    else if (c === '"') q = true
    else if (c === sep) { row.push(cell); cell = '' }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); if (row.some(x => x.trim())) rows.push(row); row = []; cell = '' }
    else cell += c
  }
  row.push(cell); if (row.some(x => x.trim())) rows.push(row)
  return rows.map(r => r.map(x => x.trim()))
}

/** Adivinha o tipo de cada coluna do CSV. */
export function guessCol(vals: string[]): { type: Prop['type']; conv: (v: string) => string | number | boolean | undefined } {
  const f = vals.filter(Boolean)
  const br = (v: string) => { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(v); return m ? `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : undefined }
  const num = (v: string) => Number(v.replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.').replace(/[R$%\s]/g, ''))
  if (f.length && f.every(v => br(v))) return { type: 'date', conv: v => br(v) }
  if (f.length && f.every(v => /^(sim|não|nao|true|false|x|)$/i.test(v))) return { type: 'checkbox', conv: v => /^(sim|true|x)$/i.test(v) }
  if (f.length && f.every(v => !isNaN(num(v)))) return { type: 'number', conv: v => v ? num(v) : undefined }
  const uniq = new Set(f)
  if (f.length >= 4 && uniq.size <= Math.max(3, f.length / 3) && uniq.size <= 12) return { type: 'select', conv: v => v || undefined }
  return { type: 'text', conv: v => v || undefined }
}

/** PIN do cadeado (hash simples, só para não guardar o número puro). */
export async function hashPin(pin: string): Promise<string> {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('kairotec:' + pin))
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('')
}

/** Lê linhas de indicadores de uma planilha: colunas Data, Indicador, Valor (ou uma coluna por indicador). */
export function kpiRows(rows: string[][]): { nome: string; date: string; v: number }[] {
  if (rows.length < 2) return []
  const h = rows[0].map(x => x.toLowerCase())
  const di = h.findIndex(x => /data|dia|date|m[eê]s/.test(x)); if (di < 0) return []
  const date = (v: string) => (guessCol([v]).type === 'date' ? guessCol([v]).conv(v) : undefined) as string | undefined
  const num = (v: string) => Number(v.replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.').replace(/[R$%\s]/g, ''))
  const ni = h.findIndex(x => /indicador|kpi|nome|m[eé]trica/.test(x)), vi = h.findIndex(x => /^valor|value|resultado/.test(x))
  const out: { nome: string; date: string; v: number }[] = []
  for (const r of rows.slice(1)) {
    const d = date(r[di] ?? ''); if (!d) continue
    if (ni >= 0 && vi >= 0) { const v = num(r[vi] ?? ''); if (r[ni] && !isNaN(v)) out.push({ nome: r[ni], date: d, v }) }
    else rows[0].forEach((name, c) => { if (c === di || !name) return; const v = num(r[c] ?? ''); if (r[c] && !isNaN(v)) out.push({ nome: name, date: d, v }) })
  }
  return out
}
