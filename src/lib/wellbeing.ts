/*
 * Bem-estar: sequência de hábitos, humor × produtividade e conquistas (que dão roupinhas à Kai).
 */
import type { Data } from './types'
import { addDays, iso } from './date'

/** Dias seguidos (até hoje, ou até ontem se hoje ainda não foi feito). */
export function streak(days: string[], today = new Date()) {
  const set = new Set(days); let d = new Date(today), n = 0
  if (!set.has(iso(d))) d = addDays(d, -1)
  while (set.has(iso(d))) { n++; d = addDays(d, -1) }
  return n
}
export const bestStreak = (days: string[]) => {
  const s = [...new Set(days)].sort(); let best = 0, cur = 0, prev = ''
  for (const x of s) { cur = prev && iso(addDays(new Date(prev + 'T12:00'), 1)) === x ? cur + 1 : 1; best = Math.max(best, cur); prev = x }
  return best
}

/** Humor médio nos dias em que você concluiu mais vs. menos tarefas. */
export function moodInsight(d: Data) {
  const done: Record<string, number> = {}
  for (const t of d.tasks) if (t.doneAt) done[t.doneAt] = (done[t.doneAt] ?? 0) + 1
  const rows = (d.diario ?? []).map(x => ({ mood: x.mood, done: done[x.date] ?? 0 }))
  if (rows.length < 5) return null
  const avg = (xs: number[]) => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0
  const good = rows.filter(r => r.mood >= 4), bad = rows.filter(r => r.mood <= 2)
  return { dias: rows.length, mediaHumor: avg(rows.map(r => r.mood)), tarefasBons: avg(good.map(r => r.done)), tarefasRuins: avg(bad.map(r => r.done)), nBons: good.length, nRuins: bad.length }
}

/* ---------- conquistas → roupinhas da Kai ---------- */
export interface Achievement { id: string; title: string; desc: string; outfit: string; icon: string; got: boolean; progress: string }
export const OUTFITS: Record<string, string> = { nenhuma: 'Sem roupinha', fone: 'Fone de ouvido 🎧', oculos: 'Óculos escuros 😎', festa: 'Chapéu de festa 🥳', gravata: 'Gravatinha 👔', coroa: 'Coroa de rainha 👑', astronauta: 'Capacete de astronauta 🚀', flor: 'Florzinha 🌼', natal: 'Gorro de Natal 🎄', anonovo: 'Cartola de Ano-Novo 🥂', halloween: 'Chapéu de bruxa 🎃', carnaval: 'Máscara de Carnaval 🎭', junina: 'Chapéu de palha 🌽', pascoa: 'Orelhinhas de coelho 🐰', chef: 'Chapéu de chef 👩‍🍳', mago: 'Chapéu de mago 🧙', boina: 'Boina de artista 🎨' }

export function achievements(d: Data): Achievement[] {
  const doneN = d.tasks.filter(t => t.status === 'done').length
  const uso = d.settings.diasDeUso ?? [], usoSeq = streak(uso)
  const hab = Math.max(0, ...(d.habitos ?? []).map(h => bestStreak(h.days)))
  const diario = (d.diario ?? []).length, notas = d.notes.filter(n => !n.trashed).length
  const a = (id: string, title: string, desc: string, outfit: string, icon: string, cur: number, goal: number): Achievement => ({ id, title, desc, outfit, icon, got: cur >= goal, progress: `${Math.min(cur, goal)}/${goal}` })
  return [
    a('t10', 'Primeiros passos', 'Concluir 10 tarefas', 'fone', '✅', doneN, 10),
    a('u7', 'Uma semana juntas', 'Usar o app 7 dias seguidos', 'flor', '📅', Math.max(usoSeq, bestStreak(uso)), 7),
    a('h7', 'Hábito firme', 'Manter um hábito por 7 dias', 'oculos', '🔥', hab, 7),
    a('d10', 'Querido diário', 'Registrar o humor 10 vezes', 'gravata', '📔', diario, 10),
    a('t50', 'Máquina de entregas', 'Concluir 50 tarefas', 'festa', '🎉', doneN, 50),
    a('n20', 'Caderno cheio', 'Ter 20 páginas no caderno', 'astronauta', '📚', notas, 20),
    a('f10', 'Mente focada', '10 horas no cronômetro de foco', 'chef', '⏱️', Math.floor(d.tasks.reduce((s, t) => s + (t.timeLog ?? []).reduce((x, l) => x + (Date.parse(l.end) - Date.parse(l.start)) / 36e5, 0), 0)), 10),
    a('b20', 'Analista', 'Lançar 20 valores nos indicadores', 'boina', '📈', (d.kpis ?? []).reduce((s, k) => s + k.pontos.length, 0), 20),
    a('t200', 'Lenda', 'Concluir 200 tarefas', 'mago', '🧙', doneN, 200),
    a('u30', 'Melhores amigas', 'Usar o app 30 dias seguidos', 'coroa', '💛', Math.max(usoSeq, bestStreak(uso)), 30),
  ]
}
