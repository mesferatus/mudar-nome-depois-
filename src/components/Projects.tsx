import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useStore, uid } from '../lib/store'
import { applyTemplate, PROJ_TEMPLATES, type ProjTemplate } from '../lib/more'
import { useEditors } from './editors'
import { Btn, DoneToggle, Empty, Icon, spring } from './ui'
import { fmt, today } from '../lib/date'
import type { FileLink, Milestone, Project } from '../lib/types'
import { STATUS_LABEL } from '../lib/types'

const nid = () => Math.random().toString(36).slice(2, 9)
const kindOf = (url: string): FileLink['kind'] => /^https?:/i.test(url) ? 'link' : /\.[a-z0-9]{2,5}$/i.test(url) ? 'arquivo' : 'pasta'
const ICON: Record<FileLink['kind'], string> = { pasta: '📁', arquivo: '📄', link: '🔗' }

/** Abre uma pasta/arquivo: no .exe abre direto; no navegador, links abrem e caminhos são copiados. */
export async function openLink(url: string, toast: (m: string) => void) {
  const desk = window.kairotecDesktop
  if (desk?.open) { const r = await desk.open(url); if (!r.ok) toast(r.error ?? 'Não consegui abrir'); return }
  if (/^https?:/i.test(url)) { window.open(url, '_blank', 'noopener'); return }
  try { await navigator.clipboard.writeText(url); toast('Caminho copiado · cole no Explorador de Arquivos (no app de PC ele abre direto)') } catch { toast(url) }
}

/** Gestão de entregas por projeto (ideia do OpenProject, bem mais simples): marcos, pastas/arquivos e entregas. */
export function Projects({ filter }: { filter?: string }) {
  const { data, upsertProject, upsertTask, toast, replaceAll } = useStore()
  const [tpl, setTpl] = useState(false)
  const fromTpl = (t: ProjTemplate) => { replaceAll(applyTemplate(data, t, today(), uid)); setTpl(false); toast(`${t.icon} Projeto “${t.name}” criado com ${t.tasks.length} tarefas encadeadas`) }
  const tplMenu = tpl && <div className="tpl-proj">{PROJ_TEMPLATES.map(t => <button key={t.id} onClick={() => fromTpl(t)}><span>{t.icon}</span><b>{t.name}</b><small>{t.tasks.length} tarefas</small></button>)}</div>
  const { editTask } = useEditors()
  const [open, setOpen] = useState<string | null>(data.projects[0]?.id ?? null)
  const list = data.projects.filter(p => !filter || filter === 'all' || p.id === filter)
  if (!data.projects.length) return <div><Empty icon="board" text="Crie um projeto para organizar entregas, marcos e pastas" action="Projeto" onAction={() => upsertProject({ name: 'Novo projeto', color: '#5b8def' })} />
    <div style={{ textAlign: 'center' }}><Btn variant="sm ghost" onClick={() => setTpl(v => !v)}>✨ Começar de um modelo</Btn></div>{tplMenu}</div>

  return <div className="prj">
    {list.map((p, i) => {
      const tasks = data.tasks.filter(t => t.projectId === p.id)
      const done = tasks.filter(t => t.status === 'done').length, pct = tasks.length ? Math.round(done / tasks.length * 100) : 0
      const ms = [...(p.milestones ?? [])].sort((a, b) => (a.date ?? '9').localeCompare(b.date ?? '9'))
      const next = ms.find(m => !m.done)
      const on = open === p.id
      const set = (patch: Partial<Project>) => upsertProject({ id: p.id, ...patch })
      return <motion.div key={p.id} className={`card prj-c ${on ? 'on' : ''}`} layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: i * .04 }} style={{ '--pc': p.color } as React.CSSProperties}>
        <button className="prj-h" onClick={() => setOpen(on ? null : p.id)}>
          <span className="prj-dot" />
          <span className="prj-t"><b>{p.name}</b><small>{tasks.length - done} abertas · {done} concluídas{next ? ` · próximo marco: ${next.title}${next.date ? ` (${fmt(next.date)})` : ''}` : ''}</small></span>
          <span className="prj-pct"><i style={{ width: `${pct}%` }} /></span><b className="mono" style={{ fontSize: 12, width: 38, textAlign: 'right' }}>{pct}%</b>
          <motion.span animate={{ rotate: on ? 90 : 0 }} className="muted">›</motion.span>
        </button>
        <AnimatePresence initial={false}>{on && <motion.div className="prj-b" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
          <textarea className="input prj-desc" rows={2} placeholder="Do que se trata esse projeto? Objetivo, cliente, contexto…" value={p.desc ?? ''} onChange={e => set({ desc: e.target.value })} />
          <div className="prj-grid">
            <section>
              <div className="side-sec">🚩 Marcos</div>
              <div className="prj-ms">{ms.map(m => <MilestoneRow key={m.id} m={m} color={p.color}
                onChange={x => set({ milestones: (p.milestones ?? []).map(y => y.id === m.id ? { ...y, ...x } : y) })}
                onDelete={() => set({ milestones: (p.milestones ?? []).filter(y => y.id !== m.id) })} />)}</div>
              <AddRow placeholder="Novo marco (ex.: Entrega do dashboard)" withDate onAdd={(title, date) => set({ milestones: [...(p.milestones ?? []), { id: nid(), title, date }] })} />
            </section>
            <section>
              <div className="side-sec">📁 Pastas e arquivos</div>
              <div className="prj-drop" onDragOver={e => e.preventDefault()} onDrop={e => {
                e.preventDefault()
                const files = [...e.dataTransfer.files]; const desk = window.kairotecDesktop
                const add: FileLink[] = files.map(f => { const path = desk?.pathOf?.(f) ?? ''; return path ? { id: nid(), name: f.name, url: path, kind: f.type || /\.[a-z0-9]{2,5}$/i.test(f.name) ? 'arquivo' : 'pasta' } : null }).filter(Boolean) as FileLink[]
                const url = e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain')
                if (!add.length && url) add.push({ id: nid(), name: url.split(/[\\/]/).filter(Boolean).pop() ?? url, url, kind: kindOf(url) })
                if (!add.length) return toast(desk ? 'Não consegui ler esse item' : 'No navegador, cole o caminho ou link abaixo (no app de PC dá para arrastar)')
                set({ links: [...(p.links ?? []), ...add] }); toast(`${add.length} ${add.length === 1 ? 'item ligado' : 'itens ligados'} ao projeto 📁`)
              }}>
                {(p.links ?? []).map(l => <div key={l.id} className="prj-link">
                  <button className="prj-open" onClick={() => openLink(l.url, toast)} title={l.url}><span>{ICON[l.kind]}</span><b>{l.name}</b><small className="muted">{l.url}</small></button>
                  <button className="btn ghost icon sm" onClick={() => set({ links: (p.links ?? []).filter(x => x.id !== l.id) })} aria-label="Remover"><Icon n="x" s={13} /></button>
                </div>)}
                {!(p.links ?? []).length && <div className="muted prj-hint">Arraste pastas e arquivos para cá{window.kairotecDesktop ? '' : ' (no app de PC)'}, ou cole o caminho / link do OneDrive abaixo.</div>}
              </div>
              <AddRow placeholder="C:\Users\…\Entregas\Inbound ou link do SharePoint" onAdd={url => set({ links: [...(p.links ?? []), { id: nid(), name: url.split(/[\\/]/).filter(Boolean).pop() ?? url, url, kind: kindOf(url) }] })} />
            </section>
          </div>
          <div className="side-sec" style={{ marginTop: 6 }}>📦 Entregas</div>
          <div className="prj-tasks">
            {[...tasks].sort((a, b) => (a.status === 'done' ? 1 : 0) - (b.status === 'done' ? 1 : 0) || (a.due ?? '9').localeCompare(b.due ?? '9')).map(t =>
              <div key={t.id} className={`prj-task ${t.status === 'done' ? 'done' : ''}`} onClick={() => editTask(t)}>
                <DoneToggle done={t.status === 'done'} color={p.color} onToggle={() => upsertTask({ id: t.id, status: t.status === 'done' ? 'todo' : 'done' })} />
                <span className="tt">{t.title}</span><span className="chip">{STATUS_LABEL[t.status]}</span>
                <span className="mono muted" style={{ fontSize: 12, color: t.status !== 'done' && t.due && t.due < today() ? 'var(--bad)' : undefined }}>{t.due ? fmt(t.due) : '—'}</span>
              </div>)}
            <button className="db-new" onClick={() => editTask({ projectId: p.id, due: today(), start: today() })}>+ Nova entrega neste projeto</button>
          </div>
        </motion.div>}</AnimatePresence>
      </motion.div>
    })}
    <Btn variant="sm ghost" onClick={() => { const n = upsertProject({ name: 'Novo projeto', color: ['#5b8def', '#e0a458', '#6fbf8e', '#c97b9b', '#9b7fd1'][data.projects.length % 5] }); setOpen(n.id) }}><Icon n="plus" s={14} /> Novo projeto</Btn>
    <Btn variant="sm ghost" onClick={() => setTpl(v => !v)}>✨ Modelo</Btn>{tplMenu}
  </div>
}

function MilestoneRow({ m, color, onChange, onDelete }: { m: Milestone; color: string; onChange: (p: Partial<Milestone>) => void; onDelete: () => void }) {
  const late = !m.done && m.date && m.date < today()
  return <div className={`prj-m ${m.done ? 'done' : ''}`}>
    <DoneToggle done={!!m.done} color={color} onToggle={() => onChange({ done: !m.done })} />
    <input className="prj-mt" value={m.title} onChange={e => onChange({ title: e.target.value })} />
    <input type="date" className="input prj-md" value={m.date ?? ''} onChange={e => onChange({ date: e.target.value || undefined })} style={{ color: late ? 'var(--bad)' : undefined }} />
    <button className="btn ghost icon sm" onClick={onDelete} aria-label="Excluir marco"><Icon n="x" s={13} /></button>
  </div>
}

function AddRow({ placeholder, withDate, onAdd }: { placeholder: string; withDate?: boolean; onAdd: (text: string, date?: string) => void }) {
  const [t, setT] = useState(''), [d, setD] = useState('')
  const go = () => { if (!t.trim()) return; onAdd(t.trim(), d || undefined); setT(''); setD('') }
  return <div className="row prj-add">
    <input className="input" placeholder={placeholder} value={t} onChange={e => setT(e.target.value)} onKeyDown={e => e.key === 'Enter' && go()} />
    {withDate && <input type="date" className="input prj-adate" value={d} onChange={e => setD(e.target.value)} onKeyDown={e => e.key === 'Enter' && go()} />}
    <Btn variant="sm" onClick={go} disabled={!t.trim()}><Icon n="plus" s={13} /></Btn>
  </div>
}
