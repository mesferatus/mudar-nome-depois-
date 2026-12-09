import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useStore } from '../lib/store'
import { Btn, Icon, Empty, spring, Modal } from '../components/ui'
import { COVERS, ICONS, coverBg } from '../lib/art'
import { TEMPLATES } from '../lib/blocks'
import type { Note } from '../lib/types'
import { cellValue } from '../lib/dbschema'
import { PageMap } from '../components/PageMap'
import { Database, PropValue, newDb } from '../components/Database'
import { download } from '../lib/sync'
import { takeNote } from '../lib/nav'
import { summarize, extractActions, toChecklist, suggestTags } from '../lib/kaidoc'
import { applyActions, describe, type Action } from '../lib/ai'
import { bnToMd, inlineMd, mdInline, type BnBlock } from '../lib/bn'
import type { KaiTool } from '../components/NotionEditor'
import { KaiFace } from '../components/Kai'

const NotionEditor = lazy(() => import('../components/NotionEditor').then(m => ({ default: m.NotionEditor })))
const tagsOf = (body: string) => [...new Set([...body.matchAll(/(?:^|\s)#([\p{L}\w-]+)/gu)].map(m => m[1]))]

/** Leva até o trecho citado no texto da página e faz ele piscar. */
function goToQuote(q: string) {
  const root = document.querySelector('.bn-editor'); if (!root) return
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n: Node | null
  const needle = q.slice(0, 60)
  while ((n = w.nextNode())) {
    const i = (n.textContent ?? '').indexOf(needle)
    if (i >= 0) {
      const r = document.createRange(); r.setStart(n, i); r.setEnd(n, Math.min((n.textContent ?? '').length, i + needle.length))
      const el = (n.parentElement?.closest('[data-content-type]') ?? n.parentElement) as HTMLElement
      el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.remove('cmt-flash'); void el.offsetWidth; el.classList.add('cmt-flash')
      const sel = getSelection(); sel?.removeAllRanges(); sel?.addRange(r); return
    }
  }
}

function Comments({ note, save }: { note: Note; save: (p: Partial<Note>) => void }) {
  const [txt, setTxt] = useState('')
  const [quote, setQuote] = useState('')
  const list = note.comments ?? []
  // guarda o último texto selecionado dentro da página (o clique no campo apaga a seleção)
  useEffect(() => {
    const h = () => { const s = getSelection(); const t = s?.toString().trim() ?? ''; if (t && s?.anchorNode && (s.anchorNode.parentElement?.closest('.bn-editor'))) setQuote(t.slice(0, 300)) }
    document.addEventListener('selectionchange', h); return () => document.removeEventListener('selectionchange', h)
  }, [])
  const add = () => { if (!txt.trim()) return; save({ comments: [...list, { id: Date.now().toString(36), text: txt.trim(), at: new Date().toISOString(), ...(quote ? { quote } : {}) }] }); setTxt(''); setQuote('') }
  return <div className="comments">
    <div className="side-sec" style={{ padding: '0 0 8px' }}>Comentários {list.length ? `· ${list.filter(c => !c.done).length} abertos` : ''}</div>
    <AnimatePresence initial={false}>{list.map(c => <motion.div key={c.id} layout className={`cmt ${c.done ? 'done' : ''}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }}>
      <span className="cmt-a">💬</span><div style={{ flex: 1, minWidth: 0 }}>
        {c.quote && <button className="cmt-q" onClick={() => goToQuote(c.quote!)} title="Ir até o trecho">“{c.quote}”</button>}
        <div>{c.text}</div><small className="muted">{new Date(c.at).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</small></div>
      <button title={c.done ? 'Reabrir' : 'Resolver'} onClick={() => save({ comments: list.map(x => x.id === c.id ? { ...x, done: !x.done } : x) })}>{c.done ? '↺' : '✓'}</button>
      <button title="Excluir" onClick={() => save({ comments: list.filter(x => x.id !== c.id) })}>✕</button>
    </motion.div>)}</AnimatePresence>
    {quote && <div className="cmt-quote-new"><span>Comentando o trecho: “{quote.slice(0, 90)}{quote.length > 90 ? '…' : ''}”</span><button className="btn ghost icon sm" onClick={() => setQuote('')} aria-label="Sem trecho"><Icon n="x" s={12} /></button></div>}
    <div className="row"><input className="input" placeholder={quote ? 'Seu comentário sobre o trecho… (Enter)' : 'Selecione um trecho do texto para comentar nele, ou escreva aqui… (Enter)'} value={txt} onChange={e => setTxt(e.target.value)} onKeyDown={e => e.key === 'Enter' && add()} /></div>
  </div>
}

export default function Notes() {
  const { data, upsertNote, removeNote, restoreNote, purgeNote, toast, replaceAll } = useStore()
  const [sel, setSel] = useState<string | undefined>(() => takeNote() ?? data.notes.find(n => n.pinned)?.id ?? data.notes.find(n => !n.parentId)?.id)
  const [q, setQ] = useState('')
  const [listOpen, setListOpen] = useState(true)
  const [picker, setPicker] = useState<'icon' | 'cover' | 'tpl' | 'menu' | 'move' | 'hist' | null>(null)
  const [trashOpen, setTrashOpen] = useState(false)
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
  const ed = useRef<any>(null)
  const [kaiMenu, setKaiMenu] = useState(false)
  const [rev, setRev] = useState(0)
  const [kaiOut, setKaiOut] = useState<{ acts: Action[]; on: Record<number, boolean> } | null>(null)
  useEffect(() => { setKaiOut(null); setKaiMenu(false) }, [sel])
  const note = data.notes.find(n => n.id === sel)

  const open = (id?: string) => { setSel(id); setListOpen(false); setPicker(null) }
  useEffect(() => { const h = () => { create() }; window.addEventListener('kairotec:new-page', h); return () => window.removeEventListener('kairotec:new-page', h) })
  useEffect(() => { const h = (e: Event) => { takeNote(); open((e as CustomEvent<string>).detail) }; window.addEventListener('kairotec:open-note', h); return () => window.removeEventListener('kairotec:open-note', h) }, [])
  const kids = (id?: string) => data.notes.filter(n => !n.trashed && (n.parentId ?? undefined) === id && (id ? true : !n.parentId)).sort((a, b) => (a.ordem ?? 1e9) - (b.ordem ?? 1e9) || a.title.localeCompare(b.title))
  const isDb = (id?: string) => !!data.notes.find(n => n.id === id)?.db
  const parentDb = note?.parentId ? data.notes.find(n => n.id === note.parentId && n.db) : undefined
  const crumbs = useMemo(() => { const c: Note[] = []; let p = note; while (p?.parentId) { p = data.notes.find(n => n.id === p!.parentId); if (p) c.unshift(p) } return c }, [note, data.notes])
  const backlinks = note ? data.notes.filter(n => !n.trashed && n.id !== note.id && n.body.includes(`[[${note.title}]]`)) : []
  const trash = data.notes.filter(n => n.trashed && !data.notes.find(p => p.id === n.parentId)?.trashed)
  const hits = q ? data.notes.filter(n => !n.trashed && (n.title + ' ' + n.body).toLowerCase().includes(q.toLowerCase())) : []

  const create = (opts: Partial<Note> = {}) => {
    const n = upsertNote({ title: '', icon: '📄', folder: 'Geral', body: '', ...opts })
    if (opts.parentId) upsertNote({ id: opts.parentId, expanded: true })
    open(n.id); if (!opts.title) { let k = 0; const f = () => { const el = document.querySelector('.ntitle') as HTMLInputElement | null; if (el && !el.value) el.focus(); else if (k++ < 20) setTimeout(f, 80) }; setTimeout(f, 120) } return n
  }
  const pdfIn = useRef<HTMLInputElement>(null)
  const [mapa, setMapa] = useState(false)
  const readPdf = async (f: File) => {
    if (f.size > 40e6) { toast('PDF grande demais (máx. 40 MB)'); return }
    toast('📄 A Kai está lendo o PDF…')
    try {
      const { pdfText, pdfToMd, ocrImages, pdfCanvases } = await import('../lib/pdf')
      const isImg = f.type.startsWith('image/')
      let text = '', pages = 1
      if (!isImg) { const bytes = await f.arrayBuffer(); const r = await pdfText(bytes.slice(0)); text = r.text; pages = r.pages
        if (!text) { if (!navigator.onLine) { toast('PDF escaneado: preciso de internet na 1ª vez para baixar o leitor de imagem'); return }
          toast('🔎 PDF escaneado — lendo a imagem (pode levar um minutinho)…'); text = await ocrImages(await pdfCanvases(bytes)) } }
      else { toast('🔎 Lendo a foto…'); text = await ocrImages([f]) }
      if (!text) { toast('Não achei texto nesse arquivo'); return }
      const name = f.name.replace(/\.(pdf|png|jpe?g|webp)$/i, '')
      const n = create({ title: name, icon: '📕', folder: 'PDFs', tags: ['pdf'], body: pdfToMd(f.name, text, summarize(text, 3)) })
      const acts = extractActions(data, text)
      if (acts.length) setTimeout(() => setKaiOut({ acts, on: Object.fromEntries(acts.map((_, i) => [i, true])) }), 60)
      toast(`📕 ${pages} ${pages === 1 ? 'página lida' : 'páginas lidas'}${acts.length ? ` · ${acts.length} ${acts.length === 1 ? 'tarefa encontrada' : 'tarefas encontradas'}` : ''}`)
      return n
    } catch (err) { toast('Não consegui ler esse PDF: ' + (err instanceof Error ? err.message : 'erro')) }
  }
  const newDatabase = (parentId?: string, title = 'Banco de dados') => create({ title, icon: '🗂️', parentId, db: newDb() })
  const duplicate = (n: Note) => { const c = upsertNote({ ...n, id: undefined, title: `${n.title} (cópia)`, pinned: false }); open(c.id); toast('Página duplicada') }
  const [outline, setOutline] = useState(false)
  const exportHtml = (n: Note) => { const ed0 = ed.current; const html = ed0?.blocksToFullHTML ? ed0.blocksToFullHTML(ed0.document) : `<pre>${n.body.replace(/</g, '&lt;')}</pre>`
    Promise.resolve(html).then((h: string) => download(new Blob([`<!doctype html><meta charset="utf-8"><title>${n.title.replace(/</g, '')}</title><style>body{font-family:system-ui,sans-serif;max-width:760px;margin:40px auto;padding:0 16px;line-height:1.6}img{max-width:100%}</style><h1>${n.icon ?? ''} ${n.title.replace(/</g, '&lt;')}</h1>${h}`], { type: 'text/html' }), `${n.title || 'pagina'}.html`)) }
  const exportMd = (n: Note) => { download(new Blob([`# ${n.icon ?? ''} ${n.title}\n\n${n.body}`], { type: 'text/markdown' }), `${n.title || 'pagina'}.md`) }
  const descendants = (id: string): string[] => data.notes.filter(n => n.parentId === id).flatMap(n => [n.id, ...descendants(n.id)])
  const save = (p: Partial<Note>) => note && upsertNote({ id: note.id, ...p, ...(p.body !== undefined ? { tags: tagsOf(p.body) } : {}) })
  const link = (title: string) => {
    const ex = data.notes.find(n => n.title.toLowerCase() === title.toLowerCase())
    if (ex) open(ex.id); else { create({ title, parentId: note?.id }); toast('Página criada') }
  }

  // Ferramentas da Kai na página (resumo, tarefas, checklist, tags) — tudo offline
  const kaiTool = (tool: KaiTool) => {
    const e = ed.current; setKaiMenu(false); if (!e || !note) return
    const md = bnToMd(e.document as BnBlock[])
    if (tool === 'resumir') {
      const s = summarize(md)
      if (!s.length) return toast('Escreva um pouco mais para eu resumir ✍️')
      e.insertBlocks([{ type: 'callout', props: { icon: '📝' }, content: mdInline(`**Resumo da Kai:** ${s.join(' ')}`) }], e.document[0], 'before')
      toast('Resumo no topo da página 📝')
    } else if (tool === 'checklist') {
      const sel = e.getSelection()?.blocks ?? [e.getTextCursorPosition().block]
      const items = toChecklist(sel.map((b: BnBlock) => inlineMd(b.content)).join('\n'))
      if (!items.length) return toast('Selecione ou clique num texto para virar checklist')
      e.replaceBlocks(sel, items.map(t => ({ type: 'checkListItem', content: mdInline(t) })))
      toast(`${items.length} ${items.length === 1 ? 'item' : 'itens'} de checklist ☑️`)
    } else if (tool === 'tags') {
      const tags = suggestTags(md, data.notes.filter(n => n.id !== note.id && !n.trashed).map(n => n.body))
      if (!tags.length) return toast('Ainda não achei palavras-chave aqui')
      e.insertBlocks([{ type: 'paragraph', content: mdInline(tags.map(t => '#' + t).join(' ')) }], e.document[e.document.length - 1], 'after')
      toast('Tags sugeridas no fim da página 🏷️')
    } else {
      const acts = extractActions(data, md)
      if (!acts.length) return toast('Não achei tarefas nem compromissos nesta página')
      setKaiOut({ acts, on: Object.fromEntries(acts.map((_, i) => [i, true])) })
    }
    replaceAll({ ...data, settings: { ...data.settings, kaiXp: (data.settings.kaiXp ?? 0) + 1 } })
  }

  // arrastar páginas na lista: segure (toque longo ou clique) e arraste; solte em cima/embaixo de outra página, ou no meio para virar subpágina
  const [drag, setDrag] = useState<{ id: string; over?: string; pos?: 'antes' | 'depois' | 'dentro'; y: number } | null>(null)
  const dragged = useRef(false)
  const pressStart = (e: React.PointerEvent, id: string) => {
    if ((e.target as HTMLElement).closest('button') || e.button > 0) return
    const x0 = e.clientX, y0 = e.clientY, touch = e.pointerType !== 'mouse'
    let on = false, cur: { over?: string; pos?: 'antes' | 'depois' | 'dentro' } = {}
    const timer = touch ? setTimeout(() => { on = true; navigator.vibrate?.(15); setDrag({ id, y: y0 }) }, 380) : undefined
    const move = (ev: PointerEvent) => {
      if (!on) { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8) { if (touch) return stop(); on = true; setDrag({ id, y: ev.clientY }) } else return }
      ev.preventDefault()
      const el = (document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null)?.closest<HTMLElement>('[data-nid]')
      const tid = el?.dataset.nid
      if (!el || !tid || tid === id || descendants(id).includes(tid)) cur = {}
      else { const r = el.getBoundingClientRect(), f = (ev.clientY - r.top) / r.height; const t = data.notes.find(x => x.id === tid); cur = { over: tid, pos: f < .3 ? 'antes' : f > .7 ? 'depois' : t?.db ? 'depois' : 'dentro' } }
      setDrag({ id, y: ev.clientY, ...cur })
    }
    const block = (ev: TouchEvent) => { if (on) ev.preventDefault() }
    const stop = () => { clearTimeout(timer); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cancel); document.removeEventListener('touchmove', block) }
    const cancel = () => { stop(); setDrag(null) }
    const up = () => { stop(); if (!on) return; dragged.current = true; setTimeout(() => { dragged.current = false }, 50); setDrag(null); if (cur.over && cur.pos) movePage(id, cur.over, cur.pos) }
    window.addEventListener('pointermove', move, { passive: false }); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cancel)
    document.addEventListener('touchmove', block, { passive: false })
  }
  const movePage = (id: string, target: string, pos: 'antes' | 'depois' | 'dentro') => {
    const t = data.notes.find(x => x.id === target); if (!t) return
    if (pos === 'dentro') { upsertNote({ id, parentId: t.id, ordem: 1e6 }); upsertNote({ id: t.id, expanded: true }); toast(`Movida para dentro de ${t.title || 'Sem título'}`); return }
    const sibs = kids(t.parentId).filter(x => x.id !== id)
    const i = sibs.findIndex(x => x.id === target) + (pos === 'depois' ? 1 : 0)
    const order = [...sibs.slice(0, i).map(x => x.id), id, ...sibs.slice(i).map(x => x.id)]
    const notes = data.notes.map(n => { const k = order.indexOf(n.id); return k < 0 ? n : { ...n, ordem: k, ...(n.id === id ? { parentId: t.parentId, updatedAt: new Date().toISOString() } : {}) } })
    replaceAll({ ...data, notes })
  }

  const Tree = ({ parent, depth }: { parent?: string; depth: number }) => <>
    {kids(parent).map(n => {
      const ch = n.db ? [] : kids(n.id)
      return <div key={n.id}>
        <div data-nid={n.id} className={`titem ${n.id === sel ? 'on' : ''} ${drag?.id === n.id ? 'dragging' : ''} ${drag?.over === n.id ? 'drop-' + drag.pos : ''}`} style={{ paddingLeft: 6 + depth * 14 }}
          onClick={() => { if (dragged.current) { dragged.current = false; return } open(n.id) }} onPointerDown={e => pressStart(e, n.id)}>
          <button className="tcaret" style={{ visibility: ch.length ? 'visible' : 'hidden' }} onClick={e => { e.stopPropagation(); upsertNote({ id: n.id, expanded: !n.expanded }) }}>
            <motion.span animate={{ rotate: n.expanded ? 90 : 0 }} style={{ display: 'inline-block' }}>▸</motion.span></button>
          <span className="ticon">{n.icon ?? (n.db ? '🗂️' : '📄')}</span><span className="tt">{n.title || 'Sem título'}</span>
          {!n.db && <button className="tadd" title="Nova subpágina" onClick={e => { e.stopPropagation(); create({ parentId: n.id }) }}>+</button>}
        </div>
        <AnimatePresence initial={false}>{n.expanded && ch.length > 0 && <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ overflow: 'hidden' }}>
          <Tree parent={n.id} depth={depth + 1} /></motion.div>}</AnimatePresence>
      </div>
    })}
  </>

  const favs = data.notes.filter(n => n.pinned && !n.trashed)
  const recent = [...data.notes].filter(n => !n.trashed && !n.pinned).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 3)
  const ago = (t: string) => { const m = Math.round((Date.now() - new Date(t).getTime()) / 60000); return m < 1 ? 'agora' : m < 60 ? `${m}min` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d` }

  const mapModal = <Modal open={mapa} onClose={() => setMapa(false)} title="🕸 Mapa das páginas"><PageMap notes={data.notes} current={sel} open={id => { setMapa(false); open(id) }} />
    <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>Linha cheia = link [[ ]] · tracejada = subpágina · bolinha maior = mais ligações</div></Modal>
  return <motion.div className={`notes ${listOpen ? 'show-list' : ''}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
    {mapModal}
    <aside className="nlist">
      <div className="row" style={{ marginBottom: 12 }}>
        <input className="input" placeholder="Buscar em tudo…" value={q} onChange={e => setQ(e.target.value)} />
        <Btn variant="icon ghost" onClick={() => setMapa(true)} aria-label="Mapa das páginas" title="🕸 Mapa de como as páginas se ligam">🕸</Btn>
        <Btn variant="icon ghost" onClick={() => pdfIn.current?.click()} aria-label="Ler PDF" title="📄 Ler PDF ou foto com a Kai">📄</Btn>
        <Btn variant="icon primary desk-only" onClick={() => create()} aria-label="Nova página"><Icon n="plus" /></Btn>
        <input ref={pdfIn} type="file" accept="application/pdf,.pdf,image/*" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) readPdf(f) }} />
      </div>
      {q ? <div>{hits.length ? hits.map(n => <div key={n.id} className="titem" onClick={() => { open(n.id); setQ('') }}><span className="ticon">{n.icon ?? '📄'}</span><span className="tt">{n.title}</span></div>) : <div className="muted" style={{ padding: 10 }}>Nada encontrado</div>}</div> : <>
        {favs.length > 0 && <><div className="side-sec">Favoritos</div>{favs.map(n => <div key={n.id} className={`titem ${n.id === sel ? 'on' : ''}`} onClick={() => open(n.id)}><span className="tcaret" /><span className="ticon">{n.icon ?? '📄'}</span><span className="tt">{n.title}</span></div>)}</>}
        {recent.length > 0 && <><div className="side-sec">Recentes</div>{recent.map(n => <div key={n.id} className={`titem ${n.id === sel ? 'on' : ''}`} onClick={() => open(n.id)}><span className="tcaret" /><span className="ticon">{n.icon ?? (n.db ? '🗂️' : '📄')}</span><span className="tt">{n.title || 'Sem título'}</span><small className="muted" style={{ marginLeft: 'auto', fontSize: 11 }}>{ago(n.updatedAt)}</small></div>)}</>}
        <div className="side-sec">Páginas</div>
        <Tree depth={0} />
        <button className="titem ghost" onClick={() => { setPicker('tpl'); setListOpen(false) }}><span className="tcaret" /><span className="ticon">✨</span><span className="tt">Começar de um modelo</span></button>
        <button className="titem ghost" onClick={() => newDatabase()}><span className="tcaret" /><span className="ticon">▦</span><span className="tt">Novo banco de dados</span></button>
        <button className="titem ghost" onClick={() => setTrashOpen(o => !o)}><span className="tcaret" /><span className="ticon">🗑</span><span className="tt">Lixeira {trash.length ? `(${trash.length})` : ''}</span></button>
        <AnimatePresence>{trashOpen && <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ overflow: 'hidden' }}>
          {!trash.length && <div className="muted" style={{ padding: '4px 34px', fontSize: 13 }}>Vazia</div>}
          {trash.map(n => <div key={n.id} className="titem" style={{ paddingLeft: 30 }}><span className="ticon">{n.icon ?? '📄'}</span><span className="tt muted">{n.title || 'Sem título'}</span>
            <button className="tadd" style={{ opacity: 1 }} title="Restaurar" onClick={() => { restoreNote(n.id); toast('Restaurada') }}>↺</button>
            <button className="tadd" style={{ opacity: 1 }} title="Excluir para sempre" onClick={() => purgeNote(n.id)}>✕</button></div>)}
        </motion.div>}</AnimatePresence>
      </>}
    </aside>

    <div className="neditor">
      <AnimatePresence>{picker === 'tpl' && <motion.div className="tpl-grid" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}><h2 style={{ margin: 0 }}>Modelos</h2><Btn variant="ghost icon" onClick={() => { setPicker(null); if (!note) setListOpen(true) }} aria-label="Fechar"><Icon n="x" /></Btn></div>
        <div className="tpls">{TEMPLATES.map((t, i) => <motion.button key={t.id} className="tpl" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * .04 }} whileHover={{ y: -3 }}
          onClick={() => { create({ title: t.name, icon: t.icon, cover: t.cover, body: t.body }); toast('Página criada a partir do modelo') }}>
          <span className="tpl-c" style={{ background: coverBg(t.cover) }} /><span className="tpl-n">{t.icon} {t.name}</span></motion.button>)}</div>
      </motion.div>}</AnimatePresence>

      {!note && picker !== 'tpl' && <Empty icon="note" text="Nenhuma página aberta" action="Nova página" onAction={() => create()} />}
      <AnimatePresence mode="wait">{note && !note.trashed && picker !== 'tpl' && <motion.div key={note.id} className={note.wide || note.db ? 'wide' : ''} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: .2 }}>
        <div className="crumbs">
            <Btn variant="icon mob-only" onClick={() => setListOpen(true)} aria-label="Voltar para a lista"><Icon n="left" /></Btn>
            {crumbs.map(c => <span key={c.id}><button onClick={() => open(c.id)}>{c.icon} {c.title}</button> / </span>)}
            <span className="muted">{note.icon} {note.title}</span>
            <span style={{ flex: 1 }} />
            <Btn variant="ghost icon" title={note.pinned ? 'Remover dos favoritos' : 'Favoritar'} onClick={() => save({ pinned: !note.pinned })} style={{ color: note.pinned ? 'var(--accent)' : undefined }}>{note.pinned ? '★' : '☆'}</Btn>
            <span className="muted mono desk-only" style={{ fontSize: 11 }}>{note.body.split(/\s+/).filter(Boolean).length} palavras · editada {new Date(note.updatedAt).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
            {!note.db && <div style={{ position: 'relative' }}><motion.button className="kai-pg-btn" whileTap={{ scale: .92 }} onClick={() => setKaiMenu(m => !m)} title="Ferramentas da Kai"><KaiFace size={22} mood="happy" level={data.settings.kaiXp ?? 0} /> Kai</motion.button>
              <AnimatePresence>{kaiMenu && <motion.div className="pmenu kai-pmenu" initial={{ opacity: 0, y: -6, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }} transition={spring}>
                <div className="slash-t">Kai nesta página</div>
                <button onClick={() => kaiTool('resumir')}>📝 Resumir a página</button>
                <button onClick={() => kaiTool('extrair')}>✅ Extrair tarefas e compromissos</button>
                <button onClick={() => kaiTool('checklist')}>☑️ Virar checklist (seleção)</button>
                <button onClick={() => kaiTool('tags')}>🏷️ Sugerir tags</button>
              </motion.div>}</AnimatePresence></div>}
            <div style={{ position: 'relative' }}><Btn variant="ghost icon" title="Mais" onClick={() => setPicker(picker === 'menu' ? null : 'menu')}>⋯</Btn>
              <AnimatePresence>{(picker === 'menu' || picker === 'move' || picker === 'hist') && <motion.div className="pmenu" initial={{ opacity: 0, y: -6, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }} transition={spring}>
                {picker === 'hist' ? <>
                  <div className="slash-t">Histórico de versões</div>
                  {!note.versions?.length && <div className="muted" style={{ padding: '6px 10px', fontSize: 13 }}>Ainda não há versões antigas. Elas são guardadas a cada 10 min de edição.</div>}
                  {note.versions?.map((v, i) => <button key={i} title={v.body.slice(0, 200)} onClick={() => { if (!confirm(`Voltar para a versão de ${new Date(v.at).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}? (a atual vira uma versão no histórico)`)) return; upsertNote({ id: note.id, versions: [{ at: note.updatedAt, title: note.title, body: note.body }, ...(note.versions ?? [])].slice(0, 30) }); save({ title: v.title, body: v.body, doc: undefined }); setRev(r => r + 1); setPicker(null); toast('Versão restaurada · Ctrl+Z desfaz') }}>
                    🕘 {new Date(v.at).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })} <span className="muted" style={{ fontSize: 12 }}>· {v.body.split(/\s+/).filter(Boolean).length} palavras</span></button>)}
                </> : picker === 'menu' ? <>
                  <button onClick={() => { duplicate(note); setPicker(null) }}>⧉ Duplicar</button>
                  <button onClick={() => setPicker('move')}>↪ Mover para…</button>
                  <button onClick={() => { save({ wide: !note.wide }); setPicker(null) }}>↔ {note.wide ? 'Largura normal' : 'Largura total'}</button>
                  <button onClick={() => setPicker('hist')}>🕘 Histórico de versões {note.versions?.length ? `(${note.versions.length})` : ''}</button>
                  <button onClick={() => { save({ locked: !note.locked }); setPicker(null); toast(note.locked ? 'Página destravada' : 'Página travada 🔒 — só leitura') }}>{note.locked ? '🔓 Destravar página' : '🔒 Travar página'}</button>
                  <button onClick={() => { setOutline(o => !o); setPicker(null) }}>☰ {outline ? 'Esconder sumário' : 'Mostrar sumário'}</button>
                  <button onClick={() => { exportMd(note); setPicker(null) }}>⬇ Exportar .md</button>
                  <button onClick={() => { exportHtml(note); setPicker(null) }}>⬇ Exportar .html</button>
                  <button onClick={() => { setPicker(null); document.documentElement.classList.add('print-note'); setTimeout(() => { window.print(); document.documentElement.classList.remove('print-note') }, 80) }}>🖨 Exportar PDF / imprimir</button>
                  {!note.cover && <button onClick={() => setPicker('cover')}>🖼 Adicionar capa</button>}
                  <button className="danger" onClick={() => { const parent = note.parentId; removeNote(note.id); setPicker(null); setSel(parent ?? data.notes.find(n => n.id !== note.id && !n.parentId && !n.trashed)?.id) }}>🗑 Mover para a lixeira</button>
                </> : <>
                  <div className="slash-t">Mover para</div>
                  <button onClick={() => { save({ parentId: undefined }); setPicker(null); toast('Movida para a raiz') }}>⌂ Raiz do caderno</button>
                  {data.notes.filter(n => !n.trashed && !n.db && n.id !== note.id && n.id !== note.parentId && !descendants(note.id).includes(n.id) && !isDb(n.parentId)).map(n => <button key={n.id} onClick={() => { save({ parentId: n.id }); upsertNote({ id: n.id, expanded: true }); setPicker(null); toast(`Movida para ${n.title}`) }}>{n.icon ?? '📄'} {n.title || 'Sem título'}</button>)}
                </>}
              </motion.div>}</AnimatePresence></div>
          </div>
        {note.cover && <div className="cover" style={{ background: coverBg(note.cover) }}>
          <div className="cover-act"><button onClick={() => setPicker(picker === 'cover' ? null : 'cover')}>Trocar capa</button><button onClick={() => save({ cover: undefined })}>Remover</button></div></div>}
        <div className={`nhead ${note.cover ? 'has-cover' : ''}`}>
          <motion.button className="nicon" whileHover={{ scale: 1.06, rotate: -4 }} whileTap={{ scale: .9 }} onClick={() => setPicker(picker === 'icon' ? null : 'icon')}>{note.icon ?? '📄'}</motion.button>
          <AnimatePresence>{picker === 'icon' && <motion.div className="pick icons" initial={{ opacity: 0, y: -6, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }} transition={spring}>
            {ICONS.map(ic => <button key={ic} onClick={() => { save({ icon: ic }); setPicker(null) }}>{ic}</button>)}</motion.div>}</AnimatePresence>
          {!note.cover && <div className="nhover"><button onClick={() => setPicker('cover')}>🖼 Adicionar capa</button></div>}
          <AnimatePresence>{picker === 'cover' && <motion.div className="pick covers" initial={{ opacity: 0, y: -6, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }} transition={spring}>
            {COVERS.map(c => <button key={c.id} title={c.name} onClick={() => { save({ cover: c.id }); setPicker(null) }}><span style={{ background: c.bg }} /><small>{c.name}</small></button>)}</motion.div>}</AnimatePresence>
          <input className="ntitle" value={note.title} placeholder="Sem título" onChange={e => save({ title: e.target.value })}
            onKeyDown={e => { if ((e.key === 'Enter' || e.key === 'ArrowDown') && ed.current) { e.preventDefault(); try { ed.current.setTextCursorPosition(ed.current.document[0], 'start') } catch { /* vazio */ } ed.current.focus() } }} />
          {note.tags.length > 0 && <div className="row wrap" style={{ gap: 6, margin: '4px 0 6px' }}>{note.tags.map(t => <span key={t} className="chip">#{t}</span>)}</div>}
        </div>
        <AnimatePresence>{kaiOut && <motion.div className="kai-out" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }}>
          <div className="row" style={{ gap: 8, marginBottom: 8 }}><KaiFace size={28} mood="happy" /><b style={{ flex: 1 }}>Achei isto na página</b><button className="btn ghost icon sm" onClick={() => setKaiOut(null)} aria-label="Fechar"><Icon n="x" s={14} /></button></div>
          {kaiOut.acts.map((a, i) => <label key={i} className="ai-act"><input type="checkbox" checked={!!kaiOut.on[i]} onChange={e => setKaiOut(o => o && ({ ...o, on: { ...o.on, [i]: e.target.checked } }))} /><span>{describe(data, a)}</span></label>)}
          <div className="row" style={{ justifyContent: 'flex-end', marginTop: 8 }}><Btn variant="sm primary" onClick={() => { const ch = kaiOut.acts.filter((_, i) => kaiOut.on[i]); replaceAll(applyActions(data, ch)); toast(`${ch.length} ${ch.length === 1 ? 'item criado' : 'itens criados'} ✨ · Ctrl+Z desfaz`); setKaiOut(null) }}><Icon n="check" s={14} /> Criar selecionados</Btn></div>
        </motion.div>}</AnimatePresence>
        {parentDb && <div className="props">{parentDb.db!.props.map(p => <div key={p.id} className="prop-r"><span className="prop-n">{p.name}</span>
          <PropValue prop={p} value={cellValue(note, p)} onChange={v => save({ props: { ...note.props, [p.id]: v } })} onAddOption={name => upsertNote({ id: parentDb.id, db: { ...parentDb.db!, props: parentDb.db!.props.map(x => x.id === p.id ? { ...x, options: [...(x.options ?? []), { name, color: '#c9a7ff' }] } : x) } })} /></div>)}</div>}
        {note.locked && <div className="lock-bar">🔒 Página travada — só leitura <button onClick={() => save({ locked: false })}>Destravar</button></div>}
        {outline && !note.db && (() => { const hs = note.body.split('\n').map(l => /^(#{1,3})\s+(.+)/.exec(l)).filter(Boolean) as RegExpExecArray[]
          return <nav className="outline"><div className="side-sec" style={{ padding: '0 0 6px' }}>Sumário</div>
            {hs.length ? hs.map((h, i) => <button key={i} style={{ paddingLeft: (h[1].length - 1) * 14 + 8 }} onClick={() => { const t = h[2].replace(/[*_`]/g, '').trim(); const el = [...document.querySelectorAll('.bn-editor [data-content-type="heading"]')].find(x => x.textContent?.trim() === t); el?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }}>{h[2].replace(/[*_`]/g, '')}</button>)
              : <span className="muted" style={{ fontSize: 13 }}>Sem títulos ainda — use / Título.</span>}</nav> })()}
        {note.db ? <Database db={note} open={open} /> :
          <Suspense fallback={<div className="skel">{[90, 70, 82, 55, 76].map((w, i) => <i key={i} style={{ width: `${w}%` }} />)}</div>}><NotionEditor key={note.id + ':' + rev + (note.locked ? ':l' : '')} readOnly={note.locked} pageList={() => data.notes.filter(n => !n.trashed && n.id !== note.id && !isDb(n.parentId)).map(n => ({ id: n.id, title: n.title, icon: n.icon }))} onReady={e => { ed.current = e }} onKai={kaiTool} doc={note.doc} body={note.body} onChange={(doc, body) => save({ doc, body })} onLink={link}
            page={id => { const p = data.notes.find(n => n.id === id && !n.trashed); return p && { title: p.title, icon: p.icon, open: () => open(p.id) } }}
            renderDb={id => { const db = data.notes.find(n => n.id === id && n.db && !n.trashed); return db ? <div>
              <button className="bdb-t" onClick={() => open(db.id)}>{db.icon} {db.title || 'Banco de dados'} <span className="muted">↗</span></button><Database db={db} open={open} /></div> : null }}
            onCreate={kind => {
            if (kind === 'dbview') { const n = upsertNote({ title: 'Banco de dados', icon: '🗂️', parentId: note.id, folder: 'Geral', body: '', db: newDb() }); return n.id }
            const n = upsertNote({ title: 'Nova página', icon: '📄', parentId: note.id, folder: 'Geral', body: '' })
            upsertNote({ id: note.id, expanded: true }); return n.id
          }} /></Suspense>}

        {!note.db && <div className="subpages">
          {kids(note.id).map(k => <motion.button key={k.id} className="subpage" whileHover={{ x: 3 }} onClick={() => open(k.id)}><span>{k.icon ?? '📄'}</span>{k.title}</motion.button>)}
          <button className="subpage ghost" onClick={() => create({ parentId: note.id })}><span>＋</span>Subpágina</button>
        </div>}
        <Comments note={note} save={save} />
        {backlinks.length > 0 && <div className="backlinks"><div className="side-sec" style={{ padding: '0 0 8px' }}>Mencionada em</div>
          {backlinks.map(b => <button key={b.id} className="subpage" onClick={() => open(b.id)}><span>{b.icon ?? '📄'}</span>{b.title}</button>)}</div>}
      </motion.div>}</AnimatePresence>
    </div>
  </motion.div>
}
