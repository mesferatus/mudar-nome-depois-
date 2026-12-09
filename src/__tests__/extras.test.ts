import { describe, it, expect } from 'vitest'
import { evalFormula, parseCsv, guessCol, freeSlots, correl, morningBrief, kpiStatus } from '../lib/extras'
import { kai, resolveRefs } from '../lib/kai'
import type { Data, Note, Prop } from '../lib/types'

const base = (): Data => ({ version: 1, projects: [], tasks: [], events: [], notes: [], settings: { theme: 'kai', userName: 'Ana Souza', weekStart: 1, autoExcel: false, autoCloud: false, onboarded: true }, updatedAt: '' })

describe('fórmulas', () => {
  const props: Prop[] = [{ id: 'h', name: 'Horas', type: 'number' }, { id: 'v', name: 'Valor hora', type: 'number' }]
  const row = { id: 'r', title: 'x', body: '', folder: '', tags: [], updatedAt: '', props: { h: 3, v: 50 } } as Note
  it('conta com nomes de coluna', () => {
    expect(evalFormula('Horas * Valor hora', row, props)).toBe(150)
    expect(evalFormula('arred((Horas + 1) / 3, 1)', row, props)).toBe(1.3)
    expect(evalFormula('max(Horas, 10) - 2', row, props)).toBe(8)
    expect(String(evalFormula('Horas / 0', row, props))).toMatch(/erro/)
    expect(String(evalFormula('Horas * Banana', row, props))).toMatch(/erro/)
  })
})

describe('CSV', () => {
  it('lê ; e aspas, adivinha tipos', () => {
    const r = parseCsv('Nome;Data;Qtd;Status\n"Peça; A";01/12/2026;1.200,5;Ok\nB;02/12/2026;3;Ok\n')
    expect(r[1]).toEqual(['Peça; A', '01/12/2026', '1.200,5', 'Ok'])
    expect(guessCol(['01/12/2026']).conv('01/12/2026')).toBe('2026-12-01')
    expect(guessCol(['1.200,5', '3']).conv('1.200,5')).toBe(1200.5)
  })
})

describe('rotina', () => {
  it('horários livres descontam compromissos', () => {
    const d = base(); d.events = [{ id: 'e', title: 'Reunião', date: '2030-01-10', start: '10:00', end: '11:00' }]
    expect(freeSlots(d, '2030-01-10')).toEqual([{ start: '08:00', end: '10:00' }, { start: '11:00', end: '18:00' }])
  })
  it('resumo da manhã', () => {
    const d = base(); d.tasks = [{ id: 't', title: 'Painel OTIF', status: 'todo', priority: 'alta', due: '2030-01-10', tags: [], createdAt: '' }]
    const s = morningBrief(d, new Date('2030-01-10T08:00'))
    expect(s).toMatch(/Bom dia, Ana/); expect(s).toMatch(/1 entrega hoje: Painel OTIF/)
  })
  it('correlação e indicador', () => {
    expect(correl([1, 2, 3, 4, 5].map(m => ({ mood: m, done: m })))).toBeCloseTo(1)
    const k = kpiStatus({ id: 'k', nome: 'OTIF', meta: 95, pontos: [{ date: '2030-01-01', v: 90 }, { date: '2030-01-02', v: 96 }] })
    expect(k.bom).toBe(true); expect(k.delta).toBe(6)
  })
})

describe('contexto da Kai', () => {
  it('"isso" vira a última tarefa', () => {
    expect(resolveRefs('adia isso pra sexta', 'Painel OTIF')).toBe('adia Painel OTIF pra sexta')
    const d = base()
    const r = kai(d, 'cria tarefa revisar estoque sexta')
    expect(r.acoes[0]).toMatchObject({ tipo: 'criar_tarefa' })
  })
})

import { kpiRows } from '../lib/extras'
describe('indicadores por planilha', () => {
  it('formato longo e largo', () => {
    expect(kpiRows([['Data', 'Indicador', 'Valor'], ['01/12/2026', 'OTIF', '95,5']])).toEqual([{ nome: 'OTIF', date: '2026-12-01', v: 95.5 }])
    expect(kpiRows([['Data', 'OTIF', 'Lead time'], ['2026-12-01', '90', '4']])).toHaveLength(2)
  })
})
