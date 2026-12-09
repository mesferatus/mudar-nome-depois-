import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useStore } from '../lib/store'
import { Btn, Icon, spring } from './ui'
import { KaiFace } from './Kai'
import { extractActions } from '../lib/kaidoc'
import { applyActions, describe, type Action } from '../lib/ai'
import { fmt, iso } from '../lib/date'
import { play } from '../lib/sound'
import { listen, voiceError, voiceSupported } from '../lib/voice'

/** Modo reunião: pauta + cronômetro + anotações; ao encerrar vira nota e a Kai separa as tarefas. Abre com 'kairotec:meeting'. */
export function Meeting() {
  const { data, replaceAll, upsertNote, toast } = useStore()
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState(''), [who, setWho] = useState(''), [pauta, setPauta] = useState(''), [notes, setNotes] = useState('')
  const [start, setStart] = useState<number | null>(null), [now, setNow] = useState(Date.now())
  const [done, setDone] = useState<{ acts: Action[]; on: Record<number, boolean>; noteId: string } | null>(null)
  const [rec, setRec] = useState(false); const stop = useRef<(() => void) | null>(null)
  useEffect(() => {
    const h = (e: Event) => { const d = (e as CustomEvent<{ title?: string; who?: string }>).detail ?? {}; setTitle(d.title ?? ''); setWho(d.who ?? ''); setPauta(''); setNotes(''); setDone(null); setStart(Date.now()); setNow(Date.now()); setOpen(true); play('send') }
    window.addEventListener('kairotec:meeting', h); return () => window.removeEventListener('kairotec:meeting', h)
  }, [])
  useEffect(() => { if (!open || !start || done) return; const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i) }, [open, start, done])
  const secs = start ? Math.max(0, Math.floor((now - start) / 1000)) : 0, clock = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`

  const finish = () => {
    stop.current?.()
    const min = Math.max(1, Math.round(secs / 60)), name = title.trim() || 'Reunião'
    const body = [`# ${name}`, `> 🗓 ${fmt(iso(new Date()))} · ⏱ ${min} min${who.trim() ? ` · 👥 ${who.trim()}` : ''}`, '',
      ...(pauta.trim() ? ['## Pauta', ...pauta.split('\n').filter(Boolean).map(l => `- ${l.replace(/^[-•*]\s*/, '')}`), ''] : []),
      '## Anotações', notes.trim() || '—'].join('\n')
    const n = upsertNote({ title: `${name} · ${fmt(iso(new Date()))}`, icon: '🗣️', folder: 'Reuniões', body, tags: ['reuniao'] })
    const acts = extractActions(data, notes)
    play('chime')
    if (!acts.length) { toast('Reunião salva em Notas 🗣️'); setOpen(false); return }
    setDone({ acts, on: Object.fromEntries(acts.map((_, i) => [i, true])), noteId: n.id })
  }
  const mic = () => {
    if (rec) { stop.current?.(); return }
    if (!voiceSupported()) return toast('Ditado indisponível aqui — use o 🎤 do teclado')
    setRec(true); stop.current = listen((fin) => { if (fin) setNotes(t => (t ? t.replace(/\s*$/, '') + '\n' : '') + fin.trim() + '.') }, err => { setRec(false); stop.current = null; const m = voiceError(err); if (m) toast(m) })
  }

  return <AnimatePresence>{open && <motion.div className="overlay meet-over" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
    <motion.div className="modal meet" initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }} transition={spring}>
      <div className="modal-h"><span className="meet-live"><i />{done ? 'Encerrada' : 'Em reunião'}</span><b className="mono meet-clock">{clock}</b>
        <button className="btn ghost icon" onClick={() => { if (done || confirm('Fechar sem salvar a reunião?')) { stop.current?.(); setOpen(false) } }} aria-label="Fechar"><Icon n="x" /></button></div>
      {!done ? <><div className="modal-b">
        <input className="ntitle meet-t" placeholder="Assunto da reunião" value={title} onChange={e => setTitle(e.target.value)} autoFocus />
        <input className="input" placeholder="👥 Participantes (ex.: Ana, time de transporte)" value={who} onChange={e => setWho(e.target.value)} />
        <div className="meet-grid">
          <textarea className="input" rows={7} placeholder={'Pauta (um item por linha)\nStatus do inbound\nLead time fornecedores'} value={pauta} onChange={e => setPauta(e.target.value)} />
          <div className="meet-notes"><textarea className="input" rows={7} placeholder={'Anotações… escreva naturalmente:\n"Preciso mandar o relatório sexta"\n"João vai revisar o OTIF amanhã"\n"Reunião de follow-up dia 18 às 10h"'} value={notes} onChange={e => setNotes(e.target.value)} />
            <motion.button className={`mic sm ${rec ? 'on' : ''}`} whileTap={{ scale: .9 }} onClick={mic} aria-label="Ditar"><Icon n="mic" s={18} /></motion.button></div>
        </div>
      </div>
      <div className="modal-f"><span className="muted" style={{ fontSize: 12.5, marginRight: 'auto' }}>Ao encerrar, eu salvo em Notas e separo as tarefas ✨</span><Btn variant="primary" onClick={finish}><Icon n="check" /> Encerrar reunião</Btn></div></>
      : <><div className="modal-b">
        <div className="row" style={{ gap: 10 }}><KaiFace size={40} mood="happy" /><span>Reunião salva em <b>Notas → Reuniões</b>. Achei isto nas anotações:</span></div>
        {done.acts.map((a, i) => <label key={i} className="ai-act"><input type="checkbox" checked={!!done.on[i]} onChange={e => setDone(d => d && ({ ...d, on: { ...d.on, [i]: e.target.checked } }))} /><span>{describe(data, a)}</span></label>)}
      </div>
      <div className="modal-f"><Btn variant="ghost" onClick={() => setOpen(false)} style={{ marginRight: 'auto' }}>Só a nota</Btn>
        <Btn variant="primary" onClick={() => { const ch = done.acts.filter((_, i) => done.on[i]); replaceAll(applyActions(data, ch)); play('pop'); toast(`${ch.length} ${ch.length === 1 ? 'item criado' : 'itens criados'} da reunião ✨`); setOpen(false) }}><Icon n="check" /> Criar selecionados</Btn></div></>}
    </motion.div>
  </motion.div>}</AnimatePresence>
}
