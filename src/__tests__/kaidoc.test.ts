import { describe, it, expect } from 'vitest'
import { summarize, toChecklist, suggestTags, extractActions } from '../lib/kaidoc'
import type { Data } from '../lib/types'

const page = `# Reunião de inbound
O volume de recebimento cresceu 20% no mês e o estoque de segurança ficou baixo.
A equipe discutiu o painel de lead time por fornecedor para o Power BI.
Também falamos do almoço de fim de ano, que vai ser na sexta.
O lead time médio dos fornecedores críticos passou de 4 para 6 dias, afetando o estoque.
- [ ] Atualizar o painel de lead time
- [x] Enviar ata
Preciso revisar a curva ABC do estoque sexta.`
const d = { version: 1, updatedAt: '', notes: [], events: [], projects: [], tasks: [], settings: { theme: 'cafe', userName: '', weekStart: 1, autoExcel: false, autoCloud: false } } as unknown as Data

describe('Kai nas páginas', () => {
  it('resume com as frases mais importantes', () => {
    const r = summarize(page, 2)
    expect(r).toHaveLength(2); expect(r.join(' ')).toMatch(/lead time/)
    expect(r.join(' ')).not.toMatch(/almoço/)
  })
  it('extrai tarefas de checklist aberto e do texto', () => {
    const a = extractActions(d, page)
    expect(a).toEqual(expect.arrayContaining([{ tipo: 'criar_tarefa', titulo: 'Atualizar o painel de lead time' }, expect.objectContaining({ tipo: 'criar_tarefa', titulo: expect.stringMatching(/curva ABC/) })]))
    expect(a.some(x => 'titulo' in x && /Enviar ata/.test(x.titulo))).toBe(false)
  })
  it('checklist e tags', () => {
    expect(toChecklist('comprar café, revisar KPIs e depois mandar email; ligar pro fornecedor')).toEqual(['comprar café', 'revisar KPIs e depois mandar email', 'ligar pro fornecedor'])
    expect(suggestTags(page, ['reunião geral do time', 'café e almoço'])).toContain('lead')
  })
})
