import { describe, it, expect } from 'vitest'
import { applyActions, describe as desc } from '../lib/ai'
import type { Data } from '../lib/types'

const data = {
  version: 1, updatedAt: '', notes: [], events: [{ id: 'e1', title: 'Daily', date: '2026-11-25', start: '09:00', end: '09:30' }],
  projects: [{ id: 'p1', name: 'BI Logística', color: '#fff' }],
  settings: { theme: 'cafe', userName: 'Ana', weekStart: 1, autoExcel: true, autoCloud: true },
  tasks: [{ id: 'abc123xyz', title: 'Dashboard OTIF', status: 'todo', priority: 'alta', tags: [], createdAt: '', due: '2026-11-20', projectId: 'p1', estimate: 6 }],
} as Data

describe('aplicar ações', () => {
  const out = applyActions(data, [
    { tipo: 'mover_prazo', id: 'abc123', prazo: '2026-11-28' },
    { tipo: 'subtarefas', id: 'abc123', itens: ['Validar fonte', 'Montar visual'] },
    { tipo: 'criar_tarefa', titulo: 'Revisar KPIs', projeto: 'bi', prioridade: 'alta', prazo: '2026-11-27', horas: 2 },
    { tipo: 'criar_evento', titulo: 'Foco: OTIF', data: '2026-11-26', inicio: '10:00', fim: '12:00' },
    { tipo: 'criar_nota', titulo: 'Status', conteudo: '# Status' },
    { tipo: 'concluir', id: 'naoexiste' },
  ])
  it('altera, cria e ignora ids inexistentes', () => {
    const t = out.tasks.find(x => x.id === 'abc123xyz')!
    expect(t.due).toBe('2026-11-28'); expect(t.checklist?.map(c => c.text)).toEqual(['Validar fonte', 'Montar visual'])
    expect(out.tasks.find(x => x.title === 'Revisar KPIs')).toMatchObject({ projectId: 'p1', priority: 'alta', estimate: 2 })
    expect(out.events).toHaveLength(2); expect(out.notes[0].title).toBe('Status')
    expect(data.tasks[0].due).toBe('2026-11-20') // original intacto
  })
  it('descreve para conferir', () => { expect(desc(data, { tipo: 'concluir', id: 'abc123' })).toBe('Concluir “Dashboard OTIF”') })
})
