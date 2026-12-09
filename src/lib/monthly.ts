/*
 * Relatório mensal automático: no primeiro acesso de cada mês, a Kai monta uma página
 * com o mês anterior (entregas, no prazo, foco, projetos, humor e hábitos) — pronta para a sua 1:1.
 */
import type { Data } from './types'
import { fmt } from './date'
import { bestStreak } from './wellbeing'

const MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
export const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
export const prevMonthKey = (now = new Date()) => monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1))
export const monthName = (key: string) => { const [y, m] = key.split('-').map(Number); return `${MES[m - 1]} de ${y}` }

export function monthlyReport(d: Data, key: string): { title: string; body: string; empty: boolean } {
  const inM = (s?: string) => !!s && s.startsWith(key)
  const done = d.tasks.filter(t => inM(t.doneAt)), created = d.tasks.filter(t => inM(t.createdAt))
  const withDue = done.filter(t => t.due), onTime = withDue.filter(t => t.doneAt! <= t.due!)
  const pct = withDue.length ? Math.round(onTime.length / withDue.length * 100) : null
  const focoMin = d.tasks.flatMap(t => t.timeLog ?? []).filter(l => inM(l.start)).reduce((s, l) => s + (new Date(l.end).getTime() - new Date(l.start).getTime()) / 60000, 0)
  const reunioes = d.events.filter(e => inM(e.date)).length
  const late = d.tasks.filter(t => t.status !== 'done' && t.due && inM(t.due))
  const byProj = d.projects.map(p => ({ p, n: done.filter(t => t.projectId === p.id).length })).filter(x => x.n).sort((a, b) => b.n - a.n)
  const moods = (d.diario ?? []).filter(x => inM(x.date)), mood = moods.length ? moods.reduce((s, x) => s + x.mood, 0) / moods.length : null
  const habs = (d.habitos ?? []).map(h => ({ h, n: h.days.filter(inM).length, best: bestStreak(h.days.filter(inM)) })).filter(x => x.n)
  const nome = monthName(key), cap = nome[0].toUpperCase() + nome.slice(1)
  const body = [
    `# Relatório de ${nome}`, '',
    `> ✨ Feito pela Kai em ${fmt(new Date().toISOString().slice(0, 10))}`, '',
    '## Resumo',
    `- **${done.length}** ${done.length === 1 ? 'entrega concluída' : 'entregas concluídas'} · ${created.length} criadas`,
    `- **${pct === null ? '—' : pct + '%'}** no prazo${withDue.length ? ` (${onTime.length} de ${withDue.length} com prazo)` : ''}`,
    `- **${Math.round(focoMin / 60 * 10) / 10}h** de foco no cronômetro · ${reunioes} ${reunioes === 1 ? 'compromisso' : 'compromissos'} na agenda`,
    ...(mood !== null ? [`- Humor médio **${mood.toFixed(1)}/5** em ${moods.length} dias registrados`] : []), '',
    '## ✓ Entregas concluídas', ...(done.length ? done.sort((a, b) => a.doneAt!.localeCompare(b.doneAt!)).map(t => `- ${t.title} — ${fmt(t.doneAt)}${t.due && t.doneAt! > t.due ? ' (com atraso)' : ''}`) : ['- —']), '',
    ...(byProj.length ? ['## Por projeto', ...byProj.map(x => `- ${x.p.name}: ${x.n}`), ''] : []),
    ...(late.length ? ['## ⚠ Ficaram pendentes', ...late.map(t => `- ${t.title} — prazo era ${fmt(t.due)}`), ''] : []),
    ...(habs.length ? ['## 🔥 Hábitos', ...habs.map(x => `- ${x.h.icon} ${x.h.name}: ${x.n} dias (melhor sequência ${x.best})`), ''] : []),
    '## Próximos passos', '- ', '',
  ].join('\n')
  return { title: `Relatório · ${cap}`, body, empty: !done.length && !created.length && !moods.length }
}
