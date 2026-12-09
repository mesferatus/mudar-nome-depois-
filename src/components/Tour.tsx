import { useEffect, useLayoutEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { createPortal } from 'react-dom'
import { KaiFace } from './Kai'
import { play } from '../lib/sound'

/** Tour guiado pela Kai: ela aponta cada parte do app com um balãozinho. Ligue de novo em Ajustes. */
const STEPS: { sel: string; mob?: string; title: string; text: string }[] = [
  { sel: '', title: 'Oi! Eu sou a Kai 🌙', text: 'Vou te mostrar o app em 30 segundos. Pode pular quando quiser.' },
  { sel: '.side-top .search', mob: '.nav-plus', title: 'Buscar tudo', text: 'Ctrl K (ou aqui) acha tarefas, notas, eventos e até ações como “trocar tema”.' },
  { sel: '.side-top .brand-new', mob: '.nav-plus', title: 'Criar', text: 'Escreva do seu jeito: “reunião amanhã 14h #bi” ou “entregar painel sexta !alta”. Eu entendo.' },
  { sel: '.nav[aria-label="Entregas"]', title: 'Entregas', text: 'Seu quadro de tarefas. No celular, deslize o cartão → para concluir e ← para adiar.' },
  { sel: '.nav[aria-label="Notas"]', title: 'Notas', text: 'Páginas como no Notion, com / para inserir blocos, bancos de dados e modelos prontos.' },
  { sel: '.kai-float .kai-buddy, .side .kai-buddy', mob: '.nav[aria-label="Início"]', title: 'Eu!', text: 'Toque em mim para conversar. Me arraste e solte para eu voar de foguete 🚀. Eu aprendo com cada 👍.' },
  { sel: '.nav[aria-label="Ajustes"]', mob: '.nav[aria-label="Início"]', title: 'Ajustes', text: 'Temas, sincronização com o celular (QR), Outlook, backup e a minha voz. Aperte ? para ver os atalhos.' },
]

export function Tour({ open, onDone }: { open: boolean; onDone: () => void }) {
  const [i, setI] = useState(0)
  const [r, setR] = useState<DOMRect | null>(null)
  const mob = typeof window !== 'undefined' && window.innerWidth < 900
  const st = STEPS[i]
  useLayoutEffect(() => {
    if (!open) return
    const find = () => { const sel = (mob && st.mob) || st.sel; const el = sel ? [...document.querySelectorAll<HTMLElement>(sel)].find(e => e.offsetParent) : null; setR(el ? el.getBoundingClientRect() : null) }
    find(); window.addEventListener('resize', find); return () => window.removeEventListener('resize', find)
  }, [open, i, st, mob])
  useEffect(() => { if (open) setI(0) }, [open])
  useEffect(() => {
    if (!open) return
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onDone(); if (e.key === 'ArrowRight' || e.key === 'Enter') next(); if (e.key === 'ArrowLeft') setI(x => Math.max(0, x - 1)) }
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h)
  }) // eslint-disable-line react-hooks/exhaustive-deps
  const next = () => { play('tap'); if (i + 1 >= STEPS.length) { play('chime'); onDone() } else setI(i + 1) }
  if (!open) return null
  const pad = 8, W = Math.min(320, window.innerWidth - 32)
  const box = r ? { left: r.left - pad, top: r.top - pad, width: r.width + pad * 2, height: r.height + pad * 2 } : null
  const below = r ? r.top < window.innerHeight / 2 : true
  const bx = r ? Math.min(window.innerWidth - W - 16, Math.max(16, r.left + r.width / 2 - W / 2)) : (window.innerWidth - W) / 2
  const by = r ? (below ? r.bottom + 16 : undefined) : window.innerHeight / 2 - 90
  return createPortal(<div className="tour" role="dialog" aria-label="Tour do Kairotec">
    <motion.div className="tour-hole" animate={box ?? { left: window.innerWidth / 2, top: window.innerHeight / 2, width: 0, height: 0 }} transition={{ type: 'spring', stiffness: 220, damping: 26 }} />
    <AnimatePresence mode="wait"><motion.div key={i} className="tour-tip" style={{ left: bx, width: W, ...(by !== undefined ? { top: by } : { bottom: window.innerHeight - r!.top + 16 }) }}
      initial={{ opacity: 0, y: 8, scale: .96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }}>
      <div className="row" style={{ gap: 10, alignItems: 'flex-start' }}><KaiFace size={42} mood={i === 0 ? 'wow' : 'happy'} /><div><b>{st.title}</b><p>{st.text}</p></div></div>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="tour-dots">{STEPS.map((_, k) => <i key={k} className={k === i ? 'on' : ''} />)}</span>
        <span className="row" style={{ gap: 6 }}><button className="btn sm ghost" onClick={onDone}>Pular</button><button className="btn sm primary" autoFocus onClick={next}>{i + 1 >= STEPS.length ? 'Bora! 🎉' : 'Próximo'}</button></span>
      </div>
    </motion.div></AnimatePresence>
  </div>, document.body)
}
