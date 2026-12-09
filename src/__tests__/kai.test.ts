import { describe, it, expect } from 'vitest'
import { kai, runIntent, detect } from '../lib/kai'
import type { Data } from '../lib/types'

const now = new Date('2026-11-25T10:00:00')
const d = {
  version: 1, updatedAt: '', notes: [{ id: 'n1', title: 'Ideias de estoque', body: 'modelo de giro', folder: 'Geral', tags: [], updatedAt: '' }],
  events: [{ id: 'e1', title: 'Daily', date: '2026-11-25', start: '09:00', end: '09:30' }],
  projects: [{ id: 'p1', name: 'BI Logística', color: '#fff' }],
  settings: { theme: 'cafe', userName: 'Ana', weekStart: 1, autoExcel: true, autoCloud: true },
  tasks: [
    { id: 't1', title: 'Relatório mensal de inbound', status: 'todo', priority: 'alta', tags: [], createdAt: '', due: '2026-11-20', projectId: 'p1', estimate: 4 },
    { id: 't2', title: 'Dashboard OTIF', status: 'doing', priority: 'media', tags: [], createdAt: '', due: '2026-11-27' },
  ],
} as Data

describe('Kai (regras)', () => {
  it('agenda de hoje e de amanhã', () => {
    expect(kai(d, 'o que tenho hoje?', [], now).texto).toContain('09:00 Daily')
    expect(kai(d, 'e amanhã?', [], now).texto).toContain('Amanhã')
  })
  it('cria tarefa com data e prioridade', () => {
    const r = kai(d, 'cria tarefa revisar OTIF sexta !alta', [], now)
    expect(r.acoes[0]).toMatchObject({ tipo: 'criar_tarefa', titulo: 'revisar OTIF', prazo: '2026-11-27', prioridade: 'alta' })
  })
  it('marca evento', () => {
    expect(kai(d, 'marca reunião com fornecedor amanhã 14h', [], now).acoes[0]).toMatchObject({ tipo: 'criar_evento', data: '2026-11-26', inicio: '14:00', fim: '15:00' })
  })
  it('adia e conclui achando a tarefa pelo nome', () => {
    expect(kai(d, 'adia o relatório para segunda', [], now).acoes[0]).toEqual({ tipo: 'mover_prazo', id: 't1', prazo: '2026-11-30' })
    expect(kai(d, 'terminei o dashboard', [], now).acoes[0]).toEqual({ tipo: 'concluir', id: 't2' })
  })
  it('atrasadas, prioridades, busca e tema', () => {
    expect(kai(d, 'o que está atrasado?', [], now).texto).toContain('Relatório mensal')
    expect(kai(d, 'por onde eu começo?', [], now).texto).toMatch(/1\. Relatório/)
    expect(kai(d, 'procura notas sobre estoque', [], now).texto).toContain('Ideias de estoque')
    expect(kai(d, 'muda o tema para morango', [], now).tema).toBe('morango')
    expect(kai(d, 'imprime meu dia', [], now).recibo).toBe(true)
  })
  it('não entende → sugere; depois de ensinar, entende frases parecidas', () => {
    const r = kai(d, 'bora ver meus pepinos', [], now)
    expect(r.naoEntendi).toBe(true); expect(r.sugestoes!.length).toBeGreaterThan(0)
    const taught = [{ frase: 'bora ver meus pepinos', intent: 'atrasadas' }]
    expect(detect('bora ver os pepinos', taught).intent?.id).toBe('atrasadas')
    expect(detect('quais são meus pepinos?', taught).intent?.id).toBe('atrasadas')
    expect(runIntent('atrasadas', d, 'bora ver meus pepinos', now).texto).toContain('Relatório')
  })
})

describe('Kai organiza ideias', () => {
  it('separa feito, tarefa, evento e ideia', async () => {
    const { organize } = await import('../lib/kai')
    const r = organize(d, 'Hoje terminei o dashboard. Preciso mandar o relatório para o gestor sexta; reunião com fornecedor amanhã 14h. Ideia: usar curva ABC no estoque', now)
    expect(r.acoes).toEqual(expect.arrayContaining([
      { tipo: 'concluir', id: 't2' },
      expect.objectContaining({ tipo: 'criar_tarefa', prazo: '2026-11-27' }),
      expect.objectContaining({ tipo: 'criar_evento', data: '2026-11-26', inicio: '14:00' }),
      expect.objectContaining({ tipo: 'criar_nota' }),
    ]))
    expect(r.ideias[0]).toMatch(/curva ABC/)
  })
})

describe('cérebro de ML da Kai', () => {
  it('entende variações que as regras não pegam e aprende com o que você ensina', async () => {
    const { detect } = await import('../lib/kai')
    expect(detect('pendências vencidas?').intent?.id).toBe('atrasadas')
    expect(detect('quais compromissos tenho').intent?.id).toBe('dia')
    expect(detect('meus pepinos de hoje?').intent?.id).not.toBe('atrasadas')
    const taught = [{ frase: 'pepinos', intent: 'atrasadas' }, { frase: 'meus pepinos', intent: 'atrasadas' }]
    expect(detect('mostra os pepinos', taught).intent?.id).toBe('atrasadas')
  })
})

describe('Kai percebe rotinas', () => {
  it('sugere tarefa recorrente quando o mesmo pedido aparece no mesmo dia da semana', async () => {
    const { routineHints } = await import('../lib/kai')
    const base = { status: 'done', priority: 'media', tags: [], createdAt: '' } as const
    const dd = { ...d, tasks: [
      { ...base, id: 'r1', title: 'Relatório semanal 16/11', doneAt: '2026-11-16' },
      { ...base, id: 'r2', title: 'Relatório semanal 23/11', doneAt: '2026-11-23' },
      { ...base, id: 'r3', title: 'Comprar café', doneAt: '2026-11-20' },
    ] } as unknown as typeof d
    const h = routineHints(dd)
    expect(h).toHaveLength(1); expect(h[0]).toMatchObject({ weekday: 1, count: 2, title: 'Relatório semanal' })
    expect(routineHints(dd, [h[0].key])).toHaveLength(0)
  })
})

describe('lembretes da Kai', () => {
  it('entende horário, dia e tempo relativo', async () => {
    const { kai, reminderFrom } = await import('../lib/kai')
    const a = kai(d, 'me lembra de ligar pro fornecedor às 15h', [], now).acoes[0]
    expect(a).toMatchObject({ tipo: 'lembrete', texto: 'Ligar pro fornecedor' })
    expect(new Date((a as { at: string }).at).getHours()).toBe(15)
    const r = reminderFrom(d, 'me avisa em 30 minutos de tomar água', now)
    expect(r.texto).toBe('Tomar água'); expect(new Date(r.at).getTime() - now.getTime()).toBe(30 * 60000)
    const t = reminderFrom(d, 'me lembra de mandar o relatório amanhã 9h', now)
    expect(t.texto).toBe('Mandar o relatório'); expect(t.quando).toBe('amanhã às 09:00')
  })
})
