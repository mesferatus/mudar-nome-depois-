import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useStore } from '../lib/store'
import { Btn, Card, Icon, Page, spring } from '../components/ui'
import { KaiFace } from '../components/Kai'
import { applyActions, describe, type Action } from '../lib/ai'
import { organize } from '../lib/kai'
import { listen, voiceSupported } from '../lib/voice'

/** Caixa de ideias: fale ou escreva tudo o que está pensando — a Kai separa em tarefas, eventos, feitos e ideias. */
export default function Ideas() {
  const { data, replaceAll, toast } = useStore()
  const [text, setText] = useState(() => { try { return localStorage.getItem('kairotec:ideias-rascunho') ?? '' } catch { return '' } })
  const [interim, setInterim] = useState('')
  const [rec, setRec] = useState(false)
  const [plan, setPlan] = useState<{ acoes: Action[]; resumo: string } | null>(null)
  const [on, setOn] = useState<Record<number, boolean>>({})
  const stop = useRef<(() => void) | null>(null)
  useEffect(() => { try { localStorage.setItem('kairotec:ideias-rascunho', text) } catch { /* ignore */ } }, [text])
  useEffect(() => () => stop.current?.(), [])

  const toggleMic = () => {
    if (rec) { stop.current?.(); return }
    if (!voiceSupported()) { toast('Aqui o ditado do navegador não existe — use o 🎤 do teclado do celular'); return }
    setRec(true); navigator.vibrate?.(10)
    stop.current = listen((fin, inter) => { if (fin) setText(t => (t ? t.replace(/\s*$/, '') + ' ' : '') + fin.trim() + '.'); setInterim(inter) },
      err => { setRec(false); setInterim(''); stop.current = null; if (err === 'permissao') toast('Libere o microfone para o Kairotec'); else if (err && err !== 'sem-suporte') toast('O ditado parou — toque de novo') })
  }
  const run = () => { stop.current?.(); const r = organize(data, text); setPlan(r); setOn(Object.fromEntries(r.acoes.map((_, i) => [i, true]))) }
  const apply = () => {
    if (!plan) return
    const chosen = plan.acoes.filter((_, i) => on[i]); if (!chosen.length) return
    replaceAll({ ...applyActions(data, chosen), settings: { ...data.settings, kaiXp: (data.settings.kaiXp ?? 0) + 3 } })
    toast(`${chosen.length} ${chosen.length === 1 ? 'item organizado' : 'itens organizados'} ✨ · Ctrl+Z desfaz`); navigator.vibrate?.(15)
    setPlan(null); setText('')
  }

  return <Page>
    <div className="head"><div><h1>Ideias</h1><p>Despeje tudo o que está na sua cabeça — falando ou escrevendo. A Kai separa o que é tarefa, compromisso, o que você já fez e o que é só ideia.</p></div></div>
    <div className="ideas">
      <Card className="ideas-box">
        <div className="ideas-in">
          <textarea className="input" value={text + (interim ? ` ${interim}` : '')} onChange={e => { setText(e.target.value); setPlan(null) }} readOnly={rec}
            placeholder={'Ex.: hoje terminei o dashboard de inbound. Preciso mandar o relatório pro gestor sexta. Reunião com o fornecedor amanhã 14h. Ideia: usar curva ABC no estoque…'} />
          <AnimatePresence>{rec && <motion.div className="ideas-rec" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <KaiFace size={34} mood="wow" /><span>Ouvindo…</span>{[0, 1, 2, 3, 4].map(i => <motion.i key={i} animate={{ scaleY: [.4, 1.4, .6, 1.1, .4] }} transition={{ repeat: Infinity, duration: .9, delay: i * .1 }} />)}
          </motion.div>}</AnimatePresence>
        </div>
        <div className="row wrap ideas-bar">
          <motion.button className={`mic ${rec ? 'on' : ''}`} whileTap={{ scale: .9 }} onClick={toggleMic} aria-label={rec ? 'Parar de ouvir' : 'Falar'}>
            {rec && <motion.span className="mic-ring" animate={{ scale: [1, 1.6], opacity: [.5, 0] }} transition={{ repeat: Infinity, duration: 1.2 }} />}<Icon n="mic" s={22} /></motion.button>
          <span className="muted" style={{ fontSize: 12.5, flex: 1 }}>{rec ? 'Fale à vontade. Toque de novo para parar.' : 'Toque no microfone para falar, ou escreva.'}</span>
          <Btn variant="primary" disabled={!text.trim()} onClick={run}><Icon n="spark" s={16} /> Organizar com a Kai</Btn>
        </div>
      </Card>

      <AnimatePresence>{plan && <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={spring}>
        <Card title="A Kai organizou assim" sub={plan.resumo}>
          {!plan.acoes.length ? <div className="muted">Não achei tarefas, compromissos ou ideias. Tente escrever um pouco mais.</div> : <>
            <div className="ideas-plan">{plan.acoes.map((a, i) => <motion.label key={i} className={`ai-act kind-${a.tipo}`} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * .04 }}>
              <input type="checkbox" checked={!!on[i]} onChange={e => setOn(o => ({ ...o, [i]: e.target.checked }))} />
              <span className="kind">{a.tipo === 'concluir' || a.tipo === 'registrar_feito' ? '✓ feito' : a.tipo === 'criar_evento' ? '🗓 evento' : a.tipo === 'criar_nota' ? '💡 ideias' : '☐ tarefa'}</span>
              <span>{describe(data, a)}</span></motion.label>)}</div>
            <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}><Btn variant="ghost" onClick={() => setPlan(null)}>Editar texto</Btn><Btn variant="primary" onClick={apply}><Icon n="check" s={16} /> Aplicar</Btn></div>
          </>}
        </Card>
      </motion.div>}</AnimatePresence>
    </div>
  </Page>
}
