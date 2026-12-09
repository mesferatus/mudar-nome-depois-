import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useStore } from '../lib/store'
import { KaiFace } from './Kai'
import { iso, addDays } from '../lib/date'
import { speak } from '../lib/speech'
import type { Data } from '../lib/types'

const FACES = ['😣', '😕', '😐', '🙂', '🤩'] as const

/** Página "Diário" do dia: humor, o que foi feito e o plano de amanhã. */
export function diaryBody(d: Data, day: string, mood?: number, texto?: string, plano: string[] = []) {
  const feitas = d.tasks.filter(t => t.doneAt?.startsWith(day))
  const evs = d.events.filter(e => e.date === day)
  return [`**Humor:** ${mood ? FACES[mood - 1] : '—'}${texto ? `  \n> ${texto}` : ''}`, '',
    '## ✅ Feito hoje', ...(feitas.length ? feitas.map(t => `- ${t.title}`) : ['- (nada marcado como feito)']), '',
    ...(evs.length ? ['## 📅 Compromissos', ...evs.map(e => `- ${e.start} ${e.title}`), ''] : []),
    '## 🌅 Plano para amanhã', ...(plano.length ? plano.map(t => `- [ ] ${t}`) : ['- [ ] '])].join('\n')
}

/** Rotina da noite: a Kai pergunta como foi o dia, guarda o humor e planeja o amanhã. Aparece uma vez por noite (depois das 18h). */
export function Evening() {
  const { data, replaceAll, toast } = useStore()
  const [open, setOpen] = useState(false)
  const [mood, setMood] = useState<number>(), [txt, setTxt] = useState(''), [pick, setPick] = useState<Record<string, boolean>>({})
  const hoje = iso(new Date()), amanha = iso(addDays(new Date(), 1))
  useEffect(() => {
    const h = () => setOpen(true); window.addEventListener('kairotec:noite', h)
    const t = setTimeout(() => { const s = data.settings
      if (new Date().getHours() >= 18 && s.onboarded && s.noiteDia !== hoje && !s.pinHash) setOpen(true) }, 5000)
    return () => { clearTimeout(t); window.removeEventListener('kairotec:noite', h) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (open && data.settings.kaiVoz && data.settings.kaiVoz !== 'off') speak('E aí, como foi o seu dia?', data.settings.kaiVoz, data.settings.kaiVozId) }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const cands = data.tasks.filter(t => t.status !== 'done').sort((a, b) => (a.due ?? '9').localeCompare(b.due ?? '9') || ({ alta: 0, media: 1, baixa: 2 }[a.priority] - { alta: 0, media: 1, baixa: 2 }[b.priority])).slice(0, 6)
  useEffect(() => { if (open) setPick(Object.fromEntries(cands.slice(0, 3).map(t => [t.id, true]))) }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const fechar = () => { setOpen(false); replaceAll({ ...data, settings: { ...data.settings, noiteDia: hoje } }) }
  const salvar = () => {
    const plano = cands.filter(t => pick[t.id])
    const diario = [...(data.diario ?? []).filter(e => e.date !== hoje), ...(mood ? [{ date: hoje, mood: mood as 1 | 2 | 3 | 4 | 5, text: txt || undefined }] : [])]
    const title = `Diário — ${hoje.slice(8)}/${hoje.slice(5, 7)}/${hoje.slice(0, 4)}`
    const old = data.notes.find(n => n.id === 'diario-' + hoje)
    const nota = { id: 'diario-' + hoje, title, icon: '📔', folder: 'Diário', tags: ['diario'], body: diaryBody(data, hoje, mood, txt, plano.map(t => t.title)), updatedAt: new Date().toISOString(), parentId: old?.parentId }
    const tasks = data.tasks.map(t => pick[t.id] && (!t.start || t.start > amanha) ? { ...t, start: amanha } : t)
    replaceAll({ ...data, tasks, diario, notes: [...data.notes.filter(n => n.id !== nota.id), nota], settings: { ...data.settings, noiteDia: hoje } })
    setOpen(false); toast(`🌙 Boa noite! Diário salvo e ${plano.length} ${plano.length === 1 ? 'tarefa planejada' : 'tarefas planejadas'} para amanhã`)
  }
  return <AnimatePresence>{open && <motion.div className="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={e => e.target === e.currentTarget && fechar()}>
    <motion.div className="modal evening" initial={{ y: 30, scale: .96 }} animate={{ y: 0, scale: 1 }} exit={{ y: 20, opacity: 0 }}>
      <div className="row" style={{ gap: 12 }}><KaiFace size={52} mood="happy" /><div><b style={{ fontSize: 18 }}>Como foi seu dia? 🌙</b><div className="muted" style={{ fontSize: 13 }}>Leva 20 segundos.</div></div></div>
      <div className="ev-faces">{FACES.map((f, i) => <motion.button key={f} whileTap={{ scale: .85 }} className={mood === i + 1 ? 'on' : ''} onClick={() => setMood(i + 1)}>{f}</motion.button>)}</div>
      <textarea className="input" rows={2} placeholder="Uma frase sobre hoje (opcional)" value={txt} onChange={e => setTxt(e.target.value)} />
      <div><b style={{ fontSize: 14 }}>🌅 Amanhã eu foco em:</b>
        {cands.length ? cands.map(t => <label key={t.id} className="ev-task"><input type="checkbox" checked={!!pick[t.id]} onChange={e => setPick(p => ({ ...p, [t.id]: e.target.checked }))} /> <span>{t.title}</span>{t.due && <small className="muted">{t.due.slice(8)}/{t.due.slice(5, 7)}</small>}</label>)
          : <div className="muted" style={{ fontSize: 13 }}>Nada pendente — amanhã é livre ✿</div>}</div>
      <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}><button className="btn ghost" onClick={fechar}>Hoje não</button><button className="btn primary" onClick={salvar}>Salvar e planejar</button></div>
    </motion.div>
  </motion.div>}</AnimatePresence>
}
