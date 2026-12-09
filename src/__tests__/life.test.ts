import { describe, it, expect } from 'vitest'
import { parseGasto, categorize, weeklyReview, goalProgress, shareText, season } from '../lib/life'
import { kai, brainAccuracy, detect } from '../lib/kai'
import { predict, train } from '../lib/kaiml'
import type { Data } from '../lib/types'

const now = new Date('2026-12-09T10:00:00')
const d = {
  version: 1, updatedAt: '', notes: [], events: [], projects: [{ id: 'p1', name: 'BI', color: '#fff' }],
  settings: { theme: 'cafe', userName: 'Ana', weekStart: 1, autoExcel: true, autoCloud: true },
  tasks: [
    { id: 't1', title: 'Dashboard OTIF', status: 'done', priority: 'alta', tags: [], createdAt: '', doneAt: '2026-12-08', projectId: 'p1' },
    { id: 't2', title: 'Relatório inbound', status: 'todo', priority: 'media', tags: [], createdAt: '', due: '2026-12-10', projectId: 'p1' },
  ],
  gastos: [{ id: 'g1', valor: 20, desc: 'Uber', cat: 'Transporte', date: '2026-12-08' }],
} as Data

describe('gastos', () => {
  it('lê valor, descrição e categoria', () => {
    expect(parseGasto('gastei 35,90 no mercado')).toEqual({ valor: 35.9, desc: 'Mercado', cat: 'Mercado' })
    expect(parseGasto('paguei R$ 1.200 de aluguel')).toMatchObject({ valor: 1200, cat: 'Casa' })
    expect(parseGasto('uber 25 reais')).toMatchObject({ valor: 25, cat: 'Transporte' })
    expect(categorize('ifood de sexta')).toBe('Comida')
  })
  it('a Kai propõe anotar o gasto', () => {
    expect(kai(d, 'gastei 42 com farmácia', [], now).acoes[0]).toMatchObject({ tipo: 'gasto', valor: 42, cat: 'Saúde', data: '2026-12-09' })
    expect(kai(d, 'quanto gastei esse mês?', [], now).texto).toContain('20,00')
  })
})

describe('metas, revisão e lista', () => {
  it('cria meta com alvo e prazo', () => {
    const r = kai(d, 'minha meta é ler 4 livros até 31/12', [], now)
    expect(r.acoes[0]).toMatchObject({ tipo: 'criar_meta', alvo: 4, prazo: '2026-12-31' })
  })
  it('progresso pelo projeto ou pela contagem', () => {
    expect(goalProgress(d, { id: 'm', title: 'x', icon: '', projectId: 'p1', createdAt: '' })).toBe(.5)
    expect(goalProgress(d, { id: 'm', title: 'x', icon: '', alvo: 4, feito: 1, createdAt: '' })).toBe(.25)
  })
  it('revisão semanal', () => {
    const r = weeklyReview(d, now)
    expect(r.body).toContain('Dashboard OTIF'); expect(r.body).toContain('Relatório inbound'); expect(r.feitas).toBe(1)
    expect(kai(d, 'faz minha revisão da semana', [], now).acoes[0]).toMatchObject({ tipo: 'criar_nota' })
  })
  it('texto para compartilhar e estação', () => {
    expect(shareText('Mercado', [{ text: 'leite', done: true }, { text: 'pão' }])).toContain('✅ leite\n⬜ pão')
    expect(season(now)).toBe('natal')
  })
})

describe('cérebro (ML)', () => {
  it('entende frases sem palavra-chave de regra, e tolera erro de digitação', () => {
    expect(detect('to devendo alguma coisa?').intent?.id).toBe('atrasadas')
    expect(detect('me cutuca depois').intent?.id).toBe('lembrete')
    expect(detect('como estao minhas financas').intent?.id).toBe('gastos')
  })
  it('dá alternativas ranqueadas', () => {
    const m = train([{ text: 'oi tudo bem', label: 'oi' }, { text: 'gastei no mercado', label: 'gasto' }, { text: 'quanto gastei no mes', label: 'gastos' }])
    const p = predict(m, 'gastei com mercado')
    expect(p.label).toBe('gasto'); expect(p.top.length).toBe(3)
  })
  it('acerta a maioria das frases que nunca viu', () => {
    expect(brainAccuracy()).toBeGreaterThanOrEqual(55)
  })
})
