import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import '@blocknote/mantine/style.css'
import { BlockNoteSchema, combineByGroup, filterSuggestionItems } from '@blocknote/core'
import * as locales from '@blocknote/core/locales'
import { createReactBlockSpec, getDefaultReactSlashMenuItems, SuggestionMenuController, useCreateBlockNote } from '@blocknote/react'
import { BlockNoteView } from '@blocknote/mantine'
import { getMultiColumnSlashMenuItems, locales as colLocales, multiColumnDropCursor, withMultiColumn } from '@blocknote/xl-multi-column'
import { KaiFace } from './Kai'
import { bnToMd, mdToBn, PAGE_HREF, type BnBlock } from '../lib/bn'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Hooks = { onLink: (title: string) => void; renderDb: (id: string) => ReactNode; page: (id: string) => { title: string; icon?: string; open: () => void } | undefined }
// os blocos personalizados são renderizados fora da árvore normal; pegam as funções por aqui
const hooks: { current: Hooks } = { current: { onLink: () => {}, renderDb: () => null, page: () => undefined } }

const ICONS = ['💡', '📌', '⚠️', '✅', '🔥', '🌙', '🍓', '☕', '📎', '✨']
const Callout = createReactBlockSpec(
  { type: 'callout', propSchema: { icon: { default: '💡' } }, content: 'inline' },
  { render: ({ block, editor, contentRef }) => <div className="bn-callout">
    <button contentEditable={false} className="bn-callout-i" title="Trocar ícone"
      onClick={() => editor.updateBlock(block, { props: { icon: ICONS[(ICONS.indexOf(block.props.icon) + 1) % ICONS.length] } } as any)}>{block.props.icon}</button>
    <div className="bn-callout-c" ref={contentRef} />
  </div> },
)
const PageLink = createReactBlockSpec(
  { type: 'pageLink', propSchema: { title: { default: '' }, pageId: { default: '' } }, content: 'none' },
  { render: ({ block }) => { const p = block.props.pageId ? hooks.current.page(block.props.pageId) : undefined
    return <button contentEditable={false} className="bn-page" onClick={() => p ? p.open() : hooks.current.onLink(block.props.title)}>{p?.icon ?? '📄'} <u>{p?.title || block.props.title || 'Página'}</u> <span className="muted">↗</span></button> } },
)
const DatabaseBlock = createReactBlockSpec(
  { type: 'database', propSchema: { dbId: { default: '' } }, content: 'none' },
  { render: ({ block }) => <div className="bn-db" contentEditable={false}>{hooks.current.renderDb(block.props.dbId) ?? <span className="muted">Banco de dados removido</span>}</div> },
)

const base = BlockNoteSchema.create()
// Adesivos fofos (como num caderno de papel) — clique para trocar, arraste pela alça como qualquer bloco
const STICKERS = ['kai', '🌸', '⭐', '💖', '🍓', '☕', '🎀', '🌙', '✨', '🐱', '🍀', '🔥', '✅', '📌', '🧠', '🎉']
const Sticker = createReactBlockSpec(
  { type: 'sticker', propSchema: { s: { default: 'kai' }, tilt: { default: -6 } }, content: 'none' },
  { render: ({ block, editor }) => <div className="bn-sticker" contentEditable={false}>
    <button style={{ transform: `rotate(${block.props.tilt}deg)` }} title="Clique para trocar o adesivo"
      onClick={() => editor.updateBlock(block, { props: { s: STICKERS[(STICKERS.indexOf(block.props.s) + 1) % STICKERS.length], tilt: Math.round(Math.random() * 16 - 8) } } as any)}>
      {block.props.s === 'kai' ? <KaiFace size={72} mood="happy" /> : <span>{block.props.s}</span>}</button>
  </div> },
)

// Desenho à mão livre (mouse, dedo ou caneta). Guarda como imagem leve (PNG) no próprio bloco.
function DrawPad({ src, save }: { src: string; save: (url: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null), drawing = useRef(false), last = useRef<[number, number] | null>(null)
  const [cor, setCor] = useState('#e0566f'), [esp, setEsp] = useState(3)
  useEffect(() => { const c = ref.current; if (!c || !src) return; const img = new Image(); img.onload = () => c.getContext('2d')!.drawImage(img, 0, 0); img.src = src }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const pos = (e: React.PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return [(e.clientX - r.left) * (ref.current!.width / r.width), (e.clientY - r.top) * (ref.current!.height / r.height)] as [number, number] }
  const line = (a: [number, number], b: [number, number], pr: number) => { const x = ref.current!.getContext('2d')!; x.strokeStyle = cor; x.lineWidth = esp * (cor === 'apagar' ? 4 : 0.6 + pr); x.lineCap = 'round'; x.globalCompositeOperation = cor === 'apagar' ? 'destination-out' : 'source-over'; x.beginPath(); x.moveTo(...a); x.lineTo(...b); x.stroke() }
  return <div className="bn-draw" contentEditable={false}>
    <canvas ref={ref} width={900} height={420}
      onPointerDown={e => { e.preventDefault(); (e.target as HTMLElement).setPointerCapture(e.pointerId); drawing.current = true; last.current = pos(e) }}
      onPointerMove={e => { if (!drawing.current) return; const p = pos(e); line(last.current!, p, e.pressure || .5); last.current = p }}
      onPointerUp={() => { if (!drawing.current) return; drawing.current = false; save(ref.current!.toDataURL('image/png')) }} />
    <div className="bn-draw-t">{['#e0566f', '#2b2b2b', '#3b82f6', '#22a06b', '#f5a524'].map(c => <button key={c} className={cor === c ? 'on' : ''} style={{ background: c }} onClick={() => setCor(c)} aria-label={'Cor ' + c} />)}
      <button className={cor === 'apagar' ? 'on er' : 'er'} onClick={() => setCor('apagar')} title="Borracha">⌫</button>
      <input type="range" min={1} max={10} value={esp} onChange={e => setEsp(Number(e.target.value))} aria-label="Espessura" />
      <button className="er" title="Limpar tudo" onClick={() => { ref.current!.getContext('2d')!.clearRect(0, 0, 900, 420); save('') }}>🗑</button></div>
  </div>
}
const Drawing = createReactBlockSpec(
  { type: 'drawing', propSchema: { src: { default: '' } }, content: 'none' },
  { render: ({ block, editor }) => editor.isEditable ? <DrawPad src={block.props.src} save={src => editor.updateBlock(block, { props: { src } } as any)} />
    : block.props.src ? <img className="bn-draw-img" src={block.props.src} alt="Desenho" /> : <span className="muted">Desenho vazio</span> },
)

const schema = withMultiColumn(BlockNoteSchema.create({ blockSpecs: { ...base.blockSpecs, callout: Callout(), pageLink: PageLink(), database: DatabaseBlock(), sticker: Sticker(), drawing: Drawing() } }))

const dark = () => getComputedStyle(document.documentElement).colorScheme.includes('dark')
const readFile = (f: File) => new Promise<string>((ok, bad) => {
  if (f.size > 2.5e6) return bad(new Error('Imagem grande demais (máx. 2,5 MB)'))
  const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => bad(r.error); r.readAsDataURL(f)
})

/** Editor de página estilo Notion (BlockNote): arrastar blocos, /comandos, colunas, tabelas, toggles e mais. */
export type KaiTool = 'resumir' | 'checklist' | 'extrair' | 'tags'

export function NotionEditor({ doc, body, onChange, onLink, renderDb, onCreate, page, onReady, onKai, readOnly }: {
  readOnly?: boolean
  doc?: unknown[]; body: string
  onChange: (doc: unknown[], md: string) => void
  onLink: (title: string) => void
  renderDb: (id: string) => ReactNode
  page: Hooks['page']
  onCreate: (kind: 'page' | 'database' | 'dbview') => string
  onReady?: (editor: any) => void
  onKai?: (tool: KaiTool) => void
}) {
  hooks.current = { onLink, renderDb, page }
  const initial = useMemo(() => (doc?.length ? doc : mdToBn(body)) as any[], []) // eslint-disable-line react-hooks/exhaustive-deps
  const editor = useCreateBlockNote({
    schema, initialContent: initial, dropCursor: multiColumnDropCursor as any, uploadFile: readFile,
    dictionary: { ...locales.pt, multi_column: colLocales.pt } as any,
  })
  useEffect(() => { onReady?.(editor) }, [editor]) // eslint-disable-line react-hooks/exhaustive-deps
  const [isDark, setDark] = useState(dark)
  useEffect(() => { const o = new MutationObserver(() => setDark(dark())); o.observe(document.documentElement, { attributes: true }); return () => o.disconnect() }, [])
  const wrap = useRef<HTMLDivElement>(null)

  const custom = (ed: typeof editor) => {
    const insert = (b: BnBlock) => { const cur = ed.getTextCursorPosition().block; ed.insertBlocks([b as any], cur, 'after'); if (!(cur.content as any[])?.length && cur.type === 'paragraph') ed.removeBlocks([cur]) }
    return [
      { title: 'Página', subtext: 'Subpágina dentro desta', aliases: ['pagina', 'subpagina', 'page'], group: 'Kairotec', icon: <span>📄</span>,
        onItemClick: () => { const id = onCreate('page'); insert({ type: 'pageLink', props: { pageId: id, title: page(id)?.title ?? 'Nova página' } }) } },
      { title: 'Banco de dados', subtext: 'Tabela, quadro e galeria aqui na página', aliases: ['banco', 'database', 'tabela', 'db'], group: 'Kairotec', icon: <span>🗂️</span>,
        onItemClick: () => insert({ type: 'database', props: { dbId: onCreate('dbview') } }) },
      { title: 'Adesivo', subtext: 'Adesivo fofo (clique para trocar)', aliases: ['adesivo', 'sticker', 'emoji', 'kai'], group: 'Kairotec', icon: <span>🎀</span>,
        onItemClick: () => insert({ type: 'sticker', props: { s: 'kai', tilt: -6 } }) },
      { title: 'Desenho', subtext: 'Desenhe à mão livre (dedo ou caneta)', aliases: ['desenho', 'desenhar', 'draw', 'rabisco', 'quadro'], group: 'Kairotec', icon: <span>✏️</span>,
        onItemClick: () => insert({ type: 'drawing', props: { src: '' } }) },
      { title: 'Destaque', subtext: 'Caixa com ícone (callout)', aliases: ['callout', 'destaque', 'aviso'], group: 'Kairotec', icon: <span>💡</span>,
        onItemClick: () => insert({ type: 'callout', props: { icon: '💡' }, content: [] as any }) },
      ...([['resumir', 'Kai: resumir a página', 'Resumo com as frases principais', '📝', ['resumo', 'resumir', 'kai']], ['extrair', 'Kai: extrair tarefas', 'Acha tarefas e compromissos no texto', '✅', ['tarefas', 'extrair', 'kai']],
        ['checklist', 'Kai: virar checklist', 'Transforma o bloco em itens', '☑️', ['checklist', 'lista', 'kai']], ['tags', 'Kai: sugerir tags', 'Palavras-chave da página', '🏷️', ['tags', 'etiquetas', 'kai']]] as const)
        .map(([k, title, subtext, ic, aliases]) => ({ title, subtext, aliases: [...aliases], group: 'Kai 🌙', icon: <span>{ic}</span>, onItemClick: () => onKai?.(k) })),
    ]
  }

  return <div ref={wrap} className="bn-wrap" onClick={e => {
    const a = (e.target as HTMLElement).closest('a') as HTMLAnchorElement | null
    const href = a?.getAttribute('href') ?? ''
    if (href.startsWith(PAGE_HREF)) { e.preventDefault(); onLink(decodeURIComponent(href.slice(PAGE_HREF.length))) }
  }}>
    <BlockNoteView editor={editor} editable={!readOnly} theme={isDark ? 'dark' : 'light'} slashMenu={false}
      onChange={() => { const d = editor.document as unknown as BnBlock[]; onChange(d, bnToMd(d)) }}>
      <SuggestionMenuController triggerCharacter="/" getItems={async q => filterSuggestionItems(
        combineByGroup(getDefaultReactSlashMenuItems(editor), getMultiColumnSlashMenuItems(editor), custom(editor) as any), q)} />
    </BlockNoteView>
  </div>
}
