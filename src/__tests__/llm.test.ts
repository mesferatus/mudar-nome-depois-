import { describe, it, expect } from 'vitest'
import { parseReply, factFrom, contextOf } from '../lib/llm'
import { kpiAnomaly, estimateBias } from '../lib/more'
import type { Data } from '../lib/types'

const d = { tasks: [{ id: 'abc123xyz', title: 'Relatório', status: 'todo', priority: 'alta', createdAt: '2026-12-01', due: '2026-12-10' }], projects: [], events: [], notes: [], settings: { userName: 'Ana', kaiFatos: ['meu chefe é o Paulo'] } } as unknown as Data

describe('cérebro grande', () => {
  it('separa texto e ações', () => {
    const r = parseReply('Claro!\n```acoes\n[{"tipo":"concluir","id":"abc123"},{"tipo":"xpto"},{"tipo":"criar_tarefa","titulo":"Ligar"}]\n```', d)
    expect(r.texto).toBe('Claro!'); expect(r.acoes).toHaveLength(2); expect((r.acoes[0] as { id: string }).id).toBe('abc123xyz')
  })
  it('ignora JSON quebrado', () => { expect(parseReply('oi ```acoes\n[{oops]\n```', d).acoes).toEqual([]) })
  it('guarda fatos, mas não confunde com lembrete', () => {
    expect(factFrom('lembre que meu chefe é o Paulo')).toBe('meu chefe é o Paulo')
    expect(factFrom('lembra que tenho reunião amanhã às 15h')).toBeNull()
    expect(factFrom('cria uma tarefa')).toBeNull()
  })
  it('contexto traz tarefas e memória', () => { const c = contextOf(d, new Date(2026, 11, 9)); expect(c).toContain('Relatório'); expect(c).toContain('Paulo'); expect(c).toContain('abc123') })
})
describe('previsões', () => {
  it('anomalia em indicador', () => { const p = [10, 11, 9, 10, 10, 11, 9].map(v => ({ v })); expect(kpiAnomaly(p, 20)).toContain('acima'); expect(kpiAnomaly(p, 10)).toBeNull() })
  it('viés de estimativa', () => {
    const t = (h: number) => ({ id: String(h), title: 'x', status: 'done', estimate: 1, timeLog: [{ start: '2026-01-01T00:00:00Z', end: new Date(Date.parse('2026-01-01T00:00:00Z') + h * 36e5).toISOString() }] })
    expect(estimateBias({ ...d, tasks: [t(1.5), t(1.5), t(2)] } as unknown as Data)).toBe(1.5)
  })
})
