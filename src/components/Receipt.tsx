import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useStore } from '../lib/store'
import { eventsOn } from '../lib/recur'
import { metrics } from '../lib/metrics'
import { addDays, fmt, iso, WD } from '../lib/date'
import { KaiFace } from './Kai'
import { Btn, Icon } from './ui'

/*
 * Recibo do dia: uma impressorinha que "imprime" o seu resumo diário, linha por linha,
 * com a Kai em cima. Dá para imprimir de verdade (impressora comum ou térmica de 58/80 mm).
 */
const FRASES = ['Um passo de cada vez ✿', 'Você consegue! ⭐', 'Respira, bebe água 💧', 'Feito é melhor que perfeito ✓', 'Hoje vai ser leve ☁', 'Orgulho de você 💛']

export function useDayLines() {
  const { data } = useStore()
  return useMemo(() => {
    const now = new Date(), t = iso(now), ontem = iso(addDays(now, -1)), m = metrics(data)
    const evs = eventsOn(data.events, t).sort((a, b) => a.start.localeCompare(b.start))
    const due = data.tasks.filter(x => x.status !== 'done' && x.due === t)
    const top = data.tasks.filter(x => x.status !== 'done').sort((a, b) => ({ alta: 0, media: 1, baixa: 2 }[a.priority] - { alta: 0, media: 1, baixa: 2 }[b.priority]) || (a.due ?? '9').localeCompare(b.due ?? '9')).slice(0, 3)
    const feitos = data.tasks.filter(x => x.doneAt === ontem)
    const L: { k: 'h' | 'l' | 'sep' | 'big' | 'small'; t: string }[] = [
      { k: 'big', t: `${WD[now.getDay()].toUpperCase()} · ${fmt(t)}` },
      { k: 'small', t: `${now.getHours() < 12 ? 'Bom dia' : now.getHours() < 18 ? 'Boa tarde' : 'Boa noite'}${data.settings.userName ? `, ${data.settings.userName.split(' ')[0]}` : ''}!` },
      { k: 'sep', t: '' },
      { k: 'h', t: 'AGENDA' },
      ...(evs.length ? evs.map(e => ({ k: 'l' as const, t: `${e.start}  ${e.title}` })) : [{ k: 'l' as const, t: 'dia livre ✿' }]),
      { k: 'sep', t: '' },
      { k: 'h', t: 'ENTREGAS DE HOJE' },
      ...(due.length ? due.map(x => ({ k: 'l' as const, t: `[ ] ${x.title}` })) : [{ k: 'l' as const, t: 'nenhuma 🎉' }]),
      ...(m.overdue ? [{ k: 'sep' as const, t: '' }, { k: 'h' as const, t: `ATRASADAS (${m.overdue})` }, ...m.overdueList.slice(0, 4).map(x => ({ k: 'l' as const, t: `! ${x.title}` }))] : []),
      { k: 'sep', t: '' },
      { k: 'h', t: 'FOCO DO DIA' },
      ...(top.length ? top.map((x, i) => ({ k: 'l' as const, t: `${i + 1}. ${x.title}` })) : [{ k: 'l' as const, t: 'aproveite o dia ☕' }]),
      ...(feitos.length ? [{ k: 'sep' as const, t: '' }, { k: 'h' as const, t: 'ONTEM VOCÊ FEZ' }, ...feitos.map(x => ({ k: 'l' as const, t: `✓ ${x.title}` }))] : []),
      { k: 'sep', t: '' },
      { k: 'small', t: FRASES[now.getDate() % FRASES.length] },
      { k: 'small', t: '— Kai 🌙' },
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
    const t = setTimeout(() => { setShown(s => s + 1); if (shown % 3 === 0) navigator.vibrate?.(4) }, lines[shown]?.k === 'sep' ? 120 : 230)
    return () => clearTimeout(t)
  }, [printing, shown, lines])
  const start = () => { setShown(0); setPrinting(true) }

  return <AnimatePresence>{open && <motion.div className="overlay rc-over" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={close}>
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
