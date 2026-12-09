import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { createPortal } from 'react-dom'
import { KaiFace } from './Kai'
import { play } from '../lib/sound'

/** Tour guiado pela Kai: ela aponta cada parte do app com um balãozinho. Ligue de novo em Ajustes. */
const STEPS: { e: string; title: string; text: string }[] = [
  { e: '👋', title: 'Oi! Eu sou a Kai', text: 'Bem rapidinho, 4 dicas.' },
  { e: '＋', title: 'Criar é só escrever', text: '“reunião amanhã 14h” — eu entendo.' },
  { e: '🧾', title: 'Recibo do dia', text: 'A impressorinha no Início imprime seu dia.' },
  { e: '🚀', title: 'Me arraste!', text: 'Solte e eu voo de foguete. Toque para conversar.' },
]
export function Tour({ open, onDone }: { open: boolean; onDone: () => void }) {
  const [i, setI] = useState(0)
  const st = STEPS[i]
  useEffect(() => { if (open) setI(0) }, [open])
  useEffect(() => {
    if (!open) return
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onDone(); if (e.key === 'ArrowRight' || e.key === 'Enter') next(); if (e.key === 'ArrowLeft') setI(x => Math.max(0, x - 1)) }
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h)
  }) // eslint-disable-line react-hooks/exhaustive-deps
  const next = () => { play('tap'); if (i + 1 >= STEPS.length) { play('chime'); onDone() } else setI(i + 1) }
  if (!open) return null
  return createPortal(<motion.div className="tour2" role="dialog" aria-label="Dicas da Kai" initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={onDone}>
    <motion.div className="tour2-card" onClick={e => e.stopPropagation()} initial={{ y: 40, scale: .9 }} animate={{ y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 24 }}>
      <AnimatePresence mode="wait"><motion.div key={i} className="tour2-body" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: .2 }}>
        <div className="tour2-art"><KaiFace size={64} mood={i === 0 ? 'wow' : 'happy'} /><motion.span className="tour2-e" initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ delay: .15, type: 'spring' }}>{st.e}</motion.span></div>
        <b>{st.title}</b><p>{st.text}</p>
      </motion.div></AnimatePresence>
      <span className="tour-dots">{STEPS.map((_, k) => <i key={k} className={k === i ? 'on' : ''} />)}</span>
      <div className="row" style={{ gap: 8, width: '100%' }}><button className="btn ghost" style={{ flex: 1 }} onClick={onDone}>Pular</button><button className="btn primary" style={{ flex: 2 }} autoFocus onClick={next}>{i + 1 >= STEPS.length ? 'Bora! 🎉' : 'Próximo'}</button></div>
    </motion.div>
  </motion.div>, document.body)
}
