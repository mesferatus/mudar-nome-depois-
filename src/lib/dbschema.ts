import { evalFormula } from './extras'
import type { Calc, DbFilter, DbSchema, FilterOp, Note, Prop } from './types'

export const OPT_COLORS = ['#e6a87c', '#b9c7e8', '#9fcf9a', '#f0a6ca', '#f0c27a', '#c9a7ff', '#ef8a7a', '#9fd3c7']

/** Banco de dados novo, com Status / Data / Responsável. */
export const newDbSchema = (): DbSchema => ({
  view: 'table',
  props: [
    { id: 'status', name: 'Status', type: 'select', options: [{ name: 'A fazer', color: OPT_COLORS[1] }, { name: 'Fazendo', color: OPT_COLORS[0] }, { name: 'Feito', color: OPT_COLORS[2] }] },
    { id: 'data', name: 'Data', type: 'date' },
    { id: 'tags', name: 'Responsável', type: 'text' },
  ],
})


const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Valor de uma propriedade numa linha (inclui as automáticas: criado/editado). */
export function cellValue(row: Note, prop: Prop, props?: Prop[]): string | number | boolean | undefined {
  if (prop.type === 'formula') return props ? evalFormula(prop.formula ?? '', row, props) : undefined
  if (prop.type === 'updated') return row.updatedAt?.slice(0, 10)
  if (prop.type === 'created') return (row.props?._criado as string | undefined) ?? row.updatedAt?.slice(0, 10)
  return row.props?.[prop.id]
}

/** Lista de opções de uma multi-seleção (guardada como "a, b, c"). */
export const multiVals = (v: unknown): string[] => typeof v === 'string' && v ? v.split(',').map(x => x.trim()).filter(Boolean) : []

export const OPS: Record<FilterOp, string> = { tem: 'contém', nao_tem: 'não contém', igual: 'é', diferente: 'não é', vazio: 'está vazio', preenchido: 'está preenchido', maior: 'maior que', menor: 'menor que' }

/** Aplica os filtros (todos precisam bater). */
export function applyFilters(rows: Note[], props: Prop[], filters: DbFilter[] = []): Note[] {
  const fs = filters.filter(f => f.op === 'vazio' || f.op === 'preenchido' || (f.value ?? '') !== '')
  if (!fs.length) return rows
  return rows.filter(r => fs.every(f => {
    const prop = f.prop === 'title' ? undefined : props.find(p => p.id === f.prop)
    if (f.prop !== 'title' && !prop) return true
    const raw = prop ? cellValue(r, prop, props) : r.title
    const empty = raw === undefined || raw === '' || raw === false
    if (f.op === 'vazio') return empty
    if (f.op === 'preenchido') return !empty
    const v = f.value ?? ''
    if (prop?.type === 'checkbox') { const want = /^(sim|true|1|marcad)/i.test(v); return f.op === 'diferente' ? !!raw !== want : !!raw === want }
    if (f.op === 'maior' || f.op === 'menor') {
      const a = typeof raw === 'number' ? raw : Number(raw), b = Number(v)
      if (!isNaN(a) && !isNaN(b) && prop?.type !== 'date' && prop?.type !== 'created' && prop?.type !== 'updated') return f.op === 'maior' ? a > b : a < b
      return raw === undefined ? false : f.op === 'maior' ? String(raw) > v : String(raw) < v
    }
    const s = norm(String(raw ?? '')), q = norm(v)
    if (prop?.type === 'multi') { const has = multiVals(raw).some(x => norm(x) === q || (f.op === 'tem' || f.op === 'nao_tem') && norm(x).includes(q)); return f.op === 'nao_tem' || f.op === 'diferente' ? !has : has }
    if (f.op === 'tem') return s.includes(q)
    if (f.op === 'nao_tem') return !s.includes(q)
    if (f.op === 'igual') return s === q
    return s !== q
  }))
}

export const CALCS: Record<Calc, string> = { contar: 'Contar', soma: 'Soma', media: 'Média', min: 'Mínimo', max: 'Máximo', preenchidos: 'Preenchidos', vazios: 'Vazios', marcados: '% marcados' }

/** Cálculo do rodapé (como no AppFlowy/Notion). */
export function calc(rows: Note[], prop: Prop | undefined, kind: Calc): string {
  const vals = rows.map(r => prop ? cellValue(r, prop) : r.title)
  const filled = vals.filter(v => v !== undefined && v !== '' && v !== false)
  const nums = vals.map(v => typeof v === 'number' ? v : Number(v)).filter((n, i) => vals[i] !== undefined && vals[i] !== '' && !isNaN(n))
  const f = (n: number) => Number.isInteger(n) ? String(n) : n.toLocaleString('pt-BR', { maximumFractionDigits: 2 })
  switch (kind) {
    case 'contar': return String(rows.length)
    case 'preenchidos': return String(filled.length)
    case 'vazios': return String(rows.length - filled.length)
    case 'marcados': return rows.length ? Math.round(vals.filter(Boolean).length / rows.length * 100) + '%' : '—'
    case 'soma': return nums.length ? f(nums.reduce((a, b) => a + b, 0)) : '—'
    case 'media': return nums.length ? f(nums.reduce((a, b) => a + b, 0) / nums.length) : '—'
    case 'min': return nums.length ? f(Math.min(...nums)) : '—'
    case 'max': return nums.length ? f(Math.max(...nums)) : '—'
  }
}
