import { describe, it, expect } from 'vitest'
import { applyFilters, calc } from '../lib/dbschema'
import type { Note, Prop } from '../lib/types'

const props: Prop[] = [
  { id: 's', name: 'Status', type: 'select' }, { id: 'n', name: 'Horas', type: 'number' },
  { id: 't', name: 'Tags', type: 'multi' }, { id: 'c', name: 'Ok', type: 'checkbox' },
]
const row = (title: string, p: Note['props']): Note => ({ id: title, title, body: '', folder: '', tags: [], updatedAt: '2026-12-01T00:00:00Z', props: p })
const rows = [row('A', { s: 'Feito', n: 2, t: 'bi, logística', c: true }), row('B', { s: 'A fazer', n: 5, t: 'bi' }), row('C', {})]

describe('filtros do banco', () => {
  it('é / contém / vazio', () => {
    expect(applyFilters(rows, props, [{ prop: 's', op: 'igual', value: 'feito' }]).map(r => r.id)).toEqual(['A'])
    expect(applyFilters(rows, props, [{ prop: 't', op: 'tem', value: 'logistica' }]).map(r => r.id)).toEqual(['A'])
    expect(applyFilters(rows, props, [{ prop: 's', op: 'vazio' }]).map(r => r.id)).toEqual(['C'])
  })
  it('número e caixa, filtros combinados', () => {
    expect(applyFilters(rows, props, [{ prop: 'n', op: 'maior', value: '3' }]).map(r => r.id)).toEqual(['B'])
    expect(applyFilters(rows, props, [{ prop: 'c', op: 'igual', value: 'sim' }, { prop: 't', op: 'tem', value: 'bi' }]).map(r => r.id)).toEqual(['A'])
    expect(applyFilters(rows, props, [{ prop: 's', op: 'igual', value: '' }])).toHaveLength(3)
  })
  it('cálculos do rodapé', () => {
    expect(calc(rows, props[1], 'soma')).toBe('7')
    expect(calc(rows, props[1], 'media')).toBe('3,5')
    expect(calc(rows, props[0], 'vazios')).toBe('1')
    expect(calc(rows, props[3], 'marcados')).toBe('33%')
  })
})
