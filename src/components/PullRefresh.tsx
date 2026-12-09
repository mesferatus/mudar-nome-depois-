import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { KaiFace } from './Kai'
import { play } from '../lib/sound'

/** Celular: puxe a tela para baixo (no topo) para sincronizar. Também rola o campo focado para cima do teclado. */
export function PullRefresh() {
  const [dy, setDy] = useState(0)
  const [busy, setBusy] = useState(false)
  const st = useRef<{ y: number; el: HTMLElement | null } | null>(null)
  useEffect(() => {
    const touch = matchMedia('(pointer: coarse)').matches; if (!touch) return
    const scroller = (t: EventTarget | null) => { let el = t as HTMLElement | null; while (el && el !== document.body) { if (el.scrollHeight > el.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(el).overflowY)) return el; el = el.parentElement } return null }
    const start = (e: TouchEvent) => {
      if (document.querySelector('.overlay, .sheet-bg') || e.touches.length > 1) return
      const el = scroller(e.target); if (el && el.scrollTop > 0) return
      // a página inteira já rolou? então é só rolagem, não sincronização
      if ((document.scrollingElement?.scrollTop ?? 0) > 0 || document.querySelector('.titem.dragging')) return
      st.current = { y: e.touches[0].clientY, el }
    }
    // zona morta de 40px e resistência maior: só puxa quando a intenção é clara
    const move = (e: TouchEvent) => { if (!st.current) return; const d = e.touches[0].clientY - st.current.y; if (d < 0 || (st.current.el?.scrollTop ?? 0) > 0 || (document.scrollingElement?.scrollTop ?? 0) > 0) { st.current = null; setDy(0); return } setDy(Math.min(100, Math.max(0, d - 40) * .35)) }
    const end = () => {
      if (!st.current) return; st.current = null
      setDy(d => {
        if (d > 70) { setBusy(true); play('whoosh'); navigator.vibrate?.(10); window.dispatchEvent(new Event('kairotec:pull')); setTimeout(() => { setBusy(false); play('pop') }, 1200) }
        return 0
      })
    }
    // teclado virtual: mantém o campo focado visível dentro de janelas
    const focus = (e: FocusEvent) => { const t = e.target as HTMLElement; if (t.matches?.('input, textarea, select, [contenteditable]')) setTimeout(() => t.scrollIntoView({ block: 'center', behavior: 'smooth' }), 320) }
    document.addEventListener('touchstart', start, { passive: true }); document.addEventListener('touchmove', move, { passive: true }); document.addEventListener('touchend', end); document.addEventListener('focusin', focus)
    return () => { document.removeEventListener('touchstart', start); document.removeEventListener('touchmove', move); document.removeEventListener('touchend', end); document.removeEventListener('focusin', focus) }
  }, [])
  const show = busy || dy > 4
  return <AnimatePresence>{show && <motion.div className="ptr" initial={{ opacity: 0 }} animate={{ opacity: 1, y: busy ? 56 : dy }} exit={{ opacity: 0, y: 0 }} aria-live="polite">
    <motion.span animate={busy ? { rotate: 360 } : { rotate: dy * 3 }} transition={busy ? { repeat: Infinity, duration: .8, ease: 'linear' } : { duration: 0 }}><KaiFace size={30} mood={busy ? 'happy' : dy > 70 ? 'wow' : 'idle'} /></motion.span>
    <small>{busy ? 'Sincronizando…' : dy > 70 ? 'Solte para sincronizar' : 'Puxe para sincronizar'}</small>
  </motion.div>}</AnimatePresence>
}
