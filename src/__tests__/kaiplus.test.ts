import { describe, it, expect } from 'vitest'
import { splitCompound, usualTime, predictHours, lateForecast } from '../lib/kaiplus'
import { kai, detect } from '../lib/kai'
import { parseQuick } from '../lib/parse'
import { speakable } from '../lib/speech'
import type { Data } from '../lib/types'

const now = new Date('2026-12-09T10:00:00') // quarta
const d = {
  version: 1, updatedAt: '', notes: [], projects: [],
  settings: { theme: 'cafe', userName: 'Ana', weekStart: 1, autoExcel: true, autoCloud: true },
  events: [
    { id: 'e1', title: 'Reunião de inbound', date: '2026-12-01', start: '14:00', end: '15:00' },
    { id: 'e2', title: 'Reunião com fornecedor', date: '2026-12-03', start: '14:00', end: '15:00' },
    { id: 'e3', title: 'Reunião geral', date: '2026-12-04', start: '10:00', end: '11:00' },
  ],
  tasks: [
    { id: 'a', title: 'Relatório de OTIF semanal', status: 'done', priority: 'media', tags: [], createdAt: '', doneAt: '2026-12-01', estimate: 2 },
    { id: 'b', title: 'Relatório de OTIF mensal', status: 'done', priority: 'media', tags: [], createdAt: '', doneAt: '2026-12-02', estimate: 4 },
    { id: 'c', title: 'Painel gigante', status: 'todo', priority: 'alta', tags: [], createdAt: '', due: '2026-12-10', estimate: 30 },
  ],
} as Data

describe('Kai+', () => {
  it('quebra pedidos compostos', () => {
    expect(splitCompound('cria tarefa revisar OTIF e me lembra às 15h')).toEqual(['cria tarefa revisar OTIF', 'me lembra às 15h'])
    expect(splitCompound('arroz e feijão')).toEqual(['arroz e feijão'])
    const r = kai(d, 'cria tarefa revisar OTIF sexta e me lembra às 15h', [], now)
    expect(r.acoes.map(a => a.tipo)).toEqual(['criar_tarefa', 'lembrete'])
  })
  it('aprende horário de costume e prevê duração', () => {
    expect(usualTime(d, 'reunião de alinhamento')).toBe('14:00')
    expect(kai(d, 'marca reunião de alinhamento amanhã', [], now).acoes[0]).toMatchObject({ inicio: '14:00' })
    expect(predictHours(d, 'Relatório de OTIF diário')?.horas).toBe(3)
  })
  it('avisa atraso pelo ritmo', () => {
    expect(lateForecast(d, now).risco.map(x => x.t.id)).toContain('c')
  })
  it('entende datas faladas', () => {
    expect(parseQuick('pagar conta daqui a 3 dias', [], now).date).toBe('2026-12-12')
    expect(parseQuick('entregar sexta que vem', [], now).date).toBe('2026-12-18')
    expect(parseQuick('fechar fim do mês', [], now).date).toBe('2026-12-31')
    expect(parseQuick('viagem dia 15 de janeiro', [], now).date).toBe('2027-01-15')
    expect(parseQuick('revisar semana que vem', [], now).date).toBe('2026-12-14')
  })
  it('foco e prioridade não se confundem', () => {
    expect(detect('quero focar').intent?.id).toBe('foco')
    expect(detect('por onde eu começo?').intent?.id).toBe('prioridade')
  })
  it('fala sem emoji', () => { expect(speakable('Oi! 💛\n• tarefa 1')).toBe('Oi!. tarefa 1') })
})
