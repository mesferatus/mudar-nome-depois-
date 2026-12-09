import type { CalEvent, Repeat, Task } from './types'
import { parse } from './date'

/** Eventos que acontecem em um dia, incluindo as repetições (diária, semanal, mensal). */
export function eventsOn(events: CalEvent[], ds: string): CalEvent[] {
  const d = parse(ds)
  return events.filter(e => {
    if (e.date === ds) return true
    if (!e.repeat || ds < e.date || (e.until && ds > e.until)) return false
    const b = parse(e.date)
    if (e.repeat === 'diaria') return d.getDay() !== 0 && d.getDay() !== 6
    if (e.repeat === 'semanal') return d.getDay() === b.getDay()
    if (e.repeat === 'quinzenal') return Math.round((d.getTime() - b.getTime()) / 864e5) % 14 === 0
    if (e.repeat === 'mensal_semana') return d.getDay() === b.getDay() && nthOf(d) === nthOf(b)
    return d.getDate() === b.getDate()
  }).map(e => e.date === ds ? e : { ...e, date: ds })
}

/** Horas registradas no cronômetro (opcionalmente só entre duas datas ISO). */
export function hoursOf(t: Task, from?: string, to?: string) {
  return (t.timeLog ?? []).filter(l => (!from || l.start >= from) && (!to || l.start <= to))
    .reduce((s, l) => s + (new Date(l.end).getTime() - new Date(l.start).getTime()) / 3600000, 0)
}

/** Qual ocorrência do dia da semana no mês (1ª, 2ª… ; 5 = última). */
export const nthOf = (d: Date) => Math.min(5, Math.ceil(d.getDate() / 7))
const ORD = ['', '1ª', '2ª', '3ª', '4ª', 'última']
const WD = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
/** Texto da regra, ex.: "toda 1ª segunda do mês". */
export function repeatText(r: Repeat, base: Date): string {
  if (r === 'mensal_semana') return `toda ${ORD[nthOf(base)]} ${WD[base.getDay()]} do mês`
  return { diaria: 'todo dia útil', semanal: `toda ${WD[base.getDay()]}`, quinzenal: 'a cada 15 dias', mensal: `todo dia ${base.getDate()}` }[r]
}
/** Próxima data depois de base, seguindo a regra. */
export function nextDate(base: Date, r: Repeat): Date {
  const d = new Date(base)
  if (r === 'diaria') { do d.setDate(d.getDate() + 1); while (d.getDay() === 0 || d.getDay() === 6); return d }
  if (r === 'semanal') { d.setDate(d.getDate() + 7); return d }
  if (r === 'quinzenal') { d.setDate(d.getDate() + 14); return d }
  if (r === 'mensal') return new Date(base.getFullYear(), base.getMonth() + 1, Math.min(base.getDate(), new Date(base.getFullYear(), base.getMonth() + 2, 0).getDate()))
  // mesmo "nº dia da semana" no mês seguinte (5 = último)
  const n = nthOf(base), wd = base.getDay(), y = base.getFullYear(), m = base.getMonth() + 1
  if (n === 5) { const last = new Date(y, m + 1, 0); while (last.getDay() !== wd) last.setDate(last.getDate() - 1); return last }
  const first = new Date(y, m, 1); while (first.getDay() !== wd) first.setDate(first.getDate() + 1); first.setDate(first.getDate() + (n - 1) * 7); return first
}
