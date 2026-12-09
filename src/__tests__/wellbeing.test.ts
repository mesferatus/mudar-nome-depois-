import { describe, it, expect } from 'vitest'
import { streak, bestStreak, achievements, moodInsight } from '../lib/wellbeing'
import type { Data } from '../lib/types'

describe('bem-estar', () => {
  const today = new Date('2026-12-09T12:00:00')
  it('sequência conta até hoje ou até ontem', () => {
    expect(streak(['2026-12-07', '2026-12-08', '2026-12-09'], today)).toBe(3)
    expect(streak(['2026-12-07', '2026-12-08'], today)).toBe(2)
    expect(streak(['2026-12-05'], today)).toBe(0)
    expect(bestStreak(['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-10'])).toBe(3)
  })
  it('conquistas destravam roupinhas e humor cruza com tarefas', () => {
    const tasks = Array.from({ length: 12 }, (_, i) => ({ id: 't' + i, title: 'x', status: 'done', priority: 'media', tags: [], createdAt: '', doneAt: `2026-12-0${(i % 5) + 1}` }))
    const d = { tasks, notes: [], settings: { diasDeUso: [] }, diario: [1, 2, 3, 4, 5].map(i => ({ date: `2026-12-0${i}`, mood: i === 1 ? 5 : i === 2 ? 1 : 3 })) } as unknown as Data
    const a = achievements(d); expect(a.find(x => x.id === 't10')!.got).toBe(true); expect(a.find(x => x.id === 't50')!.got).toBe(false)
    expect(moodInsight(d)).toMatchObject({ dias: 5, nBons: 1, nRuins: 1 })
  })
})

describe('relatório mensal', () => {
  it('resume o mês anterior', async () => {
    const { monthlyReport, prevMonthKey } = await import('../lib/monthly')
    expect(prevMonthKey(new Date('2026-12-09T12:00'))).toBe('2026-11')
    const d = { projects: [{ id: 'p1', name: 'BI', color: '#fff' }], events: [], diario: [{ date: '2026-11-03', mood: 4 }],
      tasks: [{ id: 'a', title: 'Dashboard', status: 'done', priority: 'media', tags: [], createdAt: '2026-11-01', due: '2026-11-10', doneAt: '2026-11-08', projectId: 'p1' },
        { id: 'b', title: 'Relatório', status: 'done', priority: 'media', tags: [], createdAt: '2026-11-02', due: '2026-11-05', doneAt: '2026-11-07' }] } as unknown as import('../lib/types').Data
    const r = monthlyReport(d, '2026-11')
    expect(r.title).toBe('Relatório · Novembro de 2026'); expect(r.body).toContain('**2** entregas concluídas'); expect(r.body).toContain('**50%** no prazo'); expect(r.body).toContain('(com atraso)'); expect(r.empty).toBe(false)
  })
})
