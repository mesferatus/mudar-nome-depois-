import type { Data, Task, Project } from './types'
import { iso, addDays, parse } from './date'

/* ---------- modelos de projeto ---------- */
export interface ProjTemplate { id: string; name: string; icon: string; color: string; tasks: { title: string; dia: number; horas?: number; prioridade?: Task['priority'] }[] }
export const PROJ_TEMPLATES: ProjTemplate[] = [
  { id: 'fechamento', name: 'Fechamento do mês', icon: '📅', color: '#e6a87c', tasks: [
    { title: 'Conferir lançamentos do mês', dia: 0, horas: 2 }, { title: 'Conciliar estoque físico x sistema', dia: 1, horas: 3, prioridade: 'alta' },
    { title: 'Atualizar indicadores (OTIF, lead time)', dia: 2, horas: 2 }, { title: 'Montar relatório do mês', dia: 3, horas: 2 },
    { title: 'Enviar relatório para o gestor', dia: 4, horas: .5, prioridade: 'alta' }] },
  { id: 'inventario', name: 'Inventário', icon: '📦', color: '#9fcf9a', tasks: [
    { title: 'Planejar contagem e equipes', dia: 0, horas: 2 }, { title: 'Congelar movimentações', dia: 2, horas: 1, prioridade: 'alta' },
    { title: 'Contagem', dia: 3, horas: 6, prioridade: 'alta' }, { title: 'Recontagem das divergências', dia: 4, horas: 3 }, { title: 'Ajustes e relatório final', dia: 5, horas: 2 }] },
  { id: 'dashboard', name: 'Novo painel de BI', icon: '📊', color: '#b9c7e8', tasks: [
    { title: 'Levantar perguntas com o gestor', dia: 0, horas: 1 }, { title: 'Mapear fontes de dados', dia: 1, horas: 2 },
    { title: 'Modelar dados', dia: 3, horas: 4 }, { title: 'Construir visuais', dia: 5, horas: 4 }, { title: 'Validar com usuários', dia: 7, horas: 1 }, { title: 'Publicar e documentar', dia: 8, horas: 1 }] },
  { id: 'fornecedor', name: 'Novo fornecedor', icon: '🤝', color: '#f0c27a', tasks: [
    { title: 'Cotação com 3 fornecedores', dia: 0, horas: 2 }, { title: 'Avaliar propostas', dia: 3, horas: 1 }, { title: 'Cadastro no sistema', dia: 5, horas: 1 },
    { title: 'Primeiro pedido piloto', dia: 7, horas: 1 }, { title: 'Avaliar entrega do piloto (OTIF)', dia: 14, horas: 1 }] },
  { id: 'viagem', name: 'Viagem / evento', icon: '✈️', color: '#c9a7ff', tasks: [
    { title: 'Reservar passagem e hotel', dia: 0, horas: 1 }, { title: 'Preparar materiais', dia: 3, horas: 2 }, { title: 'Confirmar agenda', dia: 5, horas: .5 }, { title: 'Relatório da viagem', dia: 9, horas: 1 }] },
]
/** Cria projeto + tarefas encadeadas (cada uma depende da anterior) a partir do modelo. */
export function applyTemplate(d: Data, t: ProjTemplate, start: string, uid: () => string): Data {
  const p: Project = { id: uid(), name: t.name, color: t.color }
  const now = new Date().toISOString(); let prev: string | undefined
  const tasks: Task[] = t.tasks.map(x => { const id = uid(); const due = iso(addDays(parse(start), x.dia))
    const task: Task = { id, title: x.title, projectId: p.id, status: 'todo', priority: x.prioridade ?? 'media', due, estimate: x.horas, tags: [], createdAt: now, ...(prev ? { dependeDe: [prev] } : {}) }
    prev = id; return task })
  return { ...d, projects: [...d.projects, p], tasks: [...d.tasks, ...tasks] }
}

/* ---------- dependências ---------- */
/** Tarefas bloqueadas (esperando outra) e riscos (a anterior atrasou e empurra esta). */
export function dependencyIssues(d: Data, today = iso(new Date())) {
  const byId = new Map(d.tasks.map(t => [t.id, t]))
  const bloqueadas: { t: Task; espera: Task[] }[] = [], riscos: { t: Task; por: Task }[] = []
  for (const t of d.tasks) {
    if (t.status === 'done' || !t.dependeDe?.length) continue
    const esp = t.dependeDe.map(id => byId.get(id)).filter((x): x is Task => !!x && x.status !== 'done')
    if (esp.length) bloqueadas.push({ t, espera: esp })
    const late = esp.find(x => x.due && (x.due < today || (t.due && x.due >= t.due)))
    if (late) riscos.push({ t, por: late })
  }
  return { bloqueadas, riscos }
}
export const isBlocked = (d: Data, t: Task) => !!t.dependeDe?.some(id => { const x = d.tasks.find(y => y.id === id); return x && x.status !== 'done' })

/* ---------- procrastinação ---------- */
/** Tarefas adiadas 3+ vezes: a Kai sugere quebrar em partes menores. */
export const procrastinated = (d: Data) => d.tasks.filter(t => t.status !== 'done' && (t.adiamentos ?? 0) >= 3 && !(t.checklist?.length))
  .sort((a, b) => (b.adiamentos ?? 0) - (a.adiamentos ?? 0))
/** Sugestão de passos para começar uma tarefa grande. */
export function splitSteps(title: string): string[] {
  const t = title.toLowerCase()
  if (/relat[óo]rio|report|apresenta/.test(t)) return ['Juntar os números', 'Escrever o rascunho (15 min)', 'Revisar e formatar', 'Enviar']
  if (/painel|dashboard|bi\b|power ?bi/.test(t)) return ['Definir 3 perguntas que o painel responde', 'Pegar os dados', 'Fazer o primeiro gráfico', 'Ajustar e publicar']
  if (/planilha|excel|base/.test(t)) return ['Abrir e entender a planilha', 'Limpar os dados', 'Fazer as contas', 'Conferir e salvar']
  if (/reuni|alinhar|conversar|ligar/.test(t)) return ['Anotar a pauta (3 itens)', 'Marcar horário', 'Fazer a conversa', 'Registrar o combinado']
  return ['Primeiro passo de 10 minutos', 'Parte principal', 'Revisar', 'Finalizar e marcar como feito']
}

/* ---------- estilo das respostas da Kai ---------- */
export function styleReply(text: string, estilo?: 'curto' | 'normal' | 'detalhado'): string {
  if (estilo !== 'curto') return text
  const lines = text.split('\n').filter(l => l.trim())
  if (lines.length <= 2) return text.split(/(?<=[.!?])\s+/).slice(0, 2).join(' ')
  // mantém o título e até 4 itens de lista
  const head = lines[0], items = lines.slice(1).filter(l => /^\s*([-•·]|\d+[.)])/.test(l)).slice(0, 4)
  return [head, ...(items.length ? items : lines.slice(1, 3))].join('\n') + (lines.length > 5 ? '\n…' : '')
}

/* ---------- conquistas ---------- */
export interface Conquista { id: string; nome: string; icon: string; meta: number; conta: (d: Data) => number; tipo: 'tarefas' | 'foco' | 'habito' | 'notas' | 'kai' | 'bi' }
const done = (d: Data) => d.tasks.filter(t => t.status === 'done').length
const focoH = (d: Data) => d.tasks.reduce((s, t) => s + (t.timeLog ?? []).reduce((a, l) => a + (Date.parse(l.end) - Date.parse(l.start)) / 36e5, 0), 0)
export const CONQUISTAS: Conquista[] = [
  { id: 'c10', nome: 'Dez entregas', icon: '🎯', meta: 10, conta: done, tipo: 'tarefas' },
  { id: 'c100', nome: 'Cem entregas', icon: '🏆', meta: 100, conta: done, tipo: 'tarefas' },
  { id: 'f10', nome: '10h de foco', icon: '⏱️', meta: 10, conta: focoH, tipo: 'foco' },
  { id: 'f50', nome: '50h de foco', icon: '🧘', meta: 50, conta: focoH, tipo: 'foco' },
  { id: 'h30', nome: 'Hábito de ferro', icon: '🔥', meta: 30, conta: d => Math.max(0, ...(d.habitos ?? []).map(h => h.days.length)), tipo: 'habito' },
  { id: 'n25', nome: 'Caderno cheio', icon: '📚', meta: 25, conta: d => d.notes.filter(n => !n.trashed).length, tipo: 'notas' },
  { id: 'k100', nome: 'Melhores amigas', icon: '💖', meta: 100, conta: d => d.settings.kaiXp ?? 0, tipo: 'kai' },
  { id: 'b30', nome: 'Analista de dados', icon: '📈', meta: 30, conta: d => (d.kpis ?? []).reduce((s, k) => s + k.pontos.length, 0), tipo: 'bi' },
  { id: 'd7', nome: 'Diário de 7 dias', icon: '📔', meta: 7, conta: d => (d.diario ?? []).length, tipo: 'habito' },
]

/* ---------- alertas de indicador ---------- */
export function kpiAlert(k: { nome: string; meta?: number; maiorMelhor?: boolean; unidade?: string }, v: number): string | null {
  if (k.meta === undefined) return null
  const ruim = (k.maiorMelhor ?? true) ? v < k.meta : v > k.meta
  return ruim ? `⚠️ ${k.nome} está ${(k.maiorMelhor ?? true) ? 'abaixo' : 'acima'} da meta: ${v}${k.unidade ?? ''} (meta ${k.meta}${k.unidade ?? ''})` : null
}

/* ---------- comparação de períodos ---------- */
export const pctDelta = (a: number | null, b: number | null) => a === null || b === null || b === 0 ? null : Math.round(((a - b) / Math.abs(b)) * 100)

/* ---------- quanto você costuma errar a estimativa (real ÷ estimado) ---------- */
export function estimateBias(d: Data): number | null {
  const xs = d.tasks.filter(t => t.status === 'done' && t.estimate && t.timeLog?.length).map(t => {
    const h = (t.timeLog ?? []).reduce((a, l) => a + (Date.parse(l.end) - Date.parse(l.start)) / 36e5, 0); return h / t.estimate! }).filter(r => r > .1 && r < 10)
  if (xs.length < 3) return null
  const s = [...xs].sort((a, b) => a - b); return Math.round(s[Math.floor(s.length / 2)] * 10) / 10
}

/* ---------- valor fora do normal num indicador (mesmo sem meta) ---------- */
export function kpiAnomaly(pontos: { v: number }[], v: number): string | null {
  const xs = pontos.map(p => p.v); if (xs.length < 6) return null
  const m = xs.reduce((a, b) => a + b, 0) / xs.length, sd = Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length)
  if (!sd) return null
  const z = (v - m) / sd
  return Math.abs(z) >= 2.5 ? `${z > 0 ? 'bem acima' : 'bem abaixo'} do normal (média ${Math.round(m * 10) / 10})` : null
}
