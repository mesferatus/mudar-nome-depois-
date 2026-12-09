import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useStore } from '../lib/store'
import { Btn, Card, Icon, Page } from '../components/ui'
import { KaiFace } from '../components/Kai'
import { addDays, fmt, iso, WD } from '../lib/date'
import { bestStreak, moodInsight, streak } from '../lib/wellbeing'
import { play } from '../lib/sound'
import { brl, catIcon, CATS, goalProgress, monthSpend, parseGasto } from '../lib/life'

const MOODS = [{ v: 1, e: '😣', l: 'Péssimo' }, { v: 2, e: '😕', l: 'Ruim' }, { v: 3, e: '😐', l: 'Ok' }, { v: 4, e: '🙂', l: 'Bem' }, { v: 5, e: '🤩', l: 'Ótimo' }] as const
const SUGG = [{ icon: '💧', name: 'Beber 2L de água' }, { icon: '📚', name: 'Estudar 30 min' }, { icon: '🧘', name: 'Pausa / respirar' }, { icon: '🏃', name: 'Exercício' }, { icon: '😴', name: 'Dormir antes das 23h' }, { icon: '📵', name: 'Almoço sem tela' }]
const nid = () => Math.random().toString(36).slice(2, 9)

/** Bem-estar: humor do dia (diário) e hábitos com sequência 🔥. */
export default function Wellbeing() {
  const { data, replaceAll, toast, setSettings } = useStore()
  const t = iso(new Date())
  const hoje = (data.diario ?? []).find(x => x.date === t)
  const [txt, setTxt] = useState(hoje?.text ?? '')
  const [novo, setNovo] = useState('')
  const habitos = (data.habitos ?? []).filter(h => !h.archived)
  const week = Array.from({ length: 7 }, (_, i) => iso(addDays(new Date(), i - 6)))
  const ins = moodInsight(data)
  const [gTxt, setGTxt] = useState('')
  const [mTxt, setMTxt] = useState('')
  const sp = monthSpend(data)
  const metas = (data.metas ?? []).filter(m => !m.done)
  const addGasto = () => {
    const g = parseGasto(gTxt); if (!g) { toast('Escreva com o valor, ex.: “35 mercado”'); return }
    replaceAll({ ...data, gastos: [...(data.gastos ?? []), { id: nid(), ...g, date: t }] }); setGTxt(''); play('coin')
    const lim = data.settings.limites?.[g.cat], usado = (sp.porCat.find(([c]) => c === g.cat)?.[1] ?? 0) + g.valor
    if (lim && usado > lim) toast(`⚠️ ${g.cat}: ${brl(usado)} de ${brl(lim)} — passou do limite do mês`)
    else if (lim && usado > lim * .8) toast(`👀 ${g.cat}: já usou ${Math.round(usado / lim * 100)}% do limite`)
    else toast(`${catIcon(g.cat)} ${brl(g.valor)} em ${g.cat}`)
  }
  const addMeta = () => {
    if (!mTxt.trim()) return
    const alvo = mTxt.match(/\b(\d+)\b/)?.[1]
    replaceAll({ ...data, metas: [...(data.metas ?? []), { id: nid(), title: mTxt.trim(), icon: '🎯', alvo: alvo ? +alvo : undefined, feito: 0, createdAt: new Date().toISOString() }] }); setMTxt(''); play('send')
  }
  const stepMeta = (id: string, k: number) => {
    const ms = (data.metas ?? []).map(m => m.id !== id ? m : { ...m, feito: Math.max(0, (m.feito ?? 0) + k) })
    const m = ms.find(x => x.id === id)!, done = goalProgress(data, m) >= 1
    replaceAll({ ...data, metas: done ? ms.map(x => x.id === id ? { ...x, done: true } : x) : ms })
    if (done) { play('fanfare'); toast(`🎯 Meta “${m.title}” batida! A Kai tá orgulhosa 💛`); window.dispatchEvent(new CustomEvent('kairotec:kai', { detail: 'loop' })) } else if (k > 0) play('pop')
  }

  const setMood = (mood: 1 | 2 | 3 | 4 | 5) => {
    const rest = (data.diario ?? []).filter(x => x.date !== t)
    replaceAll({ ...data, diario: [...rest, { date: t, mood, text: txt || undefined }] }); play('pop')
    toast(mood >= 4 ? 'Que bom! 💛' : mood <= 2 ? 'Abraço apertado da Kai 🤍 Pega leve hoje.' : 'Anotado ✍️')
  }
  const saveTxt = () => hoje && replaceAll({ ...data, diario: (data.diario ?? []).map(x => x.date === t ? { ...x, text: txt || undefined } : x) })
  const toggle = (id: string, day: string) => {
    const hs = (data.habitos ?? []).map(h => h.id !== id ? h : { ...h, days: h.days.includes(day) ? h.days.filter(x => x !== day) : [...h.days, day] })
    const h = hs.find(x => x.id === id)!, on = h.days.includes(day)
    replaceAll({ ...data, habitos: hs })
    if (on) { const s = streak(h.days); play(s > 0 && s % 7 === 0 ? 'fanfare' : 'pop'); navigator.vibrate?.(12); if (s > 1) toast(`${h.icon} ${s} dias seguidos! 🔥`) }
  }
  const add = (name: string, icon = '⭐') => { if (!name.trim()) return; replaceAll({ ...data, habitos: [...(data.habitos ?? []), { id: nid(), name: name.trim(), icon, days: [] }] }); setNovo(''); play('send') }

  return <Page>
    <div className="head"><div><h1>Bem-estar</h1><p>Humor, hábitos, metas e gastos. A Kai cruza tudo com a sua produtividade.</p></div></div>
    <div className="wb">
      <Card title={<span className="row" style={{ gap: 8 }}>Como você está hoje? <button className="btn sm ghost" onClick={() => window.dispatchEvent(new Event('kairotec:noite'))}>🌙 Rotina da noite</button></span>} sub={`${WD[new Date().getDay()]}, ${fmt(t)}`}>
        <div className="wb-moods">{MOODS.map(m => <motion.button key={m.v} className={`wb-mood ${hoje?.mood === m.v ? 'on' : ''}`} whileTap={{ scale: .85 }} whileHover={{ y: -3 }} onClick={() => setMood(m.v)}>
          <span>{m.e}</span><small>{m.l}</small></motion.button>)}</div>
        <AnimatePresence>{hoje && <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} style={{ overflow: 'hidden' }}>
          <textarea className="input" rows={2} placeholder="Uma frase sobre o seu dia (opcional)…" value={txt} onChange={e => setTxt(e.target.value)} onBlur={saveTxt} style={{ width: '100%', marginTop: 10 }} />
        </motion.div>}</AnimatePresence>
        <div className="wb-week">{week.map(ds => { const x = (data.diario ?? []).find(y => y.date === ds); return <div key={ds} title={x?.text}><span>{x ? MOODS[x.mood - 1].e : '·'}</span><small>{WD[new Date(ds + 'T12:00').getDay()].slice(0, 3)}</small></div> })}</div>
      </Card>

      <Card title="Hábitos" sub={habitos.length ? `${habitos.filter(h => h.days.includes(t)).length}/${habitos.length} hoje` : ''}>
        {!habitos.length && <div className="wb-empty"><KaiFace size={44} mood="happy" /><span className="muted">Escolha um hábito para começar — a Kai comemora cada sequência 🔥</span></div>}
        <div className="wb-habits">{habitos.map(h => { const s = streak(h.days), done = h.days.includes(t)
          return <motion.div key={h.id} layout className={`wb-h ${done ? 'done' : ''}`}>
            <motion.button className="wb-check" whileTap={{ scale: .8 }} onClick={() => toggle(h.id, t)} aria-label={done ? 'Desmarcar' : 'Feito hoje'}>{done ? '✓' : h.icon}</motion.button>
            <div className="wb-hn"><b>{h.name}</b><small className="muted">{s ? `🔥 ${s} ${s === 1 ? 'dia' : 'dias'} seguidos` : 'comece hoje!'} · recorde {bestStreak(h.days)}</small></div>
            <div className="wb-dots">{week.map(ds => <button key={ds} className={h.days.includes(ds) ? 'on' : ''} onClick={() => toggle(h.id, ds)} title={fmt(ds)} />)}</div>
            <button className="btn ghost icon sm" title="Arquivar" onClick={() => replaceAll({ ...data, habitos: (data.habitos ?? []).map(x => x.id === h.id ? { ...x, archived: true } : x) })}><Icon n="x" s={13} /></button>
          </motion.div> })}</div>
        <div className="row" style={{ gap: 6, marginTop: 10 }}><input className="input" placeholder="Novo hábito…" value={novo} onChange={e => setNovo(e.target.value)} onKeyDown={e => e.key === 'Enter' && add(novo)} style={{ flex: 1 }} /><Btn variant="sm" onClick={() => add(novo)} disabled={!novo.trim()}><Icon n="plus" s={14} /></Btn></div>
        {habitos.length < 3 && <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>{SUGG.filter(s => !habitos.some(h => h.name === s.name)).slice(0, 4).map(s => <button key={s.name} className="chip" onClick={() => add(s.name, s.icon)}>{s.icon} {s.name}</button>)}</div>}
      </Card>

      <Card title="O que a Kai percebeu" sub="humor × entregas">
        {!ins ? <div className="muted" style={{ fontSize: 13.5 }}>Registre o humor por pelo menos 5 dias e eu te conto como ele se relaciona com as suas entregas 💛 ({(data.diario ?? []).length}/5)</div> :
          <div className="wb-ins"><KaiFace size={48} mood="happy" /><div>
            <div>Humor médio: <b>{MOODS[Math.round(ins.mediaHumor) - 1].e} {ins.mediaHumor.toFixed(1)}</b> em {ins.dias} dias.</div>
            {ins.nBons > 0 && ins.nRuins > 0 && <div>Nos dias bons você concluiu <b>{ins.tarefasBons.toFixed(1)}</b> tarefas; nos difíceis, <b>{ins.tarefasRuins.toFixed(1)}</b>. {ins.tarefasBons > ins.tarefasRuins ? 'Cuidar de você rende! 🌱' : 'Mesmo nos dias difíceis você entrega — orgulho! 💪'}</div>}
          </div></div>}
      </Card>

      <Card title="Metas" sub={metas.length ? `${metas.length} em andamento` : ''}>
        {!metas.length && <div className="muted" style={{ fontSize: 13.5 }}>Uma meta grande, como “ler 4 livros” ou “entregar o painel de OTIF”. Ligue a um projeto e o progresso anda sozinho 🎯</div>}
        <div className="wb-goals">{metas.map(m => { const pr = goalProgress(data, m)
          return <div key={m.id} className="wb-goal">
            <div className="row" style={{ gap: 8 }}><span>{m.icon}</span><b style={{ flex: 1 }}>{m.title}</b><small className="muted">{Math.round(pr * 100)}%</small></div>
            <div className="wb-bar"><motion.i initial={{ width: 0 }} animate={{ width: `${pr * 100}%` }} transition={{ type: 'spring', stiffness: 80, damping: 16 }} /></div>
            <div className="row" style={{ gap: 6 }}>
              {m.projectId ? <small className="muted">pelo projeto {data.projects.find(p => p.id === m.projectId)?.name}</small> : <>
                <button className="btn sm ghost" onClick={() => stepMeta(m.id, -1)} aria-label="Menos um">−</button><small className="muted">{m.feito ?? 0}{m.alvo ? ` de ${m.alvo}` : ''}</small><button className="btn sm" onClick={() => stepMeta(m.id, 1)} aria-label="Mais um">+1</button></>}
              <select className="input sm" value={m.projectId ?? ''} onChange={e => replaceAll({ ...data, metas: (data.metas ?? []).map(x => x.id === m.id ? { ...x, projectId: e.target.value || undefined } : x) })} style={{ marginLeft: 'auto', maxWidth: 140 }} aria-label="Ligar a projeto">
                <option value="">Contar à mão</option>{data.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
              <button className="btn ghost icon sm" title="Arquivar" onClick={() => replaceAll({ ...data, metas: (data.metas ?? []).map(x => x.id === m.id ? { ...x, done: true } : x) })}><Icon n="x" s={13} /></button>
            </div>
          </div> })}</div>
        <div className="row" style={{ gap: 6, marginTop: 10 }}><input className="input" placeholder="Nova meta… (ex.: ler 4 livros)" value={mTxt} onChange={e => setMTxt(e.target.value)} onKeyDown={e => e.key === 'Enter' && addMeta()} style={{ flex: 1 }} /><Btn variant="sm" onClick={addMeta} disabled={!mTxt.trim()}><Icon n="plus" s={14} /></Btn></div>
      </Card>

      <Card title="Gastos do mês" sub={sp.total ? brl(sp.total) : ''}>
        <div className="row" style={{ gap: 6 }}><input className="input" placeholder="Ex.: 35 mercado · uber 22,50" value={gTxt} onChange={e => setGTxt(e.target.value)} onKeyDown={e => e.key === 'Enter' && addGasto()} style={{ flex: 1 }} /><Btn variant="sm" onClick={addGasto} disabled={!gTxt.trim()}><Icon n="plus" s={14} /></Btn></div>
        {!sp.total ? <div className="muted" style={{ fontSize: 13.5, marginTop: 10 }}>Anote aqui ou fale pra Kai: “gastei 30 no mercado”. Ela separa por categoria sozinha 💸</div> : <>
          <div className="wb-spend">{sp.porCat.map(([c, v]) => { const lim = data.settings.limites?.[c], over = lim && v > lim
            return <div key={c} className={`wb-sp ${over ? 'over' : ''}`}><span>{catIcon(c)} {c}</span><div className="wb-bar" title={lim ? `${Math.round(v / lim * 100)}% do limite` : ''}><motion.i style={{ background: over ? 'var(--bad)' : CATS[c]?.cor }} initial={{ width: 0 }} animate={{ width: `${Math.min(100, lim ? v / lim * 100 : v / sp.total * 100)}%` }} /></div>
              <button className="wb-lim" title="Definir limite do mês" onClick={() => { const x = prompt(`Limite mensal para ${c} (R$). Deixe vazio para tirar.`, lim ? String(lim) : ''); if (x === null) return; const n = +x.replace(',', '.'); const limites = { ...data.settings.limites }; if (n > 0) limites[c] = n; else delete limites[c]; setSettings({ limites }) }}><b>{brl(v)}</b>{lim ? <small> / {brl(lim)}</small> : <small> · limite?</small>}</button></div> })}</div>
          <div className="wb-glist">{sp.xs.slice(0, 6).map(g => <div key={g.id} className="list-row"><span>{catIcon(g.cat)}</span><span style={{ flex: 1 }}>{g.desc} <small className="muted">· {fmt(g.date)}</small></span><b>{brl(g.valor)}</b>
            <button className="btn ghost icon sm" title="Apagar" onClick={() => replaceAll({ ...data, gastos: (data.gastos ?? []).filter(x => x.id !== g.id), apagados: [{ id: g.id, at: new Date().toISOString() }, ...(data.apagados ?? [])] })}><Icon n="x" s={12} /></button></div>)}</div></>}
      </Card>
    </div>
  </Page>
}
