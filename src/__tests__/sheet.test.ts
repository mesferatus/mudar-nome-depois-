import { describe, it, expect } from 'vitest'
import { parseTable, guessFields, buildImport, applyImport, toIsoDate } from '../lib/sheet'
import type { Data } from '../lib/types'

const d = { version: 1, updatedAt: '', notes: [], events: [], projects: [{ id: 'p1', name: 'BI Logística', color: '#fff' }],
  tasks: [{ id: 't1', title: 'Já existe', status: 'todo', priority: 'media', tags: [], createdAt: '' }],
  settings: { theme: 'cafe', userName: '', weekStart: 1, autoExcel: false, autoCloud: false } } as unknown as Data

describe('importar planilha', () => {
  it('lê texto colado do Excel (TAB), adivinha colunas e monta tarefas', () => {
    const rows = parseTable('Atividade\tVencimento\tProjeto\tPrioridade\tStatus\tHoras\nDashboard OTIF\t15/12/2026\tBI Logística\tAlta\tEm andamento\t4,5\nInventário\t2026-12-20\tArmazém\tbaixa\tPendente\t\nJá existe\t\t\t\t\t\n\t\t\t\t\t')
    const f = guessFields(rows[0]); expect(f).toEqual(['titulo', 'prazo', 'projeto', 'prioridade', 'status', 'horas'])
    const p = buildImport(d, rows, f)
    expect(p.tasks).toHaveLength(2); expect(p.dupes).toBe(1); expect(p.newProjects).toEqual(['Armazém'])
    expect(p.tasks[0]).toMatchObject({ title: 'Dashboard OTIF', due: '2026-12-15', projectId: 'p1', priority: 'alta', status: 'doing', estimate: 4.5 })
    const out = applyImport(d, p)
    expect(out.projects.map(x => x.name)).toContain('Armazém')
    expect(out.tasks.find(t => t.title === 'Inventário')!.projectId).toBe(out.projects.find(x => x.name === 'Armazém')!.id)
  })
  it('CSV com ; e datas do Excel', () => {
    expect(parseTable('Nome;Data\nA;01/02/2027')[1]).toEqual(['A', '01/02/2027'])
    expect(toIsoDate('46000')).toBe('2025-12-09')
  })
})
