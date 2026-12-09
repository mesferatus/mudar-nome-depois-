import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { useStore, uid } from '../lib/store'
import { correl, kpiRows, kpiStatus, moodVsDone, parseCsv } from '../lib/extras'
import { kpiAlert, kpiAnomaly } from '../lib/more'
import { play } from '../lib/sound'
import type { Kpi } from '../lib/types'
import { Card, Empty } from './ui'

/** Linha simples em SVG (sem biblioteca). */
export function Spark({ vals, meta, h = 46, w = 220 }: { vals: number[]; meta?: number; h?: number; w?: number }) {
  if (vals.length < 2) return <svg width={w} height={h} />
  const all = meta !== undefined ? [...vals, meta] : vals, mn = Math.min(...all), mx = Math.max(...all), sp = mx - mn || 1
  const y = (v: number) => h - 4 - ((v - mn) / sp) * (h - 8), x = (i: number) => (i / (vals.length - 1)) * (w - 6) + 3
  const d = vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  return <svg width="100%" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" style={{ height: h }}>
    {meta !== undefined && <line x1={0} x2={w} y1={y(meta)} y2={y(meta)} stroke="var(--muted)" strokeDasharray="3 3" strokeWidth={1} />}
    <motion.path d={d} fill="none" stroke="var(--accent)" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: .8 }} />
    <circle cx={x(vals.length - 1)} cy={y(vals[vals.length - 1])} r={3.5} fill="var(--accent)" />
  </svg>
}

/** Indicadores próprios (OTIF, lead time, estoque…) com histórico e meta. */
export function KpiPanel() {
  const { data, replaceAll, toast } = useStore()
  const kpis = data.kpis ?? []
  const [novo, setNovo] = useState(false)
  const [form, setForm] = useState({ nome: '', unidade: '%', meta: '', maior: true })
  const [val, setVal] = useState<Record<string, string>>({})
  const save = (k: Kpi[]) => replaceAll({ ...data, kpis: k })
  const hoje = new Date().toISOString().slice(0, 10)
  const add = () => { if (!form.nome.trim()) return
    save([...kpis, { id: uid(), nome: form.nome.trim(), unidade: form.unidade.trim() || undefined, meta: form.meta === '' ? undefined : Number(form.meta.replace(',', '.')), maiorMelhor: form.maior, pontos: [] }])
    setForm({ nome: '', unidade: '%', meta: '', maior: true }); setNovo(false) }
  const lancar = (k: Kpi) => { const v = Number((val[k.id] ?? '').replace(',', '.')); if (val[k.id] === undefined || val[k.id] === '' || isNaN(v)) return
    save(kpis.map(x => x.id === k.id ? { ...x, pontos: [...x.pontos.filter(p => p.date !== hoje), { date: hoje, v }].sort((a, b) => a.date.localeCompare(b.date)).slice(-120) } : x))
    setVal(s => ({ ...s, [k.id]: '' }))
    const an = kpiAnomaly(k.pontos, v), al = kpiAlert(k, v) ?? (an ? `📉 ${k.nome}: ${v}${k.unidade ?? ''} está ${an}` : null); toast(al ?? `📊 ${k.nome}: ${v}${k.unidade ?? ''} lançado`)
    if (al) { play('boing'); try { if ('Notification' in window && Notification.permission === 'granted') new Notification('Kairotec · indicador', { body: al }) } catch { /* ignore */ } } }
  const importar = async (f: File) => {
    let rows: string[][]
    if (/\.xlsx$/i.test(f.name)) { const ExcelJS = (await import('exceljs')).default; const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await f.arrayBuffer())
      rows = []; wb.worksheets[0]?.eachRow(r => { rows.push((r.values as unknown[]).slice(1).map(v => v instanceof Date ? v.toISOString().slice(0, 10) : v && typeof v === 'object' && 'result' in v ? String((v as { result: unknown }).result) : String(v ?? ''))) }) }
    else rows = parseCsv(await f.text())
    const pts = kpiRows(rows)
    if (!pts.length) { toast('Não achei dados. Use colunas: Data, Indicador, Valor (ou Data + uma coluna por indicador)'); return }
    const ks = [...kpis]
    for (const p of pts) { let k = ks.find(x => x.nome.toLowerCase() === p.nome.toLowerCase()); if (!k) { k = { id: uid(), nome: p.nome, maiorMelhor: true, pontos: [] }; ks.push(k) }
      const i = ks.indexOf(k); ks[i] = { ...k, pontos: [...k.pontos.filter(x => x.date !== p.date), { date: p.date, v: p.v }].sort((a, b) => a.date.localeCompare(b.date)).slice(-120) } }
    save(ks); toast(`📊 ${pts.length} valores importados`)
  }
  return <Card title={<span className="row" style={{ gap: 8 }}>Meus indicadores <button className="btn sm ghost" onClick={() => setNovo(v => !v)}>{novo ? 'Cancelar' : '+ Indicador'}</button>
    <label className="btn sm ghost" title="Importar de planilha (Data, Indicador, Valor)">⬆ Planilha<input type="file" accept=".csv,.xlsx,.txt" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) importar(f) }} /></label></span>} sub="você lança, a Kai acompanha" delay={.05} className="ins-wide">
    {novo && <div className="kpi-new">
      <input className="input" placeholder="Nome (ex.: OTIF)" value={form.nome} onChange={e => setForm({ ...form, nome: e.target.value })} />
      <input className="input" placeholder="Unidade" value={form.unidade} onChange={e => setForm({ ...form, unidade: e.target.value })} style={{ width: 80 }} />
      <input className="input" placeholder="Meta" inputMode="decimal" value={form.meta} onChange={e => setForm({ ...form, meta: e.target.value })} style={{ width: 80 }} />
      <select className="input" value={form.maior ? '1' : '0'} onChange={e => setForm({ ...form, maior: e.target.value === '1' })} style={{ width: 'auto' }}><option value="1">maior é melhor</option><option value="0">menor é melhor</option></select>
      <button className="btn sm primary" onClick={add}>Criar</button>
    </div>}
    {!kpis.length && !novo ? <Empty icon="chart" text="Crie um indicador e lance o valor quando quiser (dia, semana ou mês)" action="Indicador" onAction={() => setNovo(true)} /> :
      <div className="kpi-grid">{kpis.map(k => { const s = kpiStatus(k)
        return <div key={k.id} className="kpi-c">
          <div className="row" style={{ gap: 6 }}><b style={{ flex: 1 }}>{k.nome}</b>
            {s.bom !== undefined && <span className="chip" style={{ color: s.bom ? 'var(--ok)' : 'var(--warn)' }}>{s.bom ? 'na meta' : 'fora da meta'}</span>}
            <button className="btn ghost icon sm" title="Excluir" onClick={() => confirm(`Excluir o indicador ${k.nome}?`) && save(kpis.filter(x => x.id !== k.id))}>✕</button></div>
          <div className="kpi-v">{s.last ? s.last.v.toLocaleString('pt-BR') : '—'}<small>{k.unidade}</small>
            {s.delta !== undefined && s.delta !== 0 && <span style={{ color: (s.delta > 0) === (k.maiorMelhor ?? true) ? 'var(--ok)' : 'var(--warn)' }}>{s.delta > 0 ? '▲' : '▼'} {Math.abs(Math.round(s.delta * 100) / 100).toLocaleString('pt-BR')}</span>}</div>
          <Spark vals={s.serie.map(p => p.v)} meta={k.meta} />
          <div className="row" style={{ gap: 6 }}><input className="input" inputMode="decimal" placeholder={`Valor de hoje${k.meta !== undefined ? ` (meta ${k.meta})` : ''}`} value={val[k.id] ?? ''} onChange={e => setVal(v => ({ ...v, [k.id]: e.target.value }))} onKeyDown={e => e.key === 'Enter' && lancar(k)} />
            <button className="btn sm" onClick={() => lancar(k)}>Lançar</button></div>
        </div> })}</div>}
  </Card>
}

/** Humor × entregas nos últimos 30 dias. */
export function MoodChart() {
  const { data } = useStore()
  const rows = useMemo(() => moodVsDone(data, 30), [data])
  const c = correl(rows), maxD = Math.max(1, ...rows.map(r => r.done))
  const face = ['', '😣', '😕', '😐', '🙂', '🤩']
  const txt = c === null ? 'Registre seu humor em Bem-estar por alguns dias para ver a relação.'
    : c > .3 ? 'Nos dias em que você está melhor, você entrega mais. Cuidar de você é produtivo 💛'
    : c < -.3 ? 'Você entrega mais nos dias difíceis — cuidado para não usar trabalho como fuga.'
    : 'Seu humor e suas entregas andam bem independentes.'
  return <Card title="Humor × produtividade" sub="últimos 30 dias" delay={.1} className="ins-wide">
    <div className="mood-ch">{rows.map(r => <div key={r.date} title={`${r.date.slice(8)}/${r.date.slice(5, 7)}: ${r.done} entregas${r.mood ? ' · humor ' + r.mood : ''}`}>
      <span className="mood-f">{r.mood ? face[r.mood] : ''}</span>
      <motion.i initial={{ height: 0 }} animate={{ height: `${(r.done / maxD) * 100}%` }} transition={{ duration: .5 }} style={{ background: r.mood ? `color-mix(in srgb, var(--accent) ${30 + r.mood * 14}%, var(--hover))` : 'var(--line)' }} />
    </div>)}</div>
    <p className="muted" style={{ fontSize: 13, margin: '8px 0 0' }}>{txt}</p>
  </Card>
}
