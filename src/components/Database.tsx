import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useStore, uid } from '../lib/store'
import type { Calc, DbFilter, DbSchema, DbView, FilterOp, Note, Prop, PropType } from '../lib/types'
import { coverBg } from '../lib/art'
import { applyFilters, calc, CALCS, cellValue, multiVals, newDbSchema, OPS, OPT_COLORS } from '../lib/dbschema'
import { guessCol, parseCsv } from '../lib/extras'
import { fmt } from '../lib/date'
import { Icon, Seg, Empty } from './ui'

const TYPE_LABEL: Record<PropType, string> = { text: 'Texto', number: 'Número', select: 'Seleção', multi: 'Multi-seleção', date: 'Data', checkbox: 'Caixa', url: 'Link', progress: 'Progresso', created: 'Criado em', updated: 'Editado em', formula: 'Fórmula', relation: 'Relação' }
const TYPE_ICON: Record<PropType, string> = { text: 'Aa', number: '#', select: '◉', multi: '☰', date: '📅', checkbox: '☑', url: '🔗', progress: '▰', created: '🕐', updated: '✎', formula: 'ƒ', relation: '↗' }
const today = () => new Date().toISOString().slice(0, 10)
/** Texto curto de um valor (cartões, galeria, lista). */
const show = (p: Prop, v: unknown) => p.type === 'date' || p.type === 'created' || p.type === 'updated' ? fmt(String(v)) : p.type === 'progress' ? `${v}%` : p.type === 'checkbox' ? (v ? '☑ ' : '☐ ') + p.name : String(v)

export const newDb = newDbSchema

/** Valor editável de uma propriedade (usado na tabela e no painel da página). */
export function PropValue({ prop, value, onChange, onAddOption }: { prop: Prop; value: unknown; onChange: (v: string | number | boolean | undefined) => void; onAddOption: (name: string) => void }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const { data } = useStore()
  if (prop.type === 'formula') return <span className={`db-auto ${typeof value === 'string' && value.startsWith('erro') ? 'bad' : ''}`}>{value === undefined ? <span className="muted">—</span> : typeof value === 'number' ? value.toLocaleString('pt-BR') : String(value)}</span>
  if (prop.type === 'relation') {
    const ids = multiVals(value), pages = data.notes.filter(n => !n.trashed && !n.db && (prop.relDb ? n.parentId === prop.relDb : true))
    const set = (l: string[]) => onChange(l.length ? l.join(', ') : undefined)
    return <div className="db-sel" onClick={() => setOpen(true)}>
      {ids.length ? ids.map(id => { const n = data.notes.find(x => x.id === id); return n && <button key={id} className="pill-o rel" onClick={e => { e.stopPropagation(); window.dispatchEvent(new CustomEvent('kairotec:open-note', { detail: id })) }}>{n.icon ?? '📄'} {n.title || 'Sem título'}</button> }) : <span className="muted">—</span>}
      <AnimatePresence>{open && <motion.div className="db-menu" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} onClick={e => e.stopPropagation()}>
        <input autoFocus className="db-in" placeholder="Buscar página…" value={q} onChange={e => setQ(e.target.value)} onBlur={() => setTimeout(() => setOpen(false), 150)} onKeyDown={e => e.key === 'Escape' && setOpen(false)} />
        {pages.filter(n => n.title.toLowerCase().includes(q.toLowerCase())).slice(0, 30).map(n => <button key={n.id} className={ids.includes(n.id) ? 'on' : ''} onMouseDown={e => { e.preventDefault(); set(ids.includes(n.id) ? ids.filter(x => x !== n.id) : [...ids, n.id]) }}>{ids.includes(n.id) ? '✓ ' : ''}{n.icon ?? '📄'} {n.title || 'Sem título'}</button>)}
      </motion.div>}</AnimatePresence>
    </div>
  }
  if (prop.type === 'checkbox') return <input type="checkbox" className="db-check" checked={!!value} onChange={e => onChange(e.target.checked)} />
  if (prop.type === 'date') return <label className="db-date">
    <span className={value ? '' : 'muted'}>{value ? new Date(value + 'T12:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}</span>
    <input type="date" value={(value as string) ?? ''} onChange={e => onChange(e.target.value || undefined)} onClick={e => { try { e.currentTarget.showPicker() } catch { /* sem suporte */ } }} />
  </label>
  if (prop.type === 'created' || prop.type === 'updated') return <span className="muted db-auto">{value ? fmt(String(value)) : '—'}</span>
  if (prop.type === 'url') return <span className="db-url"><input className="db-in" value={(value as string) ?? ''} placeholder="https://…" onChange={e => onChange(e.target.value || undefined)} />
    {typeof value === 'string' && value && <a href={/^https?:/.test(value) ? value : 'https://' + value} target="_blank" rel="noreferrer" title="Abrir">↗</a>}</span>
  if (prop.type === 'progress') { const n = Math.max(0, Math.min(100, Number(value) || 0))
    return <label className="db-prog"><span className="db-prog-b"><i style={{ width: n + '%' }} /></span><input type="number" min={0} max={100} step={5} className="db-in" value={value === undefined ? '' : n} onChange={e => onChange(e.target.value === '' ? undefined : Math.max(0, Math.min(100, Number(e.target.value))))} /></label> }
  if (prop.type === 'multi') {
    const vals = multiVals(value), set = (l: string[]) => onChange(l.length ? l.join(', ') : undefined)
    return <div className="db-sel" onClick={() => setOpen(true)}>
      {vals.length ? vals.map(v => { const o = prop.options?.find(x => x.name === v); return <span key={v} className="pill-o" style={{ background: `color-mix(in srgb, ${o?.color ?? 'var(--accent)'} 28%, transparent)`, color: 'var(--text)' }}>{v}</span> }) : <span className="muted">—</span>}
      <AnimatePresence>{open && <motion.div className="db-menu" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} onClick={e => e.stopPropagation()}>
        <input autoFocus className="db-in" placeholder="Buscar ou criar…" value={q} onChange={e => setQ(e.target.value)} onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={e => { if (e.key === 'Enter' && q.trim()) { const t = q.trim().replace(/,/g, ' '); if (!prop.options?.some(o => o.name === t)) onAddOption(t); if (!vals.includes(t)) set([...vals, t]); setQ('') } if (e.key === 'Escape') setOpen(false) }} />
        {(prop.options ?? []).filter(o => o.name.toLowerCase().includes(q.toLowerCase())).map(o => <button key={o.name} className={vals.includes(o.name) ? 'on' : ''} onMouseDown={e => { e.preventDefault(); set(vals.includes(o.name) ? vals.filter(x => x !== o.name) : [...vals, o.name]) }}>
          {vals.includes(o.name) ? '✓ ' : ''}<span className="pill-o" style={{ background: `color-mix(in srgb, ${o.color} 28%, transparent)` }}>{o.name}</span></button>)}
        {q.trim() && !prop.options?.some(o => o.name === q.trim()) && <button onMouseDown={e => { e.preventDefault(); const t = q.trim().replace(/,/g, ' '); onAddOption(t); set([...vals, t]); setQ('') }}>Criar <b>{q}</b></button>}
        {vals.length > 0 && <button className="muted" onMouseDown={() => { onChange(undefined); setOpen(false) }}>Limpar</button>}
      </motion.div>}</AnimatePresence>
    </div>
  }
  if (prop.type === 'number') return <input type="number" className="db-in" value={(value as number) ?? ''} onChange={e => onChange(e.target.value === '' ? undefined : Number(e.target.value))} />
  if (prop.type === 'select') {
    const opt = prop.options?.find(o => o.name === value)
    return <div className="db-sel" onClick={() => setOpen(true)}>
      {opt ? <span className="pill-o" style={{ background: `color-mix(in srgb, ${opt.color} 28%, transparent)`, color: 'var(--text)' }}>{opt.name}</span> : <span className="muted">—</span>}
      <AnimatePresence>{open && <motion.div className="db-menu" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} onClick={e => e.stopPropagation()}>
        <input autoFocus className="db-in" placeholder="Buscar ou criar…" value={q} onChange={e => setQ(e.target.value)} onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={e => { if (e.key === 'Enter' && q.trim()) { if (!prop.options?.some(o => o.name === q.trim())) onAddOption(q.trim()); onChange(q.trim()); setQ(''); setOpen(false) } if (e.key === 'Escape') setOpen(false) }} />
        {(prop.options ?? []).filter(o => o.name.toLowerCase().includes(q.toLowerCase())).map(o => <button key={o.name} onMouseDown={() => { onChange(o.name); setOpen(false) }}>
          <span className="pill-o" style={{ background: `color-mix(in srgb, ${o.color} 28%, transparent)` }}>{o.name}</span></button>)}
        {q.trim() && !prop.options?.some(o => o.name === q.trim()) && <button onMouseDown={() => { onAddOption(q.trim()); onChange(q.trim()); setOpen(false); setQ('') }}>Criar <b>{q}</b></button>}
        {value !== undefined && <button className="muted" onMouseDown={() => { onChange(undefined); setOpen(false) }}>Limpar</button>}
      </motion.div>}</AnimatePresence>
    </div>
  }
  return <input className="db-in" value={(value as string) ?? ''} placeholder="—" onChange={e => onChange(e.target.value || undefined)} />
}

/** Banco de dados de página inteira, como no Notion: cada linha é uma página com propriedades. */
export function Database({ db, open }: { db: Note; open: (id: string) => void }) {
  const { data, upsertNote, toast } = useStore()
  const schema = db.db!
  const [q, setQ] = useState('')
  const [colMenu, setColMenu] = useState<string | null>(null)
  const [dragRow, setDragRow] = useState<string | null>(null)
  const setSchema = (p: Partial<DbSchema>) => upsertNote({ id: db.id, db: { ...schema, ...p } })
  const setProp = (id: string, p: Partial<Prop>) => setSchema({ props: schema.props.map(x => x.id === id ? { ...x, ...p } : x) })
  const addOption = (pid: string, name: string) => { const pr = schema.props.find(x => x.id === pid)!; setProp(pid, { options: [...(pr.options ?? []), { name, color: OPT_COLORS[(pr.options?.length ?? 0) % OPT_COLORS.length] }] }) }
  const setVal = (row: Note, pid: string, v: unknown) => upsertNote({ id: row.id, props: { ...row.props, [pid]: v as string } })

  const [showF, setShowF] = useState(false)
  const importCsv = (text: string) => {
    const rows0 = parseCsv(text); if (rows0.length < 2) { toast('CSV vazio ou sem cabeçalho'); return }
    const [head, ...body] = rows0
    const titleCol = Math.max(0, head.findIndex(h => /^(nome|t[ií]tulo|title|item|descri)/i.test(h)))
    const props = [...schema.props]; const map: { col: number; pid: string; conv: (v: string) => string | number | boolean | undefined }[] = []
    head.forEach((h, col) => { if (col === titleCol || !h) return
      const g = guessCol(body.map(r => r[col] ?? ''))
      let p = props.find(x => x.name.toLowerCase() === h.toLowerCase())
      if (!p) { p = { id: uid(), name: h, type: g.type, ...(g.type === 'select' ? { options: [...new Set(body.map(r => r[col]).filter(Boolean))].map((n, i) => ({ name: n, color: OPT_COLORS[i % OPT_COLORS.length] })) } : {}) }; props.push(p) }
      map.push({ col, pid: p.id, conv: g.conv }) })
    setSchema({ props })
    const hoje = new Date().toISOString().slice(0, 10)
    for (const r of body) upsertNote({ title: r[titleCol] ?? '', parentId: db.id, icon: '📄', body: '', props: { _criado: hoje, ...Object.fromEntries(map.map(m => [m.pid, m.conv(r[m.col] ?? '')]).filter(([, v]) => v !== undefined)) } })
    toast(`⬆ ${body.length} ${body.length === 1 ? 'linha importada' : 'linhas importadas'}`)
  }
  const filters = schema.filters ?? []
  const setFilter = (i: number, p: Partial<DbFilter>) => setSchema({ filters: filters.map((f, j) => j === i ? { ...f, ...p } : f) })
  const visible = schema.props.filter(p => !schema.hidden?.includes(p.id))
  const val = (r: Note, pid: string) => { const p = schema.props.find(x => x.id === pid); return p ? cellValue(r, p, schema.props) : undefined }
  let rows = data.notes.filter(n => n.parentId === db.id && !n.trashed && (!q || n.title.toLowerCase().includes(q.toLowerCase())))
  rows = applyFilters(rows, schema.props, filters)
  if (schema.sort) { const { prop, dir } = schema.sort; rows = [...rows].sort((a, b) => { const va = prop === 'title' ? a.title : val(a, prop), vb = prop === 'title' ? b.title : val(b, prop); return (va === vb ? 0 : va === undefined ? 1 : vb === undefined ? -1 : va > vb ? 1 : -1) * dir }) }
  const addRow = (props: Note['props'] = {}) => { const n = upsertNote({ title: '', parentId: db.id, icon: '📄', body: '', props: { _criado: today(), ...props } }); return n }
  const groupable = schema.props.filter(p => p.type === 'select' || p.type === 'multi' || p.type === 'checkbox')
  const groupProp = groupable.find(p => p.id === schema.groupBy) ?? groupable[0]
  const dateProps = schema.props.filter(p => p.type === 'date')
  const dateProp = dateProps.find(p => !/fim|t[eé]rmino|entrega|at[eé]/i.test(p.name)) ?? dateProps[0]
  const endProp = dateProps.find(p => p !== dateProp && /fim|t[eé]rmino|entrega|at[eé]/i.test(p.name)) ?? dateProps.find(p => p !== dateProp)
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1) })
  const [dragTo, setDragTo] = useState<string | null>(null)
  const addDateProp = () => setSchema({ props: [...schema.props, { id: 'p' + Date.now().toString(36), name: 'Data', type: 'date' }] })
  const sortBy = (pid: string) => setSchema({ sort: schema.sort?.prop === pid ? (schema.sort.dir === 1 ? { prop: pid, dir: -1 } : undefined) : { prop: pid, dir: 1 } })
  const arrow = (pid: string) => schema.sort?.prop === pid ? (schema.sort.dir === 1 ? ' ↑' : ' ↓') : ''

  return <div className="db">
    <div className="db-bar">
      <Seg value={schema.view} onChange={(v: DbView) => setSchema({ view: v })} options={[{ v: 'table', l: '▦ Tabela' }, { v: 'board', l: '▥ Quadro' }, { v: 'gallery', l: '▣ Galeria' }, { v: 'list', l: '☰ Lista' }, { v: 'calendar', l: '📅 Calendário' }, { v: 'timeline', l: '⟿ Linha do tempo' }]} />
      <span style={{ flex: 1 }} />
      <input className="input" style={{ width: 150, height: 34 }} placeholder="Buscar…" value={q} onChange={e => setQ(e.target.value)} />
      <button className={`btn sm ${filters.length ? 'primary' : 'ghost'}`} onClick={() => setShowF(v => !v)}>⚲ Filtros{filters.length ? ` (${filters.length})` : ''}</button>
      <label className="btn sm ghost" title="Importar linhas de um CSV">⬆ CSV<input type="file" accept=".csv,text/csv,.tsv,.txt" hidden onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) importCsv(await f.text()) }} /></label>
      <button className="btn sm primary" onClick={() => addRow()}><Icon n="plus" s={14} /> Novo</button>
    </div>

    <AnimatePresence>{showF && <motion.div className="db-filters" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
      {filters.map((f, i) => { const p = schema.props.find(x => x.id === f.prop); const needs = f.op !== 'vazio' && f.op !== 'preenchido'
        return <div key={i} className="db-f">
          <span className="muted">{i ? 'e' : 'Onde'}</span>
          <select className="input" value={f.prop} onChange={e => setFilter(i, { prop: e.target.value })}><option value="title">Nome</option>{schema.props.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
          <select className="input" value={f.op} onChange={e => setFilter(i, { op: e.target.value as FilterOp })}>{(Object.keys(OPS) as FilterOp[]).map(o => <option key={o} value={o}>{OPS[o]}</option>)}</select>
          {needs && (p?.type === 'select' || p?.type === 'multi' ? <select className="input" value={f.value ?? ''} onChange={e => setFilter(i, { value: e.target.value })}><option value="">—</option>{p.options?.map(o => <option key={o.name}>{o.name}</option>)}</select>
            : p?.type === 'checkbox' ? <select className="input" value={f.value ?? ''} onChange={e => setFilter(i, { value: e.target.value })}><option value="">—</option><option value="sim">marcado</option><option value="nao">desmarcado</option></select>
            : <input className="input" type={p?.type === 'date' || p?.type === 'created' || p?.type === 'updated' ? 'date' : p?.type === 'number' || p?.type === 'progress' ? 'number' : 'text'} value={f.value ?? ''} onChange={e => setFilter(i, { value: e.target.value })} />)}
          <button className="btn sm ghost" title="Remover filtro" onClick={() => setSchema({ filters: filters.filter((_, j) => j !== i) })}>✕</button>
        </div> })}
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <button className="btn sm ghost" onClick={() => setSchema({ filters: [...filters, { prop: schema.props[0]?.id ?? 'title', op: 'tem', value: '' }] })}>+ Filtro</button>
        {filters.length > 0 && <button className="btn sm ghost" onClick={() => setSchema({ filters: [] })}>Limpar filtros</button>}
        {schema.view === 'board' && groupable.length > 1 && <label className="muted" style={{ fontSize: 13 }}>Agrupar por <select className="input" value={groupProp?.id} onChange={e => setSchema({ groupBy: e.target.value })}>{groupable.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>}
        {schema.hidden?.length ? <span className="muted" style={{ fontSize: 13 }}>Ocultas: {schema.hidden.map(h => { const p = schema.props.find(x => x.id === h); return p && <button key={h} className="chip" onClick={() => setSchema({ hidden: schema.hidden!.filter(x => x !== h) })}>👁 {p.name}</button> })}</span> : null}
      </div>
    </motion.div>}</AnimatePresence>

    {schema.view === 'table' && <div className="db-table-w"><table className="db-table">
      <thead><tr>
        <th onClick={() => sortBy('title')}>Aa Nome{arrow('title')}</th>
        {visible.map(p => <th key={p.id}>
          <span onClick={() => sortBy(p.id)}>{TYPE_ICON[p.type]} {p.name}{arrow(p.id)}</span>
          <button className="db-th-m" onClick={() => setColMenu(colMenu === p.id ? null : p.id)}>⋯</button>
          <AnimatePresence>{colMenu === p.id && <motion.div className="db-menu" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <input className="db-in" defaultValue={p.name} onBlur={e => setProp(p.id, { name: e.target.value || p.name })} onKeyDown={e => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
            <div className="db-menu-t">Tipo</div>
            {(Object.keys(TYPE_LABEL) as PropType[]).map(t => <button key={t} className={p.type === t ? 'on' : ''} onClick={() => setProp(p.id, { type: t, options: t === 'select' || t === 'multi' ? p.options ?? [] : p.options })}>{TYPE_ICON[t]} {TYPE_LABEL[t]}</button>)}
            {p.type === 'formula' && <><div className="db-menu-t">Fórmula</div>
              <input className="db-in" defaultValue={p.formula ?? ''} placeholder="Ex.: Horas * Valor" onBlur={e => setProp(p.id, { formula: e.target.value })} onKeyDown={e => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
              <div className="muted" style={{ fontSize: 11, padding: '2px 8px' }}>Use nomes das colunas, + − * /, ( ), min, max, arred, abs, hoje</div></>}
            {p.type === 'relation' && <><div className="db-menu-t">Ligar com</div>
              <select className="db-in" value={p.relDb ?? ''} onChange={e => setProp(p.id, { relDb: e.target.value || undefined })}><option value="">Qualquer página</option>{data.notes.filter(n => n.db && !n.trashed && n.id !== db.id).map(n => <option key={n.id} value={n.id}>{n.icon} {n.title}</option>)}</select></>}
            <button onClick={() => { setSchema({ hidden: [...(schema.hidden ?? []), p.id] }); setColMenu(null) }}>👁 Ocultar coluna</button>
            <button className="danger" onClick={() => { setSchema({ props: schema.props.filter(x => x.id !== p.id) }); setColMenu(null) }}>Excluir propriedade</button>
          </motion.div>}</AnimatePresence>
        </th>)}
        <th className="db-add-c"><button onClick={() => setSchema({ props: [...schema.props, { id: uid(), name: 'Propriedade', type: 'text' }] })}>+</button></th>
      </tr></thead>
      <tbody>
        {rows.map(r => <motion.tr key={r.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <td className="db-title"><span>{r.icon ?? '📄'}</span><input className="db-in" value={r.title} placeholder="Sem título" onChange={e => upsertNote({ id: r.id, title: e.target.value })} /><button className="db-open" onClick={() => open(r.id)}>Abrir</button></td>
          {visible.map(p => <td key={p.id}><PropValue prop={p} value={cellValue(r, p, schema.props)} onChange={v => setVal(r, p.id, v)} onAddOption={n => addOption(p.id, n)} /></td>)}
          <td />
        </motion.tr>)}
        <tr><td colSpan={visible.length + 2}><button className="db-new" onClick={() => addRow()}>+ Nova linha</button></td></tr>
      </tbody>
      <tfoot><tr>
        {[{ id: 'title' } as Prop, ...visible].map(p => { const k = schema.calc?.[p.id]; const real = p.id === 'title' ? undefined : p
          return <td key={p.id} className="db-calc"><select value={k ?? ''} title="Calcular" onChange={e => setSchema({ calc: { ...schema.calc, [p.id]: (e.target.value || undefined) as Calc } })}>
            <option value="">{k ? '' : 'Calcular'}</option>{(Object.keys(CALCS) as Calc[]).filter(c => p.type === 'number' || p.type === 'progress' ? true : p.type === 'checkbox' ? ['contar', 'marcados'].includes(c) : ['contar', 'preenchidos', 'vazios'].includes(c)).map(c => <option key={c} value={c}>{CALCS[c]}</option>)}
          </select>{k && <b>{calc(rows, real, k)}</b>}</td> })}
        <td />
      </tr></tfoot>
    </table></div>}

    {schema.view === 'board' && (groupProp ? <div className="db-board">
      {(groupProp.type === 'checkbox' ? [true, false] : [...(groupProp.options ?? []).map(o => o.name), undefined]).map(g => {
        const opt = groupProp.options?.find(o => o.name === g)
        const inG = (r: Note) => { const v = r.props?.[groupProp.id]; return groupProp.type === 'checkbox' ? !!v === g : groupProp.type === 'multi' ? (g === undefined ? !multiVals(v).length : multiVals(v).includes(g as string)) : (v ?? undefined) === g }
        const items = rows.filter(inG)
        const drop = () => { const r = rows.find(x => x.id === dragRow); if (r && !inG(r)) {
          if (groupProp.type === 'multi') { const cur = multiVals(r.props?.[groupProp.id]); setVal(r, groupProp.id, g === undefined ? undefined : [...cur, g].join(', ')) } else setVal(r, groupProp.id, g) } setDragRow(null) }
        return <div key={String(g ?? '_')} className="db-col" onDragOver={e => e.preventDefault()} onDrop={drop}>
          <div className="db-col-h">{groupProp.type === 'checkbox' ? <span className="pill-o">{g ? '☑ ' : '☐ '}{groupProp.name}</span> : opt ? <span className="pill-o" style={{ background: `color-mix(in srgb, ${opt.color} 28%, transparent)` }}>{String(g)}</span> : <span className="muted">Sem {groupProp.name.toLowerCase()}</span>}<span className="muted">{items.length}</span></div>
          {items.map(r => <motion.div layout key={r.id} className="db-card" draggable onDragStart={() => setDragRow(r.id)} onClick={() => open(r.id)} whileHover={{ y: -2 }}>
            <b>{r.icon} {r.title || 'Sem título'}</b>
            <div className="db-card-p">{visible.filter(p => p.id !== groupProp.id && cellValue(r, p, schema.props) !== undefined && p.type !== 'updated' && p.type !== 'relation' && p.type !== 'created').map(p => <span key={p.id} className="chip">{show(p, cellValue(r, p, schema.props))}</span>)}</div>
          </motion.div>)}
          <button className="db-new" onClick={() => addRow(g === undefined ? {} : { [groupProp.id]: g as string })}>+ Novo</button>
        </div>
      })}
    </div> : <Empty icon="board" text="Adicione uma propriedade de Seleção, Multi-seleção ou Caixa para ver o quadro" />)}

    {schema.view === 'gallery' && <div className="db-gallery">
      {rows.map(r => <motion.button key={r.id} className="db-gcard" onClick={() => open(r.id)} whileHover={{ y: -4 }} layout>
        <span className="db-gc" style={{ background: coverBg(r.cover) ?? 'var(--card-2)' }}>{!r.cover && <span style={{ fontSize: 34 }}>{r.icon ?? '📄'}</span>}</span>
        <span className="db-gt">{r.cover && r.icon} {r.title || 'Sem título'}</span>
        <span className="db-card-p" style={{ padding: '0 12px 12px' }}>{visible.filter(p => r.props?.[p.id] !== undefined && p.type !== 'checkbox' && p.type !== 'relation').slice(0, 3).map(p => <span key={p.id} className="chip">{show(p, r.props![p.id])}</span>)}</span>
      </motion.button>)}
      <button className="db-gcard ghost" onClick={() => addRow()}><span className="db-gc" /><span className="db-gt muted">+ Novo</span></button>
    </div>}

    {schema.view === 'list' && <div className="db-list">
      {rows.map(r => <motion.div layout key={r.id} className="db-li" onClick={() => open(r.id)}>
        <span>{r.icon ?? '📄'}</span><b>{r.title || 'Sem título'}</b><span style={{ flex: 1 }} />
        {visible.filter(p => r.props?.[p.id] !== undefined && p.type !== 'checkbox' && p.type !== 'relation').slice(0, 3).map(p => <span key={p.id} className="chip">{show(p, r.props![p.id])}</span>)}
      </motion.div>)}
      <button className="db-new" onClick={() => addRow()}>+ Nova linha</button>
    </div>}
    {(schema.view === 'calendar' || schema.view === 'timeline') && !dateProp && <Empty icon="cal" text="Para ver no calendário, o banco precisa de uma propriedade de Data" action="Adicionar Data" onAction={addDateProp} />}

    {schema.view === 'calendar' && dateProp && (() => {
      const first = new Date(month), start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7))
      const days = Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d })
      const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      const today = iso(new Date())
      return <div className="db-cal">
        <div className="row" style={{ gap: 8, marginBottom: 8 }}>
          <button className="btn sm ghost" onClick={() => setMonth(m => new Date(m.getFullYear(), m.getMonth() - 1, 1))}>‹</button>
          <b>{(m => m[0].toUpperCase() + m.slice(1))(month.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }))}</b>
          <button className="btn sm ghost" onClick={() => setMonth(m => new Date(m.getFullYear(), m.getMonth() + 1, 1))}>›</button>
          <span className="muted" style={{ fontSize: 12, marginLeft: 'auto' }}>pela propriedade “{dateProp.name}” · arraste para mudar a data</span>
        </div>
        <div className="db-cal-g">{['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'].map(w => <span key={w} className="db-cal-w">{w}</span>)}
          {days.map(d => { const ds = iso(d), items = rows.filter(r => r.props?.[dateProp.id] === ds)
            return <div key={ds} className={`db-cal-d ${d.getMonth() !== month.getMonth() ? 'is-out' : ''} ${ds === today ? 'today' : ''} ${dragTo === ds ? 'over' : ''}`}
              onDragOver={e => { e.preventDefault(); setDragTo(ds) }} onDragLeave={() => setDragTo(null)}
              onDrop={() => { if (dragRow) { const r = rows.find(x => x.id === dragRow); if (r) setVal(r, dateProp.id, ds) } setDragRow(null); setDragTo(null) }}
              onDoubleClick={() => { const n = addRow({ [dateProp.id]: ds }); open(n.id) }}>
              <span className="db-cal-n">{d.getDate()}</span>
              {items.map(r => <motion.button layout key={r.id} draggable onDragStart={() => setDragRow(r.id)} className="db-cal-i" onClick={() => open(r.id)}>{r.icon ?? '📄'} {r.title || 'Sem título'}</motion.button>)}
            </div> })}
        </div>
      </div>
    })()}

    {schema.view === 'timeline' && dateProp && (() => {
      const dated = rows.filter(r => r.props?.[dateProp.id]).sort((a, b) => String(a.props![dateProp.id]).localeCompare(String(b.props![dateProp.id])))
      const base = new Date(); base.setDate(base.getDate() - 7); base.setHours(12)
      const days = Array.from({ length: 42 }, (_, i) => { const d = new Date(base); d.setDate(base.getDate() + i); return d })
      const idx = (ds: string) => Math.round((new Date(ds + 'T12:00').getTime() - base.getTime()) / 864e5)
      return <div className="db-tl">
        <div className="db-tl-h">{days.map((d, i) => <span key={i} className={d.getDay() === 1 ? 'wk' : ''}>{d.getDay() === 1 || i === 0 ? `${d.getDate()}/${d.getMonth() + 1}` : ''}</span>)}</div>
        <div className="db-tl-today" style={{ left: `calc(${(7 / 42) * 100}% + 3px)` }} />
        {dated.map(r => { const i = idx(String(r.props![dateProp.id])), fimS = endProp ? String(r.props?.[endProp.id] ?? '') : ''
          const j = fimS ? Math.max(i, idx(fimS)) : i
          if (j < 0 || i > 41) return null
          const a = Math.max(0, i), b = Math.min(41, j)
          return <div key={r.id} className="db-tl-r"><motion.button layout className="db-tl-bar" title={fimS ? `${r.props![dateProp.id]} → ${fimS}` : ''} style={{ left: `${(a / 42) * 100}%`, ...(fimS ? { width: `${((b - a + 1) / 42) * 100}%`, minWidth: 0 } : {}) }} onClick={() => open(r.id)} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }}>{r.icon ?? '📄'} {r.title || 'Sem título'}</motion.button></div> })}
        {!dated.length && <div className="muted" style={{ padding: 12 }}>Nenhuma linha com data nas próximas semanas.</div>}
        {!endProp && <button className="btn sm ghost" style={{ margin: 8 }} onClick={() => setSchema({ props: [...schema.props, { id: 'p' + Date.now().toString(36), name: 'Fim', type: 'date' }] })}>+ Data de fim (barras de início a fim)</button>}
      </div>
    })()}

    {!rows.length && !['board', 'calendar', 'timeline'].includes(schema.view) && <div className="muted" style={{ padding: '10px 4px', fontSize: 13 }}>{q ? 'Nada encontrado.' : 'Vazio — clique em "+ Novo" para criar a primeira linha.'}</div>}
  </div>
}
