import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useStore } from '../lib/store'
import { eventsOn } from '../lib/recur'
import { metrics } from '../lib/metrics'
import { addDays, fmt, iso, WD } from '../lib/date'
import { KaiFace, kaiLevel } from './Kai'
import { Btn, Icon } from './ui'
import { play } from '../lib/sound'

/*
 * Recibo do dia: uma impressorinha que "imprime" o seu resumo diário, linha por linha,
 * com a Kai em cima. Dá para imprimir de verdade (impressora comum ou térmica de 58/80 mm).
 */
const FRASES = ['Um passo de cada vez ✿', 'Você consegue! ⭐', 'Respira, bebe água 💧', 'Feito é melhor que perfeito ✓', 'Hoje vai ser leve ☁', 'Orgulho de você 💛']

const W = 30
const dots = (l: string, r: string | number) => { const R = String(r); return `${l} ${'.'.repeat(Math.max(2, W - l.length - R.length - 2))} ${R}` }
const bar = (pct: number, n = 12) => '█'.repeat(Math.round(pct / 100 * n)) + '░'.repeat(n - Math.round(pct / 100 * n))
const mins = (a: string, b: string) => { const [h1, m1] = a.split(':').map(Number), [h2, m2] = b.split(':').map(Number); return h2 * 60 + m2 - h1 * 60 - m1 }
const hm = (m: number) => m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}` : `${m}min`
type Line = { k: 'h' | 'l' | 'sep' | 'big' | 'small' | 'sub' | 'code'; t: string }

export function useDayLines() {
  const { data } = useStore()
  return useMemo(() => {
    const now = new Date(), t = iso(now), ontem = iso(addDays(now, -1)), m = metrics(data)
    const P = (id?: string) => data.projects.find(p => p.id === id)?.name
    const evs = eventsOn(data.events, t).sort((a, b) => a.start.localeCompare(b.start))
    const due = data.tasks.filter(x => x.status !== 'done' && x.due === t)
    const open = data.tasks.filter(x => x.status !== 'done')
    const top = [...open].sort((a, b) => ({ alta: 0, media: 1, baixa: 2 }[a.priority] - { alta: 0, media: 1, baixa: 2 }[b.priority]) || (a.due ?? '9').localeCompare(b.due ?? '9')).slice(0, 3)
    const feitos = data.tasks.filter(x => x.doneAt === ontem)
    const focoOntem = data.tasks.flatMap(x => x.timeLog ?? []).filter(l => l.start.startsWith(ontem)).reduce((s, l) => s + (new Date(l.end).getTime() - new Date(l.start).getTime()) / 60000, 0)
    const reuniao = evs.reduce((s, e) => s + Math.max(0, mins(e.start, e.end)), 0)
    const prox = [1, 2, 3].map(i => iso(addDays(now, i))).map(ds => ({ ds, n: eventsOn(data.events, ds).length, k: open.filter(x => x.due === ds) }))
    const dayN = Math.floor((now.getTime() - new Date(now.getFullYear(), 0, 0).getTime()) / 864e5)
    const hello = now.getHours() < 12 ? 'Bom dia' : now.getHours() < 18 ? 'Boa tarde' : 'Boa noite'
    const xp = data.settings.kaiXp ?? 0, lv = kaiLevel(xp)
    const L: Line[] = [
      { k: 'big', t: '✿ KAIROTEC ✿' },
      { k: 'small', t: `recibo nº ${String(dayN).padStart(3, '0')} · ${now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` },
      { k: 'big', t: `${WD[now.getDay()].toUpperCase()} · ${fmt(t)}` },
      { k: 'small', t: `${hello}${data.settings.userName ? `, ${data.settings.userName.split(' ')[0]}` : ''}!` },
      { k: 'sep', t: '' },
      { k: 'h', t: 'RESUMO DO DIA' },
      { k: 'l', t: dots('Compromissos', evs.length) },
      { k: 'l', t: dots('Em reuniões', reuniao ? hm(reuniao) : '—') },
      { k: 'l', t: dots('Entregas hoje', due.length) },
      { k: 'l', t: dots('Tarefas abertas', open.length) },
      { k: 'l', t: dots('Horas estimadas', `${m.openHours}h`) },
      { k: 'l', t: dots('Atrasadas', m.overdue) },
      { k: 'sep', t: '' },
      { k: 'h', t: 'AGENDA' },
      ...(evs.length ? evs.flatMap(e => [{ k: 'l' as const, t: `${e.start}–${e.end}  ${e.title}` }, ...(e.location ? [{ k: 'sub' as const, t: `   📍 ${e.location}` }] : [])]) : [{ k: 'l' as const, t: 'dia livre ✿' }]),
      { k: 'sep', t: '' },
      { k: 'h', t: 'ENTREGAS DE HOJE' },
      ...(due.length ? due.flatMap(x => [{ k: 'l' as const, t: `[ ] ${x.title}` }, { k: 'sub' as const, t: `    ${[P(x.projectId), x.estimate && `${x.estimate}h`, x.priority === 'alta' && 'prioridade alta'].filter(Boolean).join(' · ') || 'sem projeto'}` }]) : [{ k: 'l' as const, t: 'nenhuma 🎉' }]),
      ...(m.overdue ? [{ k: 'sep' as const, t: '' }, { k: 'h' as const, t: `ATRASADAS (${m.overdue})` }, ...m.overdueList.slice(0, 4).map(x => ({ k: 'l' as const, t: `! ${x.title} — era ${fmt(x.due)}` }))] : []),
      { k: 'sep', t: '' },
      { k: 'h', t: 'FOCO DO DIA' },
      ...(top.length ? top.map((x, i) => ({ k: 'l' as const, t: `${i + 1}. ${x.title}${x.priority === 'alta' ? ' 🔥' : ''}` })) : [{ k: 'l' as const, t: 'aproveite o dia ☕' }]),
      { k: 'sep', t: '' },
      { k: 'h', t: 'PRÓXIMOS DIAS' },
      ...prox.map(p => ({ k: 'l' as const, t: dots(`${WD[new Date(p.ds + 'T12:00').getDay()].slice(0, 3)} ${fmt(p.ds)}`, p.n || p.k.length ? `${p.n}📅 ${p.k.length}☐` : 'livre') })),
      { k: 'sep', t: '' },
      { k: 'h', t: 'ONTEM' },
      ...(feitos.length ? feitos.map(x => ({ k: 'l' as const, t: `✓ ${x.title}` })) : [{ k: 'l' as const, t: 'nada concluído — tudo bem 🤍' }]),
      ...(focoOntem ? [{ k: 'l' as const, t: dots('Tempo de foco', hm(Math.round(focoOntem))) }] : []),
      { k: 'sep', t: '' },
      { k: 'h', t: 'AUTOCUIDADO' },
      { k: 'l', t: '[ ] beber água 💧   [ ] pausa 🧘' },
      { k: 'l', t: '[ ] alongar 🙆    [ ] almoço sem tela 🍱' },
      { k: 'sep', t: '' },
      { k: 'l', t: dots(`Kai nível ${lv.n}`, lv.name.replace('Kai ', '')) },
      { k: 'l', t: `${bar(lv.pct)} ${lv.pct}%` },
      { k: 'sep', t: '' },
      { k: 'small', t: FRASES[now.getDate() % FRASES.length] },
      { k: 'code', t: '|| ||| | |||| || | ||| |' },
      { k: 'small', t: 'obrigada pela visita ✿ — Kai 🌙' },
    ]
    return L
  }, [data])
}

export function Receipt({ open, close }: { open: boolean; close: () => void }) {
  const lines = useDayLines()
  const [shown, setShown] = useState(0)
  const [printing, setPrinting] = useState(false)
  useEffect(() => { if (!open) { setShown(0); setPrinting(false) } }, [open])
  useEffect(() => {
    if (!printing || shown >= lines.length) { if (printing && shown >= lines.length) setPrinting(false); return }
    const t = setTimeout(() => { setShown(s => s + 1); play(shown + 1 >= lines.length ? 'ding' : 'tick'); if (shown % 3 === 0) navigator.vibrate?.(4) }, lines[shown]?.k === 'sep' ? 90 : lines[shown]?.k === 'sub' ? 110 : 170)
    return () => clearTimeout(t)
  }, [printing, shown, lines])
  const start = () => { setShown(0); setPrinting(true) }
  // o papel sai e a tela acompanha sozinha — não precisa arrastar
  const over = useRef<HTMLDivElement>(null)
  useEffect(() => { const o = over.current; if (o && printing) o.scrollTo({ top: o.scrollHeight, behavior: 'smooth' }) }, [shown, printing])

  return <AnimatePresence>{open && <motion.div ref={over} className="overlay rc-over" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={close}>
    <motion.div className="rc" onMouseDown={e => e.stopPropagation()} initial={{ y: 40, scale: .96 }} animate={{ y: 0, scale: 1 }} exit={{ y: 30, opacity: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 26 }}>
      <button className="btn ghost icon rc-x" onClick={close} aria-label="Fechar"><Icon n="x" /></button>
      <div className="rc-printer">
        <div className="rc-kai"><motion.div animate={printing ? { y: [0, -4, 0], rotate: [0, -4, 4, 0] } : { y: [0, -2, 0] }} transition={{ repeat: Infinity, duration: printing ? .5 : 2.4 }}><KaiFace size={58} mood={printing ? 'happy' : shown ? 'happy' : 'idle'} /></motion.div></div>
        <div className="rc-body">
          <span className={`rc-led ${printing ? 'on' : ''}`} />
          <span className="rc-label">{printing ? '₊ ⊹ imprimindo ⊹ ₊' : shown ? '✿ prontinho ✿' : '₊✩ me imprima ✩₊'}</span>
          <motion.button className="rc-btn" whileTap={{ scale: .9, y: 2 }} onClick={start} disabled={printing}>{shown ? 'De novo' : 'Imprimir'}</motion.button>
        </div>
        <div className="rc-slot" />
      </div>
      <div className="rc-paper-wrap">
        <motion.div className="rc-paper" id="recibo" layout>
          {lines.slice(0, shown).map((l, i) => <motion.div key={i} className={`rc-${l.k}`} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .18 }}>{l.k === 'sep' ? '- - - - - - - - - - - - - - - -' : l.t}</motion.div>)}
          {shown > 0 && shown >= lines.length && <div className="rc-tear" />}
        </motion.div>
      </div>
      {shown >= lines.length && shown > 0 && <motion.div className="row" style={{ justifyContent: 'center', gap: 8, marginTop: 12 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        <Btn variant="sm" onClick={() => window.print()}><Icon n="download" s={14} /> Imprimir de verdade</Btn>
      </motion.div>}
    </motion.div>
  </motion.div>}</AnimatePresence>
}
