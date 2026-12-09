import type { Data, Priority, Task, CalEvent, Note } from './types'
import { iso, fmt } from './date'

/*
 * Ações que a Kai propõe. Nada muda sozinho: você confere e aprova.
 */

export type Action =
  | { tipo: 'criar_tarefa'; titulo: string; prazo?: string; projeto?: string; prioridade?: Priority; horas?: number }
  | { tipo: 'mover_prazo'; id: string; prazo: string }
  | { tipo: 'concluir'; id: string }
  | { tipo: 'subtarefas'; id: string; itens: string[] }
  | { tipo: 'criar_evento'; titulo: string; data: string; inicio: string; fim: string }
  | { tipo: 'criar_nota'; titulo: string; conteudo: string }
  | { tipo: 'registrar_feito'; titulo: string; projeto?: string }
  | { tipo: 'lembrete'; texto: string; at: string }
  | { tipo: 'gasto'; valor: number; desc: string; cat: string; data: string }
  | { tipo: 'criar_meta'; titulo: string; prazo?: string; alvo?: number }

const findTask = (d: Data, id: string) => d.tasks.find(t => t.id === id || t.id.startsWith(id))

/** Frase curta para a usuária conferir cada ação antes de aplicar. */
export function describe(d: Data, a: Action): string {
  const t = 'id' in a ? findTask(d, a.id) : undefined
  switch (a.tipo) {
    case 'criar_tarefa': return `Nova tarefa “${a.titulo}”${a.prazo ? ` · prazo ${fmt(a.prazo)}` : ''}${a.projeto ? ` · ${a.projeto}` : ''}${a.horas ? ` · ${a.horas}h` : ''}`
    case 'mover_prazo': return `Mudar prazo de “${t?.title ?? a.id}” para ${fmt(a.prazo)}`
    case 'concluir': return `Concluir “${t?.title ?? a.id}”`
    case 'subtarefas': return `Checklist em “${t?.title ?? a.id}”: ${a.itens.join(' · ')}`
    case 'criar_evento': return `Bloco “${a.titulo}” · ${fmt(a.data)} ${a.inicio}–${a.fim}`
    case 'criar_nota': return `Nova nota “${a.titulo}”`
    case 'registrar_feito': return `Registrar como feito: “${a.titulo}”`
    case 'gasto': return `💸 Gasto de ${a.valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} · ${a.desc} (${a.cat})`
    case 'criar_meta': return `🎯 Nova meta “${a.titulo}”${a.alvo ? ` · ${a.alvo}x` : ''}${a.prazo ? ` · até ${fmt(a.prazo)}` : ''}`
    case 'lembrete': return `🔔 Lembrar “${a.texto}” — ${new Date(a.at).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`
  }
}

/** Aplica ações aprovadas e devolve os dados novos (função pura — fácil de testar e de desfazer). */
export function applyActions(d: Data, acoes: Action[]): Data {
  const now = new Date().toISOString(), id = () => 'ai' + Math.random().toString(36).slice(2, 9)
  let tasks: Task[] = [...d.tasks]
  const events: CalEvent[] = [...d.events], notes: Note[] = [...d.notes], lembretes = [...(d.lembretes ?? [])], gastos = [...(d.gastos ?? [])], metas = [...(d.metas ?? [])]
  for (const a of acoes) {
    if (a.tipo === 'criar_tarefa') {
      const projectId = d.projects.find(p => a.projeto && p.name.toLowerCase().includes(a.projeto.toLowerCase()))?.id
      tasks.push({ id: id(), title: a.titulo.trim(), status: 'todo', priority: a.prioridade ?? 'media', due: a.prazo, start: iso(new Date()), estimate: a.horas, projectId, tags: ['assistente'], createdAt: now })
    } else if (a.tipo === 'criar_evento') events.push({ id: id(), title: a.titulo, date: a.data, start: a.inicio, end: a.fim })
    else if (a.tipo === 'lembrete') lembretes.push({ id: id(), texto: a.texto, at: a.at })
    else if (a.tipo === 'gasto') gastos.push({ id: id(), valor: a.valor, desc: a.desc, cat: a.cat, date: a.data })
    else if (a.tipo === 'criar_meta') metas.push({ id: id(), title: a.titulo, icon: '🎯', due: a.prazo, alvo: a.alvo, feito: 0, createdAt: now })
    else if (a.tipo === 'registrar_feito') { const projectId = d.projects.find(p => a.projeto && p.name.toLowerCase().includes(a.projeto.toLowerCase()))?.id; tasks.push({ id: id(), title: a.titulo.trim(), status: 'done', priority: 'media', start: iso(new Date()), due: iso(new Date()), doneAt: iso(new Date()), projectId, tags: ['ideias'], createdAt: now }) }
    else if (a.tipo === 'criar_nota') notes.push({ id: id(), title: a.titulo, body: a.conteudo, folder: 'Assistente', tags: ['assistente'], icon: '✨', updatedAt: now })
    else {
      const t = findTask({ ...d, tasks }, a.id); if (!t) continue
      const upd: Task = a.tipo === 'mover_prazo' ? { ...t, due: a.prazo }
        : a.tipo === 'concluir' ? { ...t, status: 'done', doneAt: iso(new Date()) }
          : { ...t, checklist: [...(t.checklist ?? []), ...a.itens.map(x => ({ id: id(), text: x, done: false }))] }
      tasks = tasks.map(x => x.id === t.id ? upd : x)
    }
  }
  return { ...d, tasks, events, notes, lembretes, gastos, metas, updatedAt: now }
}
