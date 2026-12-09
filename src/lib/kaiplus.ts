/*
 * Kai+ — o que a Kai aprende sozinha olhando os SEUS dados (tudo local, sem internet):
 *  • seus horários de costume ("reunião costuma ser 14h")
 *  • quanto tempo cada tipo de tarefa leva (pelas parecidas que você já fez)
 *  • o seu ritmo de entrega → avisa o que vai atrasar ANTES de atrasar
 *  • pedidos compostos ("cria X e me lembra às 15h")
 */
import type { Data, Task } from './types'
import { addDays, iso } from './date'

const nrm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const STOP = new Set('a o as os de da do das dos e em no na nos nas um uma para pra com que por ao'.split(' '))
const words = (s: string) => nrm(s).replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(w => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w))

// ---------------- pedidos compostos ----------------
const VERBOS = '(?:cria|crie|criar|adiciona|anota|marca|marque|agenda|me lembra|me lembre|lembra|lembrete|me avisa|adia|adie|move|conclui|terminei|finalizei|gastei|paguei|abre|abra|imprime|muda|troca|planeja|faz|faca)'
/** Quebra "cria tarefa X e me lembra às 15h" em ["cria tarefa X", "me lembra às 15h"]. */
export function splitCompound(text: string): string[] {
  const re = new RegExp(`\\s*(?:;|\\s+(?:e\\s+(?:depois\\s+|tambem\\s+|também\\s+)?|depois\\s+|tamb[eé]m\\s+))(?=${VERBOS}\\b)`, 'i')
  return text.split(re).map(s => s.trim()).filter(s => s.length > 1)
}

// ---------------- horários de costume ----------------
/** Hora mais comum dos seus eventos cujo título tem essas palavras (ou de todos). */
export function usualTime(d: Data, title: string): string | undefined {
  const w = new Set(words(title)), freq = new Map<string, number>()
  const evs = d.events.filter(e => e.start && e.start !== '00:00')
  const similar = evs.filter(e => words(e.title).some(x => w.has(x)))
  for (const e of similar.length >= 2 ? similar : []) freq.set(e.start, (freq.get(e.start) ?? 0) + 1)
  const best = [...freq].sort((a, b) => b[1] - a[1])[0]
  return best && best[1] >= 2 ? best[0] : undefined
}
/** Para a tela da Kai: "suas reuniões costumam ser às 14:00". */
export function habitsOfTime(d: Data) {
  const groups = new Map<string, Map<string, number>>()
  for (const e of d.events) {
    if (!e.start || e.start === '00:00') continue
    const k = words(e.title)[0]; if (!k) continue
    const m = groups.get(k) ?? new Map(); m.set(e.start, (m.get(e.start) ?? 0) + 1); groups.set(k, m)
  }
  return [...groups].map(([k, m]) => { const [h, n] = [...m].sort((a, b) => b[1] - a[1])[0]; return { palavra: k, hora: h, vezes: n } })
    .filter(x => x.vezes >= 3).sort((a, b) => b.vezes - a.vezes).slice(0, 4)
}

// ---------------- quanto tempo leva ----------------
const worked = (t: Task) => (t.timeLog ?? []).reduce((s, l) => s + (new Date(l.end).getTime() - new Date(l.start).getTime()) / 36e5, 0)
/** Previsão em horas pelas tarefas parecidas já feitas (tempo cronometrado ou estimado). */
export function predictHours(d: Data, title: string): { horas: number; base: number } | undefined {
  const w = new Set(words(title)); if (!w.size) return
  const xs = d.tasks.filter(t => t.status === 'done').map(t => {
    const tw = words(t.title), hit = tw.filter(x => w.has(x)).length
    const h = worked(t) || t.estimate || 0
    return { sim: hit / Math.max(1, new Set([...tw, ...w]).size), h }
  }).filter(x => x.sim >= .25 && x.h > 0).sort((a, b) => b.sim - a.sim).slice(0, 5)
  if (xs.length < 2) return
  const tot = xs.reduce((s, x) => s + x.sim, 0)
  return { horas: Math.round(xs.reduce((s, x) => s + x.h * x.sim, 0) / tot * 2) / 2 || .5, base: xs.length }
}

// ---------------- risco de atraso pelo ritmo ----------------
/**
 * Mede o seu ritmo (horas entregues por dia útil nas últimas 3 semanas) e simula a fila em ordem de prazo:
 * se a soma das horas até o prazo de uma tarefa passar do que você costuma entregar até lá, ela entra no aviso.
 */
export function lateForecast(d: Data, now = new Date()) {
  const hoje = iso(now), desde = iso(addDays(now, -21))
  const feitas = d.tasks.filter(t => t.doneAt && t.doneAt >= desde && t.doneAt <= hoje)
  const util = (a: Date, b: Date) => { let n = 0; for (let x = new Date(a); x <= b; x = addDays(x, 1)) if (x.getDay() % 6) n++; return n }
  const horasFeitas = feitas.reduce((s, t) => s + (worked(t) || t.estimate || 1), 0)
  const ritmo = Math.max(.5, horasFeitas / Math.max(1, util(addDays(now, -21), now))) // h por dia útil
  const fila = d.tasks.filter(t => t.status !== 'done' && t.due && t.due >= hoje).sort((a, b) => a.due!.localeCompare(b.due!))
  let acc = 0
  const risco: { t: Task; falta: number }[] = []
  for (const t of fila) {
    acc += t.estimate || predictHours(d, t.title)?.horas || 1
    const cap = ritmo * util(now, new Date(t.due! + 'T12:00'))
    if (acc > cap) risco.push({ t, falta: Math.round((acc - cap) * 10) / 10 })
  }
  return { ritmo: Math.round(ritmo * 10) / 10, risco: risco.slice(0, 5), amostra: feitas.length }
}

// ---------------- histórico de acerto ----------------
export function pushAccuracy(hist: { d: string; a: number }[] = [], a: number, now = new Date()) {
  const d = iso(now)
  return [...hist.filter(x => x.d !== d), { d, a }].slice(-60)
}
