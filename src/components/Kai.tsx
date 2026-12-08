import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useAnimationControls } from 'framer-motion'

/*
 * Kai — o mascote do Kairotec: uma bolinha-lua com antena de estrelinha.
 * As cores vêm do tema (--kai-body, --kai-ink, --kai-cheek), então ela combina com tudo.
 */
export type Mood = 'idle' | 'happy' | 'think' | 'sleep' | 'wow'

/** A Kai evolui com o uso: cada conversa, ação e frase ensinada dá XP. */
export const KAI_LEVELS = [
  { xp: 0, name: 'Kai bebê', item: 'nada' },
  { xp: 15, name: 'Kai curiosa', item: 'lacinho' },
  { xp: 45, name: 'Kai ajudante', item: 'cachecol' },
  { xp: 100, name: 'Kai sabichona', item: 'óculos' },
  { xp: 200, name: 'Kai estrela', item: 'coroa de estrelas' },
  { xp: 400, name: 'Kai lendária', item: 'capa de lua' },
]
export const kaiLevel = (xp = 0) => {
  let i = 0; while (i + 1 < KAI_LEVELS.length && xp >= KAI_LEVELS[i + 1].xp) i++
  const next = KAI_LEVELS[i + 1]
  return { n: i + 1, ...KAI_LEVELS[i], next, pct: next ? Math.round(((xp - KAI_LEVELS[i].xp) / (next.xp - KAI_LEVELS[i].xp)) * 100) : 100 }
}

export function KaiFace({ size = 48, mood = 'idle', look = { x: 0, y: 0 }, level = 0 }: { size?: number; mood?: Mood; look?: { x: number; y: number }; level?: number }) {
  const lv = kaiLevel(level).n
  const [blink, setBlink] = useState(false)
  useEffect(() => {
    if (mood !== 'idle' && mood !== 'think') return
    let t: ReturnType<typeof setTimeout>
    const loop = () => { t = setTimeout(() => { setBlink(true); setTimeout(() => setBlink(false), 140); loop() }, 2200 + Math.random() * 2600) }
    loop(); return () => clearTimeout(t)
  }, [mood])
  const ex = look.x * 2.2, ey = look.y * 1.8
  const eye = (cx: number) => mood === 'happy' ? <path d={`M${cx - 4} 37 q4 -5 8 0`} stroke="var(--kai-ink)" strokeWidth="2.6" fill="none" strokeLinecap="round" />
    : mood === 'sleep' ? <path d={`M${cx - 4} 36 q4 4 8 0`} stroke="var(--kai-ink)" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      : mood === 'wow' ? <circle cx={cx + ex} cy={36 + ey} r="4" fill="var(--kai-ink)" />
        : <motion.ellipse cx={cx + ex} cy={36 + ey} rx="3.2" animate={{ ry: blink ? .4 : 4.2 }} transition={{ duration: .07 }} fill="var(--kai-ink)" />
  return <svg width={size} height={size} viewBox="0 0 64 64" className="kai-face" aria-hidden>
    {/* antena com estrelinha */}
    <path d="M32 14 Q30 8 34 4" stroke="var(--kai-ink)" strokeOpacity=".5" strokeWidth="2" fill="none" strokeLinecap="round" />
    <motion.path d="M34 0.5 l1.6 3.3 3.6.5-2.6 2.5.6 3.6-3.2-1.7-3.2 1.7.6-3.6-2.6-2.5 3.6-.5z" fill="var(--kai-star)"
      animate={{ rotate: [0, 18, -12, 0], scale: [1, 1.15, 1] }} transition={{ repeat: Infinity, duration: 3, ease: 'easeInOut' }} style={{ transformOrigin: '34px 5px' }} />
    {/* corpo */}
    <path d="M32 13c13 0 22 9.5 22 22.5S45.5 57 32 57 10 48.5 10 35.5 19 13 32 13z" fill="var(--kai-body)" />
    <path d="M22 19c-5 3-8 8-8.5 14" stroke="#fff" strokeOpacity=".35" strokeWidth="3" fill="none" strokeLinecap="round" />
    {/* bracinhos */}
    <path d="M11 40q-5 1-5 5" stroke="var(--kai-body)" strokeWidth="5" strokeLinecap="round" fill="none" />
    <path d="M53 40q5 1 5 5" stroke="var(--kai-body)" strokeWidth="5" strokeLinecap="round" fill="none" />
    {eye(25)}{eye(39)}
    <ellipse cx="19.5" cy="43" rx="4" ry="2.4" fill="var(--kai-cheek)" opacity=".75" />
    <ellipse cx="44.5" cy="43" rx="4" ry="2.4" fill="var(--kai-cheek)" opacity=".75" />
    {mood === 'think' ? <circle cx="32" cy="46" r="1.8" fill="var(--kai-ink)" />
      : mood === 'sleep' ? <path d="M30 46h4" stroke="var(--kai-ink)" strokeWidth="2" strokeLinecap="round" />
        : mood === 'wow' ? <ellipse cx="32" cy="47" rx="2.6" ry="3.2" fill="var(--kai-ink)" />
          : <path d="M28.5 44.5q3.5 3.6 7 0" stroke="var(--kai-ink)" strokeWidth="2.4" fill="none" strokeLinecap="round" />}
    {lv >= 6 && <path d="M12 30 Q4 46 10 58 L20 50 Z M52 30 Q60 46 54 58 L44 50 Z" fill="var(--kai-star)" opacity=".55" />}
    {lv >= 2 && lv < 5 && <g transform="translate(46 17) rotate(20)"><path d="M0 0 l-6 -4 v8z M0 0 l6 -4 v8z" fill="var(--kai-cheek)" /><circle r="1.8" fill="#fff" opacity=".8" /></g>}
    {lv >= 3 && <path d="M15 49 Q32 58 49 49 L49 53 Q32 62 15 53 Z" fill="var(--kai-cheek)" opacity=".9" />}
    {lv >= 4 && <g stroke="var(--kai-ink)" strokeWidth="1.6" fill="none" opacity=".85"><circle cx="25" cy="36" r="6" /><circle cx="39" cy="36" r="6" /><path d="M31 36h2" /></g>}
    {lv >= 5 && <g fill="var(--kai-star)">{[[20, 13], [26, 9], [32, 8], [38, 9], [44, 13]].map(([x, y], i) => <path key={i} transform={`translate(${x} ${y}) scale(.55)`} d="M0 -5 l1.5 3.3 3.6.4-2.7 2.4.8 3.6-3.2-1.8-3.2 1.8.8-3.6-2.7-2.4 3.6-.4z" />)}</g>}
    {mood === 'sleep' && <motion.text x="48" y="18" fontSize="10" fill="var(--kai-ink)" opacity=".6" animate={{ y: [18, 12, 18], opacity: [.2, .7, .2] }} transition={{ repeat: Infinity, duration: 2.4 }}>z</motion.text>}
  </svg>
}

/** Olhinhos que seguem o mouse/dedo. */
function useLook(ref: React.RefObject<HTMLElement>) {
  const [look, setLook] = useState({ x: 0, y: 0 })
  useEffect(() => {
    const h = (e: PointerEvent) => {
      const r = ref.current?.getBoundingClientRect(); if (!r) return
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2), d = Math.hypot(dx, dy) || 1
      setLook({ x: dx / Math.max(d, 120), y: dy / Math.max(d, 120) })
    }
    window.addEventListener('pointermove', h, { passive: true }); return () => window.removeEventListener('pointermove', h)
  }, [ref])
  return look
}

/**
 * Kai arrastável: arraste para onde quiser — ao soltar ela volta voando com um foguetinho.
 * Um toque abre a conversa.
 */
export function KaiBuddy({ size = 44, onTap, label = 'Falar com a Kai', mood: forced, level = 0 }: { size?: number; onTap?: () => void; label?: string; mood?: Mood; level?: number }) {
  const ref = useRef<HTMLButtonElement>(null)
  const look = useLook(ref)
  const ctrl = useAnimationControls()
  const [state, setState] = useState<'idle' | 'drag' | 'fly' | 'land'>('idle')
  const dragged = useRef(false)
  const mood: Mood = forced ?? (state === 'drag' ? 'wow' : state === 'land' ? 'happy' : 'idle')

  const comeBack = async () => {
    setState('fly')
    await ctrl.start({ x: 0, y: 0, rotate: 0, transition: { type: 'spring', stiffness: 160, damping: 14, mass: .8 } })
    setState('land'); navigator.vibrate?.(10)
    await ctrl.start({ scaleY: [1, .82, 1.08, 1], scaleX: [1, 1.14, .96, 1], transition: { duration: .45 } })
    setState('idle')
  }

  return <motion.button ref={ref} className={`kai-buddy ${state}`} aria-label={label} title={label}
    drag dragMomentum={false} animate={ctrl} whileHover={{ y: -3, rotate: -4 }} whileTap={{ scale: .9 }}
    onDragStart={() => { dragged.current = true; setState('drag'); navigator.vibrate?.(6) }}
    onDrag={(_, i) => ctrl.set({ rotate: Math.max(-25, Math.min(25, i.velocity.x / 40)) })}
    onDragEnd={() => { comeBack() }}
    onClick={() => { if (dragged.current) { dragged.current = false; return } onTap?.() }}
    style={{ width: size, height: size }}>
    <motion.span className="kai-bob" animate={state === 'idle' ? { y: [0, -2.5, 0] } : { y: 0 }} transition={{ repeat: state === 'idle' ? Infinity : 0, duration: 2.6, ease: 'easeInOut' }}>
      <KaiFace size={size} mood={mood} look={look} level={level} />
    </motion.span>
    <AnimatePresence>{state === 'fly' && <motion.span className="kai-rocket" initial={{ opacity: 0, scaleY: .3 }} animate={{ opacity: 1, scaleY: [1, 1.35, 1] }} exit={{ opacity: 0, scaleY: .2 }} transition={{ scaleY: { repeat: Infinity, duration: .18 } }}>
      <svg width={size * .5} height={size * .7} viewBox="0 0 20 28"><path d="M10 0C14 8 17 13 10 28 3 13 6 8 10 0z" fill="#ffb347" /><path d="M10 6c2.5 5 4 8 0 17-4-9-2.5-12 0-17z" fill="#fff3b0" /></svg>
    </motion.span>}</AnimatePresence>
  </motion.button>
}
