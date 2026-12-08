import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useStore } from '../lib/store'
import { Btn, Card, Icon, Page, Seg, spring } from '../components/ui'
import { applyActions, copilotPrompt, describe, parseReply, PRESETS, type Action } from '../lib/ai'
import { INTENTS, kai, norm, runIntent, type KaiReply } from '../lib/kai'

type Engine = 'kai' | 'copilot'
type Msg = { role: 'user' | 'assistant'; content: string; acoes?: Action[]; applied?: boolean; sugestoes?: KaiReply['sugestoes']; pergunta?: string }
const store = { get: (k: string) => { try { return localStorage.getItem(k) ?? '' } catch { return '' } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* ignore */ } } }

async function copyText(t: string) {
  try { await navigator.clipboard.writeText(t); return true } catch { /* tenta o jeito antigo */ }
  try { const a = document.createElement('textarea'); a.value = t; a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.select(); const ok = document.execCommand('copy'); a.remove(); return ok } catch { return false }
}

const KAI_CHIPS = ['O que tenho hoje?', 'Por onde eu começo?', 'O que está atrasado?', 'Planeja minha semana', 'Resumo pro gestor', 'Como estou indo?']

/** Assistente: Kai (regras, instantânea, funciona em qualquer aparelho) ou Copilot da empresa (conversa livre). */
export default function Assistant() {
  const { data, replaceAll, setSettings, toast } = useStore()
  const [engine, setEngine] = useState<Engine>(() => store.get('kairotec:ai-engine') === 'copilot' ? 'copilot' : 'kai')
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [input, setInput] = useState('')
  const [typing, setTyping] = useState(false)
  const [pending, setPending] = useState<{ pedido: string; notas: boolean } | null>(null)
  const [promptTxt, setPromptTxt] = useState('')
  const [paste, setPaste] = useState('')
  const [checked, setChecked] = useState<Record<string, boolean>>({})
  const end = useRef<HTMLDivElement>(null)
  const taught = data.settings.kai ?? []

  useEffect(() => { store.set('kairotec:ai-engine', engine) }, [engine])
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [msgs, typing])

  const push = (m: Msg) => setMsgs(all => { if (m.acoes?.length) setChecked(c => ({ ...c, ...Object.fromEntries(m.acoes!.map((_, i) => [`${all.length}:${i}`, true])) })); return [...all, m] })
  const answer = (r: KaiReply, pergunta: string) => {
    if (r.tema) setSettings({ theme: r.tema })
    setTyping(true)
    setTimeout(() => { setTyping(false); push({ role: 'assistant', content: r.texto, acoes: r.acoes, sugestoes: r.sugestoes, pergunta }) }, 280)
  }

  const ask = async (pedido: string, notas = false) => {
    if (!pedido.trim()) return
    setInput('')
    push({ role: 'user', content: pedido })
    if (engine === 'kai') return answer(kai(data, pedido, taught), pedido)
    const txt = copilotPrompt(data, pedido, notas); setPromptTxt(txt)
    const ok = await copyText(txt)
    setPending({ pedido, notas }); toast(ok ? 'Pergunta copiada · cole no Copilot' : 'Toque em "Copiar pergunta" e cole no Copilot')
  }
  const teach = (mi: number, intent: string) => {
    const m = msgs[mi]; if (!m.pergunta) return
    setSettings({ kai: [...taught.filter(t => t.frase !== norm(m.pergunta!)), { frase: norm(m.pergunta), intent }] })
    setMsgs(all => all.map((x, i) => i === mi ? { ...x, sugestoes: undefined, content: 'Anotado! 📝 Da próxima vez eu entendo.' } : x))
    answer(runIntent(intent, data, m.pergunta), m.pergunta)
  }
  const readPaste = () => {
    const r = parseReply(paste)
    push({ role: 'assistant', content: r.resposta || 'Não entendi a resposta — confira se o Copilot respondeu com o JSON.', acoes: r.acoes })
    setPaste(''); setPending(null)
  }
  const apply = (mi: number) => {
    const m = msgs[mi]; if (!m.acoes) return
    const chosen = m.acoes.filter((_, i) => checked[`${mi}:${i}`] !== false)
    if (!chosen.length) return
    replaceAll(applyActions(data, chosen))
    setMsgs(all => all.map((x, i) => i === mi ? { ...x, applied: true } : x))
    navigator.vibrate?.(15)
    toast(`${chosen.length} ${chosen.length === 1 ? 'ação aplicada' : 'ações aplicadas'} ✨ · Ctrl+Z desfaz`)
  }

  const chips = engine === 'kai' ? KAI_CHIPS.map(l => ({ l, p: l })) : PRESETS
  return <Page>
    <div className="head"><div><h1>{engine === 'kai' ? 'Kai' : 'Assistente'}</h1><p>{engine === 'kai' ? 'Sua assistente de bolso: entende pedidos do dia a dia, sem internet e na hora.' : 'Conversa livre usando o Copilot da sua empresa.'}</p></div><div className="sp" />
      <Seg value={engine} onChange={setEngine} options={[{ v: 'kai' as Engine, l: '🌙 Kai' }, { v: 'copilot' as Engine, l: '🪟 Copilot' }]} /></div>
    <div className="ai">
      <div className="ai-chat card">
        <div className="ai-msgs scroll">
          {!msgs.length && <div className="ai-hello">
            <motion.div className="ai-orb" animate={{ y: [0, -6, 0], rotate: [0, -6, 6, 0] }} transition={{ repeat: Infinity, duration: 3.2 }}>{engine === 'kai' ? '🌙' : '✨'}</motion.div>
            <b>{engine === 'kai' ? `Oi${data.settings.userName ? `, ${data.settings.userName.split(' ')[0]}` : ''}! Eu sou a Kai.` : 'Como posso ajudar hoje?'}</b>
            <span className="muted">{engine === 'kai' ? 'Toque num atalho ou escreva do seu jeito.' : 'Escolha um atalho ou escreva do seu jeito.'}</span>
            <div className="ai-presets">{chips.map((p, i) => <motion.button key={p.l} className="chip" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .05 + i * .04 }} whileHover={{ y: -2 }} whileTap={{ scale: .95 }} onClick={() => ask(p.p, 'notas' in p && !!p.notas)}>{p.l}</motion.button>)}</div>
          </div>}
          <AnimatePresence initial={false}>{msgs.map((m, mi) => <motion.div key={mi} className={`ai-msg ${m.role}`} initial={{ opacity: 0, y: 8, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={spring}>
            <div className="ai-bubble">{m.content}</div>
            {!!m.sugestoes?.length && <div className="ai-teach">{m.sugestoes.map(s => <motion.button key={s.id} className="chip" whileTap={{ scale: .95 }} onClick={() => teach(mi, s.id)}>{s.label}</motion.button>)}</div>}
            {!!m.acoes?.length && <div className={`ai-acts ${m.applied ? 'done' : ''}`}>
              {m.acoes.map((a, i) => <label key={i} className="ai-act"><input type="checkbox" disabled={m.applied} checked={checked[`${mi}:${i}`] !== false} onChange={e => setChecked(c => ({ ...c, [`${mi}:${i}`]: e.target.checked }))} /><span>{describe(data, a)}</span></label>)}
              {m.applied ? <div className="muted" style={{ fontSize: 12 }}>✓ Feito · Ctrl+Z para desfazer</div> : <Btn variant="sm primary" onClick={() => apply(mi)}><Icon n="check" s={14} /> {m.acoes.length === 1 ? 'Sim, pode fazer' : 'Fazer as selecionadas'}</Btn>}
            </div>}
          </motion.div>)}</AnimatePresence>
          {typing && <div className="ai-msg assistant"><div className="ai-bubble ai-typing"><i /><i /><i /></div></div>}
          {pending && <motion.div className="ai-paste" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
            <div className="row wrap" style={{ gap: 8, marginBottom: 8 }}><Btn variant="sm" onClick={async () => toast(await copyText(promptTxt) ? 'Copiada ✓' : 'Não deu para copiar')}>📋 Copiar pergunta</Btn>
              <a className="btn sm primary" href="https://m365.cloud.microsoft/chat" target="_blank" rel="noreferrer">Abrir Copilot ↗</a></div>
            <b>1.</b> Cole a pergunta no Copilot e envie.<br /><b>2.</b> Copie a resposta inteira do Copilot e cole aqui:
            <textarea className="input" rows={4} value={paste} onChange={e => setPaste(e.target.value)} placeholder='{"resposta": "...", "acoes": [...]}' />
            <div className="row" style={{ justifyContent: 'flex-end' }}><Btn variant="sm ghost" onClick={() => setPending(null)}>Cancelar</Btn><Btn variant="sm primary" disabled={!paste.trim()} onClick={readPaste}>Ler resposta</Btn></div>
          </motion.div>}
          <div ref={end} />
        </div>
        <form className="ai-input" onSubmit={e => { e.preventDefault(); ask(input) }}>
          <input className="input" placeholder={engine === 'kai' ? 'Ex.: cria tarefa revisar OTIF sexta' : 'Ex.: reorganiza minha sexta'} value={input} onChange={e => setInput(e.target.value)} />
          <Btn variant="primary" disabled={!input.trim()}>Enviar</Btn>
        </form>
      </div>

      <div className="ai-side">
        {engine === 'kai' ? <Card title="Como a Kai funciona" sub="regras, sem download">
          <div className="ai-steps"><p className="muted">A Kai é uma IA de regras: reconhece o que você pediu pelas palavras (“adia”, “cria”, “atrasado”…), entende datas e nomes de tarefas e propõe a ação. Nada muda sem você confirmar.</p>
            <p className="muted">Não entendeu? Ela mostra opções — escolha uma e ela <b>aprende a frase</b>.</p>
            <details><summary className="muted" style={{ cursor: 'pointer' }}>Tudo o que ela sabe fazer</summary><ul className="muted" style={{ fontSize: 13, paddingLeft: 18 }}>{INTENTS.filter(i => !['oi', 'valeu'].includes(i.id)).map(i => <li key={i.id}>{i.label}: “{i.exemplo}”</li>)}</ul></details>
          </div>
        </Card> : <Card title="Copilot da empresa" sub="sem custo">
          <div className="ai-steps"><p className="muted">O Kairotec prepara a pergunta com o contexto das suas tarefas e agenda; você cola no Copilot e cola a resposta de volta.</p></div>
        </Card>}
        {engine === 'kai' && <Card title="O que a Kai aprendeu" sub={taught.length ? `${taught.length} ${taught.length === 1 ? 'frase' : 'frases'}` : ''}>
          {!taught.length ? <div className="muted" style={{ fontSize: 13 }}>Nada ainda. Quando ela não entender algo e você escolher o que quis dizer, a frase aparece aqui.</div> :
            <div className="ai-learned">{taught.map(t => <div key={t.frase} className="list-row"><span style={{ flex: 1 }}>“{t.frase}” → <b>{INTENTS.find(i => i.id === t.intent)?.label}</b></span>
              <button className="btn ghost icon sm" title="Esquecer" onClick={() => setSettings({ kai: taught.filter(x => x.frase !== t.frase) })}><Icon n="x" s={14} /></button></div>)}</div>}
        </Card>}
      </div>
    </div>
  </Page>
}
