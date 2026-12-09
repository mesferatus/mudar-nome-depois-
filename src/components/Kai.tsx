import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { AnimatePresence, motion, useAnimationControls } from 'framer-motion'
import { play } from '../lib/sound'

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

/** Tema atual (a Kai muda de forma conforme o tema). */
const themeStore = {
  get: () => (typeof document === 'undefined' ? 'kai' : document.documentElement.dataset.theme ?? 'cafe'),
  sub: (cb: () => void) => { const o = new MutationObserver(cb); o.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); return () => o.disconnect() },
}
export const useKaiForm = () => useSyncExternalStore(themeStore.sub, themeStore.get, () => 'kai')
const outfitStore = {
  get: () => (typeof document === 'undefined' ? '' : document.documentElement.dataset.kaiOutfit ?? ''),
  sub: (cb: () => void) => { const o = new MutationObserver(cb); o.observe(document.documentElement, { attributes: true, attributeFilter: ['data-kai-outfit'] }); return () => o.disconnect() },
}
const useOutfit = () => useSyncExternalStore(outfitStore.sub, outfitStore.get, () => '')

/** Prévia da Kai com uma roupinha (para o guarda-roupa). */
export function OutfitPreview({ o }: { o: string }) {
  return <svg width={40} height={40} viewBox="0 0 64 64" aria-hidden><path d="M32 13c13 0 22 9.5 22 22.5S45.5 57 32 57 10 48.5 10 35.5 19 13 32 13z" fill="var(--kai-body)" /><ellipse cx="25" cy="36" rx="3" ry="4" fill="var(--kai-ink)" /><ellipse cx="39" cy="36" rx="3" ry="4" fill="var(--kai-ink)" /><path d="M28.5 44.5q3.5 3.6 7 0" stroke="var(--kai-ink)" strokeWidth="2.4" fill="none" strokeLinecap="round" /><Outfit o={o} /></svg>
}

/** Roupinhas ganhas com conquistas (por cima da forma do tema). */
function Outfit({ o }: { o: string }) {
  switch (o) {
    case 'fone': return <g><path d="M13 34 Q13 12 32 12 Q51 12 51 34" stroke="#3b3b4f" strokeWidth="3.4" fill="none" strokeLinecap="round" /><rect x="7" y="30" width="9" height="13" rx="4" fill="#ff8fab" /><rect x="48" y="30" width="9" height="13" rx="4" fill="#ff8fab" /></g>
    case 'oculos': return <g><path d="M17 33 h12 a1 1 0 0 1 1 1 q-1 7 -7 7 q-6 0 -7 -7 a1 1 0 0 1 1 -1z M35 33 h12 a1 1 0 0 1 1 1 q-1 7 -7 7 q-6 0 -7 -7 a1 1 0 0 1 1 -1z" fill="#1f1f2e" /><path d="M29.5 35 h5" stroke="#1f1f2e" strokeWidth="2" /><path d="M20 35 l4 0" stroke="#fff" strokeOpacity=".5" strokeWidth="1.4" strokeLinecap="round" /></g>
    case 'festa': return <g transform="rotate(14 40 12)"><path d="M33 17 L40 -4 L47 17 Z" fill="#7fc8ff" /><path d="M35 11 l10 -1 M37 5 l6 -.6" stroke="#fff" strokeWidth="2" /><circle cx="40" cy="-4" r="2.6" fill="#ffd36b" /></g>
    case 'gravata': return <g><path d="M29 50 L35 50 L33.5 53 L36 60 L32 63 L28 60 L30.5 53 Z" fill="#5b8def" /><path d="M29 50 L32 53 L35 50" fill="#3b6fd0" /></g>
    case 'coroa': return <g><path d="M19 17 L22 5 L27.5 12 L32 2 L36.5 12 L42 5 L45 17 Z" fill="#ffd36b" stroke="#e0a43a" strokeWidth="1" strokeLinejoin="round" /><circle cx="32" cy="12" r="1.8" fill="#ff6b8b" /><circle cx="24" cy="13" r="1.3" fill="#7fc8ff" /><circle cx="40" cy="13" r="1.3" fill="#7fc8ff" /></g>
    case 'astronauta': return <g><circle cx="32" cy="35" r="27" fill="#bfe3ff" fillOpacity=".22" stroke="#e8f4ff" strokeWidth="2.4" /><path d="M14 22 q4 -8 12 -10" stroke="#fff" strokeOpacity=".75" strokeWidth="2.4" fill="none" strokeLinecap="round" /></g>
    case 'flor': return <g transform="translate(46 20)">{[0, 72, 144, 216, 288].map(a => <circle key={a} cx={Math.cos(a * Math.PI / 180) * 3.6} cy={Math.sin(a * Math.PI / 180) * 3.6} r="3" fill="#fff" />)}<circle r="2.4" fill="#ffd36b" /></g>
    default: return null
  }
}

/** Corpo da Kai em cada tema. */
function Body({ form }: { form: string }) {
  const f = 'var(--kai-body)'
  if (form === 'nuvem') return <g fill={f}><circle cx="22" cy="38" r="12" /><circle cx="42" cy="38" r="12" /><circle cx="32" cy="28" r="14" /><circle cx="20" cy="27" r="8" /><circle cx="44" cy="27" r="8" /><rect x="12" y="34" width="40" height="22" rx="11" /></g>
  if (form === 'abobora') return <g><ellipse cx="22" cy="37" rx="12" ry="19" fill={f} /><ellipse cx="42" cy="37" rx="12" ry="19" fill={f} /><ellipse cx="32" cy="36" rx="14" ry="21" fill={f} />
    <path d="M24 20q-4 16 0 33M40 20q4 16 0 33" stroke="var(--kai-ink)" strokeOpacity=".18" strokeWidth="1.6" fill="none" /></g>
  if (form === 'morango') return <g><path d="M32 15c15 0 23 6 23 17 0 13-13 25-23 25S9 45 9 32c0-11 8-17 23-17z" fill={f} />
    {[[18, 28], [46, 28], [24, 50], [40, 50], [14, 38], [50, 38]].map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx="1.2" ry="1.8" fill="#ffe3a3" opacity=".9" />)}</g>
  return <path d="M32 13c13 0 22 9.5 22 22.5S45.5 57 32 57 10 48.5 10 35.5 19 13 32 13z" fill={f} />
}

/** Acessório de cabeça/fundo de cada tema. back = desenhado atrás do corpo. */
function Extra({ form, back }: { form: string; back?: boolean }) {
  const acc = 'var(--kai-acc)'
  if (back) {
    if (form === 'gotico') return <g fill="var(--kai-acc)"><path d="M12 32 Q-2 22 1 40 Q6 36 8 42 Q11 37 14 41Z" /><path d="M52 32 Q66 22 63 40 Q58 36 56 42 Q53 37 50 41Z" /></g>
    if (form === 'lavanda') return <g fill="var(--kai-body)"><ellipse cx="22" cy="10" rx="5" ry="13" transform="rotate(-14 22 10)" /><ellipse cx="42" cy="10" rx="5" ry="13" transform="rotate(14 42 10)" />
      <ellipse cx="22" cy="11" rx="2.4" ry="9" transform="rotate(-14 22 11)" fill="var(--kai-cheek)" opacity=".7" /><ellipse cx="42" cy="11" rx="2.4" ry="9" transform="rotate(14 42 11)" fill="var(--kai-cheek)" opacity=".7" /></g>
    return null
  }
  switch (form) {
    case 'morango': return <g fill="#5fb86a"><path d="M32 17 l-9 -6 5 7z M32 17 l9 -6 -5 7z M32 17 l-3 -9 3 4 3 -4z" /><rect x="31" y="6" width="2" height="6" rx="1" fill="#4a9a55" /></g>
    case 'abobora': return <g><path d="M32 16 q-1 -7 4 -10" stroke="#6b8f3a" strokeWidth="3.4" fill="none" strokeLinecap="round" /><path d="M36 8 q7 -2 9 3 q-6 1 -9 -3z" fill="#7fb04a" /></g>
    case 'bruxinha': return <g><path d="M18 20 Q32 -6 46 18 Z" fill={acc} /><path d="M38 6 q8 -4 10 2" stroke={acc} strokeWidth="3" fill="none" strokeLinecap="round" /><ellipse cx="32" cy="20" rx="20" ry="4.5" fill={acc} />
      <rect x="22" y="15" width="20" height="3.5" fill="var(--kai-star)" opacity=".9" /><path d="M32 13.5l.9 1.8 2 .3-1.4 1.4.3 2-1.8-1-1.8 1 .3-2-1.4-1.4 2-.3z" fill="var(--kai-star)" /></g>
    case 'gotico': return <g><path d="M29.5 48l1.2 3 1.2-3M33.3 48l1.2 3 1.2-3" fill="#fff" stroke="#fff" strokeWidth=".6" strokeLinejoin="round" /><path d="M24 15l-3-7 6 4zM40 15l3-7-6 4z" fill={acc} /></g>
    case 'nuvem': return <g fill="var(--kai-star)"><path d="M49 12l1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.3-2.4 1.3.5-2.6-1.9-1.8 2.6-.4z" /><circle cx="14" cy="14" r="1.6" opacity=".8" /></g>
    case 'jardim': return <g>{[[18, 18, '#ff9fb5'], [26, 14, '#ffd36b'], [34, 13, '#ff9fb5'], [42, 15, '#c9a7ff'], [48, 20, '#ffd36b']].map(([x, y, c], i) => <g key={i} transform={`translate(${x} ${y})`}>{[0, 72, 144, 216, 288].map(a => <circle key={a} cx={Math.cos(a * Math.PI / 180) * 2.6} cy={Math.sin(a * Math.PI / 180) * 2.6} r="2" fill={c as string} />)}<circle r="1.5" fill="#fff6c8" /></g>)}</g>
    case 'cafe': return <g stroke="var(--kai-body)" strokeOpacity=".7" strokeWidth="2" fill="none" strokeLinecap="round">{[24, 32, 40].map((x, i) => <motion.path key={x} d={`M${x} 12 q-3 -4 0 -7 q3 -3 0 -6`} animate={{ y: [2, -2, 2], opacity: [.3, .9, .3] }} transition={{ repeat: Infinity, duration: 2.4, delay: i * .4 }} />)}</g>
    case 'vinho': return <g><ellipse cx="30" cy="15" rx="15" ry="5.5" transform="rotate(-8 30 15)" fill={acc} /><rect x="29" y="6.5" width="2.4" height="4" rx="1.2" fill={acc} /></g>
    case 'noite': return <g><path d="M14 22 Q20 4 40 8 Q54 12 56 26 Q50 16 34 17 Q22 18 14 22Z" fill={acc} /><circle cx="56" cy="27" r="3.6" fill="#fff" /><path d="M14 22 Q32 14 50 20" stroke="#fff" strokeOpacity=".7" strokeWidth="3" fill="none" strokeLinecap="round" /></g>
    case 'oliva': return <g><path d="M32 14 V7" stroke="#6b8f3a" strokeWidth="2.4" strokeLinecap="round" /><path d="M32 9 q-9 -6 -11 1 q7 3 11 -1z M32 8 q8 -7 11 0 q-6 4 -11 0z" fill="#8fbf5a" /></g>
    case 'creme': return <g transform="translate(32 14)"><path d="M0 0 L-9 -6 V6Z M0 0 L9 -6 V6Z" fill="var(--kai-cheek)" /><circle r="2.6" fill="var(--kai-cheek)" stroke="#fff" strokeOpacity=".6" /></g>
    default: return null
  }
}
const HAS_OWN_TOP = new Set(['cafe', 'nuvem', 'morango', 'abobora', 'bruxinha', 'jardim', 'vinho', 'noite', 'oliva', 'creme', 'gotico', 'lavanda'])

export function KaiFace({ size = 48, mood = 'idle', look = { x: 0, y: 0 }, level = 0, form: forced }: { size?: number; mood?: Mood; look?: { x: number; y: number }; level?: number; form?: string }) {
  const lv = kaiLevel(level).n
  const themeForm = useKaiForm(), form = forced ?? themeForm, outfit = useOutfit()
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
    <Extra form={form} back />
    {/* antena com estrelinha */}
    {!HAS_OWN_TOP.has(form) && <><path d="M32 14 Q30 8 34 4" stroke="var(--kai-ink)" strokeOpacity=".5" strokeWidth="2" fill="none" strokeLinecap="round" />
    <motion.path d="M34 0.5 l1.6 3.3 3.6.5-2.6 2.5.6 3.6-3.2-1.7-3.2 1.7.6-3.6-2.6-2.5 3.6-.5z" fill="var(--kai-star)"
      animate={{ rotate: [0, 18, -12, 0], scale: [1, 1.15, 1] }} transition={{ repeat: Infinity, duration: 3, ease: 'easeInOut' }} style={{ transformOrigin: '34px 5px' }} /></>}
    {/* corpo */}
    <Body form={form} />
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
    <Extra form={form} />
    {outfit && outfit !== 'nenhuma' && <Outfit o={outfit} />}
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
  const mood: Mood = state === 'drag' ? 'wow' : state === 'land' ? 'happy' : forced ?? 'idle'

  const comeBack = async () => {
    setState('fly')
    await ctrl.start({ x: 0, y: 0, rotate: 0, transition: { type: 'spring', stiffness: 160, damping: 14, mass: .8 } })
    setState('land'); navigator.vibrate?.(10); play('boing')
    await ctrl.start({ scaleY: [1, .82, 1.08, 1], scaleX: [1, 1.14, .96, 1], transition: { duration: .45 } })
    setState('idle')
  }

  return <motion.button ref={ref} className={`kai-buddy ${state}`} aria-label={label} title={label}
    drag dragMomentum={false} animate={ctrl} whileHover={{ y: -3, rotate: -4 }} whileTap={{ scale: .9 }}
    onDragStart={() => { dragged.current = true; setState('drag'); navigator.vibrate?.(6); play('whoosh') }}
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
