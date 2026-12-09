import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useStore } from '../lib/store'
import { Btn, Icon, spring } from './ui'
import { KaiFace } from './Kai'
import { applyImport, buildImport, FIELD_LABEL, guessFields, parseTable, readXlsx, type Field } from '../lib/sheet'
import { fmt } from '../lib/date'
import { play } from '../lib/sound'

/** Importar planilha (Excel, CSV ou colado do Power BI) → tarefas. Abre com o evento 'kairotec:import'. */
export function ImportSheet() {
  const { data, replaceAll, toast } = useStore()
  const [open, setOpen] = useState(false)
  const [rows, setRows] = useState<string[][]>([])
  const [fields, setFields] = useState<Field[]>([])
  const [header, setHeader] = useState(true)
  const [paste, setPaste] = useState('')
  useEffect(() => { const h = () => { setOpen(true); setRows([]); setPaste('') }; window.addEventListener('kairotec:import', h); return () => window.removeEventListener('kairotec:import', h) }, [])
  const load = (r: string[][]) => { if (!r.length) return toast('Não achei linhas nessa planilha'); setRows(r); setFields(guessFields(r[0])); setHeader(true) }
  const preview = useMemo(() => rows.length ? buildImport(data, rows, fields, header) : null, [data, rows, fields, header])
  const cols = Math.max(0, ...rows.slice(0, 6).map(r => r.length))
  const close = () => setOpen(false)

  return <AnimatePresence>{open && <motion.div className="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={close}>
    <motion.div className="modal imp" onMouseDown={e => e.stopPropagation()} initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }} transition={spring}>
      <div className="modal-h"><b style={{ fontSize: 17 }}>📥 Importar planilha</b><button className="btn ghost icon" onClick={close} aria-label="Fechar"><Icon n="x" /></button></div>
      <div className="modal-b">
        {!rows.length ? <>
          <div className="imp-hello"><KaiFace size={46} mood="happy" /><span className="muted">Traga suas entregas do Excel ou do Power BI: escolha o arquivo ou cole as linhas (com o cabeçalho). Eu descubro as colunas sozinha.</span></div>
          <label className="imp-drop" onDragOver={e => e.preventDefault()} onDrop={async e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) load(/\.xlsx$/i.test(f.name) ? await readXlsx(f) : parseTable(await f.text())) }}>
            <Icon n="sheet" s={26} /><b>Escolher arquivo .xlsx ou .csv</b><small className="muted">ou arraste para cá</small>
            <input type="file" hidden accept=".xlsx,.csv,.txt,text/csv" onChange={async e => { const f = e.target.files?.[0]; if (f) { try { load(/\.xlsx$/i.test(f.name) ? await readXlsx(f) : parseTable(await f.text())) } catch { toast('Não consegui ler esse arquivo') } } }} />
          </label>
          <textarea className="input" rows={5} placeholder={'…ou cole aqui (Ctrl+V) linhas copiadas do Excel:\nAtividade\tPrazo\tProjeto\tPrioridade\nDashboard OTIF\t15/12\tBI Logística\tAlta'} value={paste} onChange={e => setPaste(e.target.value)} />
          <div className="row" style={{ justifyContent: 'flex-end' }}><Btn variant="primary" disabled={!paste.trim()} onClick={() => load(parseTable(paste))}>Ler colunas</Btn></div>
        </> : <>
          <div className="muted" style={{ fontSize: 13 }}>Confira o que cada coluna é (já adivinhei):</div>
          <div className="imp-table-w"><table className="imp-table">
            <thead><tr>{Array.from({ length: cols }, (_, i) => <th key={i}><select className="input" value={fields[i] ?? 'ignorar'} onChange={e => setFields(f => { const x = [...f]; x[i] = e.target.value as Field; return x })}>
              {(Object.keys(FIELD_LABEL) as Field[]).map(k => <option key={k} value={k}>{FIELD_LABEL[k]}</option>)}</select></th>)}</tr></thead>
            <tbody>{rows.slice(0, 6).map((r, i) => <tr key={i} className={i === 0 && header ? 'hd' : ''}>{Array.from({ length: cols }, (_, j) => <td key={j}>{r[j]}</td>)}</tr>)}</tbody>
          </table></div>
          <label className="row" style={{ gap: 6, fontSize: 13 }}><input type="checkbox" checked={header} onChange={e => setHeader(e.target.checked)} /> A primeira linha é o cabeçalho</label>
          {preview && <div className="imp-sum">
            <b>{preview.tasks.length} {preview.tasks.length === 1 ? 'tarefa' : 'tarefas'}</b> para importar
            {preview.newProjects.length > 0 && <> · {preview.newProjects.length} {preview.newProjects.length === 1 ? 'projeto novo' : 'projetos novos'} ({preview.newProjects.join(', ')})</>}
            {preview.dupes > 0 && <> · {preview.dupes} já existiam (puladas)</>}
            {preview.skipped > 0 && <> · {preview.skipped} sem título (puladas)</>}
            {preview.problemas.length > 0 && <details className="imp-err" open={preview.problemas.length <= 5}><summary>⚠️ {preview.problemas.length} {preview.problemas.length === 1 ? 'aviso' : 'avisos'} — veja quais linhas</summary>
              <ul>{preview.problemas.slice(0, 50).map((p, i) => <li key={i}><b>Linha {p.linha}:</b> {p.motivo}</li>)}{preview.problemas.length > 50 && <li>…e mais {preview.problemas.length - 50}</li>}</ul></details>}
            <ul>{preview.tasks.slice(0, 4).map((t, i) => <li key={i}>{t.title}{t.due ? ` · ${fmt(t.due)}` : ''}{t.priority === 'alta' ? ' 🔥' : ''}</li>)}{preview.tasks.length > 4 && <li className="muted">…e mais {preview.tasks.length - 4}</li>}</ul>
          </div>}
        </>}
      </div>
      {rows.length > 0 && <div className="modal-f">
        <Btn variant="ghost" onClick={() => setRows([])} style={{ marginRight: 'auto' }}>Voltar</Btn>
        <Btn variant="primary" disabled={!preview?.tasks.length} onClick={() => { replaceAll(applyImport(data, preview!)); play('chime'); toast(`${preview!.tasks.length} tarefas importadas ✨ · Ctrl+Z desfaz`); close() }}><Icon n="check" /> Importar</Btn>
      </div>}
    </motion.div>
  </motion.div>}</AnimatePresence>
}
