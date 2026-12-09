import { Fragment, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { StoreProvider, useStore } from './lib/store'
import { EditorsProvider, useEditors } from './components/editors'
import { Icon, Modal, spring, useIsMobile } from './components/ui'
import { Logo } from './components/Logo'
import { KaiBuddy, kaiDo } from './components/Kai'
import { ImportSheet } from './components/ImportSheet'
import { Meeting } from './components/Meeting'
import { makeBackup } from './lib/backup'
import { updateWidget } from './lib/widget'
import { monthlyReport, prevMonthKey, monthKey } from './lib/monthly'
import { achievements, OUTFITS } from './lib/wellbeing'
import { season, weeklyReview } from './lib/life'
import { updateShared } from './lib/sharelist'
import { msConnected, msPullExcel, msSyncCalendar, msUploadExcel } from './lib/msgraph'
import { PullRefresh } from './components/PullRefresh'
import { Tour } from './components/Tour'
import { APK_URL, apkUpdateAvailable, onBackButton, takeShared, takeShortcut } from './lib/native'
import { play, setSoundOn } from './lib/sound'
import { morningBrief } from './lib/extras'
import { speak } from './lib/speech'
import { Lock } from './components/Lock'
import { Evening } from './components/Evening'
import { requestNote } from './lib/nav'
import { applyPairCode, pullSync } from './lib/cloudsync'
import { syncOutlook, syncIcsUrl } from './lib/integrations'
import { Onboarding } from './components/Onboarding'
import { FocusTimer } from './components/FocusTimer'
import { useReminders, useKaiReminders, notify, listenNotifActions } from './lib/reminders'
import Dashboard from './views/Dashboard'
import Calendar from './views/Calendar'
import Board from './views/Board'
import Notes from './views/Notes'
import Routines from './views/Routines'
import Insights from './views/Insights'
import Assistant from './views/Assistant'
import Ideas from './views/Ideas'
import Wellbeing from './views/Wellbeing'
import Settings, { THEMES } from './views/Settings'

const NAV = [
  { id: 'inicio', l: 'Início', i: 'home', k: '1', C: Dashboard, mob: true },
  { id: 'calendario', l: 'Calendário', i: 'cal', k: '2', C: Calendar, mob: true },
  { id: 'entregas', l: 'Entregas', i: 'board', k: '3', C: Board, mob: true },
  { id: 'notas', l: 'Notas', i: 'note', k: '4', C: Notes, mob: true },
  { id: 'assistente', l: 'Kai', i: 'spark', k: '5', C: Assistant, mob: false },
  { id: 'ideias', l: 'Ideias', i: 'bulb', k: '6', C: Ideas, mob: false },
  { id: 'bemestar', l: 'Bem-estar', i: 'heart', k: '0', C: Wellbeing, mob: false },
  { id: 'insights', l: 'Insights', i: 'chart', k: '7', C: Insights, mob: false },
  { id: 'rotinas', l: 'Rotinas', i: 'bolt', k: '8', C: Routines, mob: false },
  { id: 'ajustes', l: 'Ajustes', i: 'gear', k: '9', C: Settings, mob: false },
]
const fold = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const LEGACY: Record<string, string> = { painel: 'inicio', planner: 'calendario', agenda: 'calendario' }

function Palette({ open, close, go }: { open: boolean; close: () => void; go: (v: string) => void }) {
  const { data, setSettings, upsertNote } = useStore(); const { editTask, editEvent, quick } = useEditors()
  const [q, setQ] = useState(''), [i, setI] = useState(0)
  // índice montado UMA vez por mudança nos dados (não a cada tecla); busca sem acento e também dentro das notas
  const index = useMemo(() => {
    const base = [
      { l: 'Nova tarefa', h: 'ação', run: () => quick({ kind: 'task' }) },
      { l: 'Novo evento', h: 'ação', run: () => quick({ kind: 'event' }) },
      { l: 'Nova nota', h: 'ação', run: () => quick({ kind: 'note' }) },
      { l: 'Começar reunião (pauta, cronômetro, anotações)', h: 'ação', run: () => window.dispatchEvent(new Event('kairotec:meeting')) },
      { l: 'Gerar relatório do mês (até agora)', h: 'ação', run: () => { const r = monthlyReport(data, monthKey(new Date())); upsertNote({ title: r.title + ' (parcial)', icon: '📈', folder: 'Relatórios', body: r.body, tags: ['relatorio'] }); go('notas') } },
      { l: 'Importar planilha (Excel / CSV / Power BI)', h: 'ação', run: () => window.dispatchEvent(new Event('kairotec:import')) },
      { l: 'Recolher / expandir o menu', h: 'Ctrl+B', run: () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', ctrlKey: true })) },
      { l: 'Próxima aba', h: ']', run: () => window.dispatchEvent(new KeyboardEvent('keydown', { key: ']' })) },
      { l: 'Aba anterior', h: '[', run: () => window.dispatchEvent(new KeyboardEvent('keydown', { key: '[' })) },
      ...NAV.map(n => ({ l: `Ir para ${n.l}`, h: `Alt+${n.k}`, run: () => go(n.id) })),
      ...THEMES.map(t => ({ l: `Tema: ${t.name}`, h: 'tema', run: () => setSettings({ theme: t.id }) })),
      ...data.tasks.map(t => ({ l: t.title, h: 'tarefa', run: () => editTask(t) })),
      ...data.events.map(e => ({ l: e.title, h: `evento ${e.date.slice(5).split('-').reverse().join('/')}`, run: () => editEvent(e) })),
      ...data.notes.filter(n => !n.trashed).map(n => ({ l: `${n.icon ?? '📄'} ${n.title}`, h: 'página', body: fold(n.body.slice(0, 4000)), run: () => { requestNote(n.id); go('notas') } })),
    ] as { l: string; h: string; body?: string; run: () => void }[]
    return base.map(o => ({ ...o, k: fold(o.l) }))
  }, [data, editTask, editEvent, quick, go, setSettings, upsertNote])
  const dq = useDeferredValue(q)
  const opts = useMemo(() => {
    const s = fold(dq.trim()); if (!s) return index.slice(0, 9)
    const out: (typeof index[number] & { score: number })[] = []
    for (const o of index) {
      const at = o.k.indexOf(s)
      const score = at === 0 ? 3 : at > 0 ? (o.k[at - 1] === ' ' ? 2 : 1) : o.body?.includes(s) ? .5 : 0
      if (score) { out.push({ ...o, score, h: score === .5 ? `${o.h} · no texto` : o.h }); if (out.length > 200) break }
    }
    return out.sort((a, b) => b.score - a.score).slice(0, 9)
  }, [dq, index])
  useEffect(() => { if (open) { setQ(''); setI(0) } }, [open])
  const pick = (k: number) => { opts[k]?.run(); close() }
  return <AnimatePresence>{open && <motion.div className="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={close}>
    <motion.div className="modal pal" initial={{ opacity: 0, scale: .96, y: -8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: .98 }} transition={spring} onMouseDown={e => e.stopPropagation()}>
      <input autoFocus placeholder="Buscar ou executar…" value={q} onChange={e => { setQ(e.target.value); setI(0) }}
        onKeyDown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); setI(x => Math.min(x + 1, opts.length - 1)) } if (e.key === 'ArrowUp') { e.preventDefault(); setI(x => Math.max(x - 1, 0)) } if (e.key === 'Enter') pick(i); if (e.key === 'Escape') close() }} />
      <div style={{ padding: '6px 0 8px' }}>{opts.map((o, k) => <div key={k} className={`opt ${k === i ? 'on' : ''}`} onMouseEnter={() => setI(k)} onClick={() => pick(k)}>{o.l}<small>{o.h}</small></div>)}
        {!opts.length && <div className="opt muted">Nada encontrado</div>}</div>
    </motion.div></motion.div>}</AnimatePresence>
}

function Shell() {
  const { data, sync, toasts, undo, redo } = useStore(); const { quick } = useEditors()
  const [view, setView] = useState(() => { let v = 'inicio'; try { v = localStorage.getItem('kairotec:view') ?? 'inicio' } catch { /* ignore */ } return LEGACY[v] ?? (NAV.some(n => n.id === v) ? v : 'inicio') })
  const [pal, setPal] = useState(false)
  useReminders(data)
  const { toast, replaceAll, setSettings } = useStore()
  const live = useRef(data); live.current = data
  const [locked, setLocked] = useState(() => !!data.settings.pinHash)
  // trava de novo depois de 5 min em segundo plano
  useEffect(() => { let hid = 0; const v = () => { if (document.hidden) hid = Date.now(); else if (live.current.settings.pinHash && hid && Date.now() - hid > 5 * 60000) setLocked(true) }
    document.addEventListener('visibilitychange', v); return () => document.removeEventListener('visibilitychange', v) }, [])
  // texto compartilhado de outro app vai direto para a Kai
  useEffect(() => {
    const go = () => takeShared().then(t => { if (!t) return; try { localStorage.setItem('kairotec:kai-draft', t.slice(0, 600)) } catch { /* ignore */ } setView(v => v === 'assistente' ? 'inicio' : v); setTimeout(() => setView('assistente'), 30); toast('📥 Recebi o texto — confira e envie para a Kai') })
    const atalho = () => takeShortcut().then(a => { if (!a) return; if (a === 'nova') quick(); else setView(a === 'agenda' ? 'calendario' : 'assistente') })
    go(); atalho(); const v = () => { if (!document.hidden) { go(); atalho() } }
    document.addEventListener('visibilitychange', v); return () => document.removeEventListener('visibilitychange', v)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // resumo da manhã: uma vez por dia, mostra (e fala, se a voz estiver ligada)
  useEffect(() => {
    if (locked) return
    const t = setTimeout(() => { const d = live.current, hoje = new Date().toISOString().slice(0, 10)
      if (!d.settings.onboarded || d.settings.briefDia === hoje) return
      const txt = morningBrief(d); setSettings({ briefDia: hoje }); toast('☀️ ' + txt)
      if (d.settings.kaiVoz && d.settings.kaiVoz !== 'off') speak(txt, d.settings.kaiVoz, d.settings.kaiVozId) }, 2500)
    return () => clearTimeout(t)
  }, [locked]) // eslint-disable-line react-hooks/exhaustive-deps
  // conectar pelo QR/link do outro aparelho (#conectar=KT1…)
  useEffect(() => {
    const m = location.hash.match(/conectar=(KT1\.[\w-]+)/)
    if (!m) return
    history.replaceState(null, '', location.pathname + location.search)
    if (!applyPairCode(m[1])) { toast('Código de conexão inválido'); return }
    pullSync(live.current).then(d => { if (d) replaceAll(d); toast('Celular conectado ✨ seus dados chegaram') }).catch(() => toast('Conectado, mas não consegui buscar os dados agora'))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // Outlook (a cada 15 min) e link .ics (a cada 30 min), sozinhos
  useEffect(() => {
    const outlook = () => { if (live.current.settings.outlookAuto) syncOutlook(live.current).then(r => { if (r.data) replaceAll(r.data) }) }
    const ics = () => {
      const u = live.current.settings.icsUrl; if (u) syncIcsUrl(live.current, u).then(r => { if (r.data) replaceAll(r.data) })
      const g = live.current.settings.googleIcs; if (g) setTimeout(() => syncIcsUrl(live.current, g, 'google').then(r => { if (r.data) replaceAll(r.data) }), 3000)
    }
    const t1 = setTimeout(() => { outlook(); ics() }, 4000)
    const i1 = setInterval(outlook, 15 * 60000), i2 = setInterval(ics, 30 * 60000)
    return () => { clearTimeout(t1); clearInterval(i1); clearInterval(i2) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // app de desktop: barra de título na cor do tema e atalho global
  useEffect(() => {
    const desk = window.kairotecDesktop; if (!desk) return
    document.documentElement.classList.add('desk')
    desk.onQuick(() => quick())
    desk.onGo?.(v => setView(v))
    desk.onMini?.(m => document.documentElement.classList.toggle('mini', m))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    const desk = window.kairotecDesktop; if (!desk) return
    requestAnimationFrame(() => { const cs = getComputedStyle(document.documentElement); desk.prefs({ bg: cs.getPropertyValue('--panel').trim(), fg: cs.getPropertyValue('--text').trim() }) })
  }, [data.settings.theme])
  useEffect(() => {
    const h = () => toast('Nova versão do Kairotec ✨', { label: 'Atualizar', run: () => location.reload() })
    window.kairotecDesktop?.onUpdateReady(v => toast(`Kairotec ${v} pronto ✨`, { label: 'Reiniciar e atualizar', run: () => window.kairotecDesktop!.restart() }))
    window.addEventListener('kairotec:update', h); return () => window.removeEventListener('kairotec:update', h)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const [compact, setCompact] = useState(() => { try { return localStorage.getItem('kairotec:compact') === '1' } catch { return false } })
  useEffect(() => { try { localStorage.setItem('kairotec:compact', compact ? '1' : '0') } catch { /* ignore */ } }, [compact])
  // luz que segue o cursor nos cartões
  useEffect(() => {
    const h = (e: PointerEvent) => {
      const el = (e.target as HTMLElement).closest?.('.card, .action, .tcard, .hero') as HTMLElement | null
      if (!el) return
      const r = el.getBoundingClientRect()
      el.style.setProperty('--mx', `${e.clientX - r.left}px`); el.style.setProperty('--my', `${e.clientY - r.top}px`)
    }
    window.addEventListener('pointermove', h, { passive: true }); return () => window.removeEventListener('pointermove', h)
  }, [])
  useEffect(() => { try { localStorage.setItem('kairotec:view', view) } catch { /* ignore */ } }, [view])
  // Android: botão voltar fecha janelas → volta ao Início → só então minimiza
  const viewRef = useRef(view); viewRef.current = view
  useEffect(() => onBackButton(() => {
    const ov = [...document.querySelectorAll<HTMLElement>('.overlay, .sheet-bg, .pal-bg, .rc-bg')].pop()
    if (ov) { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); ov.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); ov.dispatchEvent(new MouseEvent('click', { bubbles: true })); return true }
    if (viewRef.current !== 'inicio') { setView('inicio'); return true }
    return false
  }), [])
  // Android: avisa quando sai um APK novo
  useEffect(() => { const t = setTimeout(() => apkUpdateAvailable().then(ok => ok && toast('📱 Saiu um APK novo do Kairotec', { label: 'Baixar', run: () => window.open(APK_URL, '_blank') })), 8000); return () => clearTimeout(t) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (!live.current.settings.onboarded) return // boas-vindas aberta: sem atalhos
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPal(p => !p) }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') { e.preventDefault(); setCompact(c => !c) }
      const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement).tagName) || (e.target as HTMLElement).isContentEditable
      if ((e.ctrlKey || e.metaKey) && !typing && (e.key.toLowerCase() === 'z' || e.key.toLowerCase() === 'y')) {
        e.preventDefault()
        const redoKey = e.key.toLowerCase() === 'y' || e.shiftKey
        if (redoKey ? redo() : undo()) toast(redoKey ? 'Refeito ↷' : 'Desfeito ↶')
        else toast(redoKey ? 'Nada para refazer' : 'Nada para desfazer')
      }
      if (e.altKey && /^[0-9]$/.test(e.key)) { e.preventDefault(); setView((NAV.find(n => n.k === e.key) ?? NAV[0]).id) }
      const tag = (e.target as HTMLElement).tagName
      // trocar de aba pelo teclado: [ e ] (ou Ctrl+PageUp/PageDown)
      const step = (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === '[' || e.key === ']')) ? (e.key === ']' ? 1 : -1)
        : (e.ctrlKey && (e.key === 'PageDown' || e.key === 'PageUp')) ? (e.key === 'PageDown' ? 1 : -1) : 0
      if (step) { e.preventDefault(); setView(v => NAV[(NAV.findIndex(n => n.id === v) + step + NAV.length) % NAV.length].id) }
      if (e.key === '?' && !typing) { e.preventDefault(); setKeys(k => !k) }
      if (e.key === 'n' && !e.ctrlKey && !e.metaKey && !e.altKey && !typing && !['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) { e.preventDefault(); quick() }
    }
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quick])
  const cur = NAV.find(n => n.id === view) ?? NAV[0]
  const Cur = cur.C
  useEffect(() => { document.title = `${cur.l} · Kairotec` }, [cur.l])
  const overdue = data.tasks.filter(t => t.status !== 'done' && t.due && t.due < new Date().toISOString().slice(0, 10)).length
  const [more, setMore] = useState(false)
  const [keys, setKeys] = useState(false)
  useEffect(() => { setSoundOn(data.settings.sounds !== false) }, [data.settings.sounds])
  // dias de uso (para as conquistas) + aviso quando destrava roupinha nova
  useEffect(() => {
    const t = new Date().toISOString().slice(0, 10), dias = live.current.settings.diasDeUso ?? []
    if (!dias.includes(t)) replaceAll({ ...live.current, settings: { ...live.current.settings, diasDeUso: [...dias, t].slice(-400) } })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const gotIds = achievements(data).filter(a => a.got).map(a => a.id).join(',')
  const prevGot = useRef<string | null>(null)
  useEffect(() => {
    if (prevGot.current !== null && gotIds.length > prevGot.current.length) {
      const novo = achievements(live.current).filter(a => a.got && !prevGot.current!.split(',').includes(a.id))[0]
      if (novo) { play('fanfare'); setPartyIcon(novo.icon); setParty(p => p + 1); kaiDo('loop'); toast(`🏆 Conquista: ${novo.title}! A Kai ganhou ${OUTFITS[novo.outfit]} — vista ela na tela da Kai`) }
    }
    prevGot.current = gotIds
  }, [gotIds]) // eslint-disable-line react-hooks/exhaustive-deps
  // lembretes da Kai: avisa na hora (tela + som + notificação) e marca como feito
  const fireReminder = useCallback((l: NonNullable<typeof data.lembretes>[number]) => {
    const d = live.current
    replaceAll({ ...d, lembretes: (d.lembretes ?? []).map(x => x.id === l.id ? { ...x, done: true } : x) })
    play('ding'); navigator.vibrate?.([40, 80, 40]); toast(`🔔 Kai: ${l.texto}`)
    notify('🔔 Kai lembrando', l.texto, l.id, { lembrete: l.id })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useKaiReminders(data, fireReminder)
  // botões das notificações: ✅ Feito / ⏰ Adiar 1h
  useEffect(() => {
    listenNotifActions()
    const h = (e: Event) => { const { action, data: x } = (e as CustomEvent<{ action: string; data: Record<string, string> }>).detail, d = live.current
      if (x.lembrete) {
        const l = (d.lembretes ?? []).find(y => y.id === x.lembrete); if (!l) return
        if (action === 'adiar') { replaceAll({ ...d, lembretes: (d.lembretes ?? []).map(y => y.id === l.id ? { ...y, done: false, at: new Date(Date.now() + 36e5).toISOString() } : y) }); toast('⏰ Adiado 1 hora') }
        else if (action === 'feito') { replaceAll({ ...d, lembretes: (d.lembretes ?? []).map(y => y.id === l.id ? { ...y, done: true } : y) }); toast('✅ Feito') }
      } else if (x.task) {
        if (action === 'feito') { replaceAll({ ...d, tasks: d.tasks.map(t => t.id === x.task ? { ...t, status: 'done', doneAt: new Date().toISOString() } : t) }); toast('✅ Tarefa concluída') }
        else if (action === 'adiar') { const am = new Date(Date.now() + 864e5).toISOString().slice(0, 10); replaceAll({ ...d, tasks: d.tasks.map(t => t.id === x.task ? { ...t, due: am, adiamentos: (t.adiamentos ?? 0) + 1 } : t) }); toast('⏰ Passou para amanhã') }
      }
    }
    window.addEventListener('kairotec:notif', h); return () => window.removeEventListener('kairotec:notif', h)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { updateWidget(data) }, [data])
  // a Kai comemora cada tarefa concluída 🎉
  const doneCount = data.tasks.filter(t => t.status === 'done').length
  const prevDone = useRef(doneCount)
  useEffect(() => { if (doneCount > prevDone.current) kaiDo('cheer'); prevDone.current = doneCount }, [doneCount])
  // roupinha da estação (Natal, Ano-Novo, Halloween…) quando você não escolheu outra
  useEffect(() => { const o = data.settings.kaiOutfit; document.documentElement.dataset.kaiOutfit = !o ? season() ?? '' : o; document.documentElement.dataset.season = season() ?? '' }, [data.settings.kaiOutfit])
  // relatório mensal automático: primeiro acesso do mês → página do mês anterior
  useEffect(() => {
    const t = setTimeout(() => {
      const d = live.current, key = prevMonthKey()
      if (!d.settings.onboarded || d.settings.ultimoRelatorioMes === key) return
      const r = monthlyReport(d, key), now = new Date().toISOString()
      const notes = r.empty ? d.notes : [...d.notes, { id: 'mr' + key, title: r.title, icon: '📈', folder: 'Relatórios', body: r.body, tags: ['relatorio'], updatedAt: now }]
      replaceAll({ ...d, notes, settings: { ...d.settings, ultimoRelatorioMes: key } })
      if (!r.empty) { play('chime'); toast(`📈 ${r.title} pronto em Notas → Relatórios`) }
    }, 6000)
    return () => clearTimeout(t)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // tema automático pelo horário
  useEffect(() => {
    const tick = () => { const a = live.current.settings.temaAuto; if (!a) return
      const h = new Date().getHours(), de = a.de ?? 7, ate = a.ate ?? 19
      const want = (de <= ate ? h >= de && h < ate : h >= de || h < ate) ? a.dia : a.noite
      if (live.current.settings.theme !== want) setSettings({ theme: want }) }
    tick(); const i = setInterval(tick, 60000); return () => clearInterval(i)
  }, [data.settings.temaAuto]) // eslint-disable-line react-hooks/exhaustive-deps
  // revisão semanal automática: a partir de sexta, uma vez por semana
  useEffect(() => {
    const t = setTimeout(() => {
      const d = live.current, now = new Date(); if (!d.settings.onboarded || now.getDay() < 5 && now.getDay() !== 0) return
      const r = weeklyReview(d, now); if (d.settings.ultimaRevisao === r.title) return
      replaceAll({ ...d, notes: [...d.notes, { id: 'rv' + Date.now(), title: r.title, icon: '🔁', folder: 'Revisões', body: r.body, tags: ['revisao'], updatedAt: now.toISOString() }], settings: { ...d.settings, ultimaRevisao: r.title } })
      play('chime'); toast(`🔁 Sua revisão da semana está em Notas → Revisões`)
    }, 9000)
    return () => clearTimeout(t)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // conta Microsoft: agenda a cada 15 min; Excel no OneDrive sobe 1 min depois de cada mudança e as edições de lá voltam a cada 5 min
  useEffect(() => {
    let stop = false
    const cal = async () => { const d = live.current; if (stop || !d.settings.msOutlook || !msConnected()) return; try { const r = await msSyncCalendar(d); replaceAll({ ...live.current, events: r.data.events, settings: { ...live.current.settings, lastOutlookSync: r.data.settings.lastOutlookSync } }) } catch { /* tenta de novo depois */ } }
    const pullX = async () => {
      const d = live.current; if (stop || !d.settings.msExcel || !msConnected()) return
      try { const b = await msPullExcel(); if (!b) return; const { applyExcelEdits } = await import('./lib/excel'); const r = await applyExcelEdits(live.current, b); if (r.changed) { replaceAll(r.data); toast(`📊 ${r.changed} ${r.changed === 1 ? 'mudança' : 'mudanças'} do Excel aplicadas`) } } catch { /* ignore */ }
    }
    const t = setTimeout(() => { cal(); pullX() }, 5000), i1 = setInterval(cal, 15 * 60000), i2 = setInterval(pullX, 5 * 60000)
    return () => { stop = true; clearTimeout(t); clearInterval(i1); clearInterval(i2) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // listas compartilhadas ao vivo: quando o checklist muda, atualiza o link (5 s depois)
  const shareSig = data.tasks.filter(t => t.shareId).map(t => t.shareId + JSON.stringify(t.checklist) + t.title).join('|')
  useEffect(() => {
    if (!shareSig) return
    const t = setTimeout(() => { live.current.tasks.filter(x => x.shareId).forEach(x => updateShared(x.shareId!, x, live.current.settings.userName?.split(' ')[0]).catch(() => {})) }, 5000)
    return () => clearTimeout(t)
  }, [shareSig])
  const xlTimer = useRef<ReturnType<typeof setTimeout>>()
  useEffect(() => {
    if (!data.settings.msExcel || !msConnected()) return
    clearTimeout(xlTimer.current)
    xlTimer.current = setTimeout(async () => { try { const { buildWorkbook } = await import('./lib/excel'); await msUploadExcel(await buildWorkbook(live.current)) } catch { /* ignore */ } }, 60000)
  }, [data.tasks, data.events, data.notes, data.settings.msExcel])
  // backup automático: 10 s depois de abrir, uma vez por semana
  useEffect(() => { const t = setTimeout(() => { makeBackup(live.current).then(b => { if (b) toast('💾 Backup da semana guardado') }).catch(() => {}) }, 10000); return () => clearTimeout(t) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // festa: concluiu tudo o que vencia hoje → confete
  const [party, setParty] = useState(0)
  const [hidT, setHidT] = useState<string[]>([])
  const isMob = useIsMobile()
  const [partyIcon, setPartyIcon] = useState<string>()
  const todayKey = new Date().toISOString().slice(0, 10)
  const dueToday = data.tasks.filter(x => x.due === todayKey), allDone = dueToday.length > 0 && dueToday.every(x => x.status === 'done')
  const wasDone = useRef(allDone)
  useEffect(() => { if (allDone && !wasDone.current) { setParty(p => p + 1); play('fanfare'); toast('Tudo de hoje feito! A Kai está orgulhosa 🎉'); navigator.vibrate?.([30, 60, 30]) } wasDone.current = allDone }, [allDone]) // eslint-disable-line react-hooks/exhaustive-deps
  // humor da Kai conforme o seu dia (PC e celular)
  const kaiMood = (() => {
    const h = new Date().getHours(), t = new Date().toISOString().slice(0, 10)
    const hoje = data.tasks.filter(x => x.due === t), feitas = hoje.filter(x => x.status === 'done')
    if (h >= 22 || h < 6) return { mood: 'sleep' as const, tip: 'zzz… hora de descansar 🌙' }
    if (hoje.length && feitas.length === hoje.length) return { mood: 'happy' as const, tip: 'Tudo de hoje feito! 🎉' }
    if (overdue) return { mood: 'wow' as const, tip: `${overdue} ${overdue === 1 ? 'entrega atrasada' : 'entregas atrasadas'} 👀` }
    return { mood: 'idle' as const, tip: 'toque ou arraste 💬' }
  })()
  // um só botão de criar, que entende a tela: página em Notas, evento no Calendário, tarefa no resto
  const create = () => view === 'notas' ? window.dispatchEvent(new Event('kairotec:new-page')) : quick({ kind: view === 'calendario' ? 'event' : 'task' })
  // abertura animada (PC e celular), uma vez por abertura do app
  const [splash, setSplash] = useState(() => { try { return !sessionStorage.getItem('kairotec:splash') && !matchMedia('(prefers-reduced-motion: reduce)').matches } catch { return false } })
  useEffect(() => { if (!splash) return; try { sessionStorage.setItem('kairotec:splash', '1') } catch { /* ignore */ } const t = setTimeout(() => setSplash(false), 1250); return () => clearTimeout(t) }, [splash])
  // celular: deslizar para os lados troca entre as 4 abas principais
  const touch = useRef<{ x: number; y: number; t: number; ok: boolean } | null>(null)
  const onTouchStart = (e: React.TouchEvent) => {
    const el = e.target as HTMLElement, p = e.touches[0]
    const ok = e.touches.length === 1 && !el.closest('input, textarea, select, [contenteditable="true"], .tcard, .bn-wrap, .noswipe, .mcal, .xl, .wk, .modal, .sheet') && p.clientX > 24 && p.clientX < innerWidth - 24
    touch.current = { x: p.clientX, y: p.clientY, t: Date.now(), ok }
  }
  const onTouchEnd = (e: React.TouchEvent) => {
    const s0 = touch.current; touch.current = null
    if (!s0?.ok) return
    const p = e.changedTouches[0], dx = p.clientX - s0.x, dy = p.clientY - s0.y
    if (Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * .6 || Date.now() - s0.t > 600) return
    const main = NAV.slice(0, 4), i = main.findIndex(n => n.id === view)
    if (i < 0) return
    const j = i + (dx < 0 ? 1 : -1)
    if (j >= 0 && j < main.length) { setView(main[j].id); navigator.vibrate?.(8) }
  }
  const order = NAV.findIndex(n => n.id === view)
  const prev = useRef(order)
  const dir = order >= prev.current ? 1 : -1
  useEffect(() => { prev.current = order }, [order])
  const hello = (() => { const h = new Date().getHours(); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite' })()

  return <div className={`app ${compact ? 'compact' : ''}`}>
    {!locked && <Evening />}
    <AnimatePresence>{locked && data.settings.pinHash && <Lock hash={data.settings.pinHash} onOpen={() => setLocked(false)} onForget={() => { setSettings({ pinHash: undefined }); setLocked(false) }} />}</AnimatePresence>
    <AnimatePresence>{splash && <motion.div className="splash" exit={{ opacity: 0, transition: { duration: .35 } }} onClick={() => setSplash(false)}>
      <motion.div initial={{ scale: .6, opacity: 0, rotate: -8 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 16 }}><Logo size={96} /></motion.div>
      <motion.b initial={{ opacity: 0, y: 12, letterSpacing: '.2em' }} animate={{ opacity: 1, y: 0, letterSpacing: '-.03em' }} transition={{ delay: .25, duration: .6, ease: [.2, .8, .2, 1] }}>kairotec<span>.</span></motion.b>
      <motion.small initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: .55 }}>{hello}{data.settings.userName ? `, ${data.settings.userName.split(' ')[0]}` : ''} ✨</motion.small>
    </motion.div>}</AnimatePresence>
    {window.kairotecDesktop && <div className="titlebar"><span>kairotec<i>.</i></span></div>}
    <header className="topbar">
      <Logo size={40} />
      <div className="t"><b>kairotec<span style={{ color: 'var(--accent)' }}>.</span></b><span>{hello}{data.settings.userName ? `, ${data.settings.userName.split(' ')[0]}` : ''}</span></div>
      <KaiBuddy size={46} mood={kaiMood.mood} level={data.settings.kaiXp ?? 0} onTap={() => setView('assistente')} />
      <motion.button whileTap={{ scale: .88 }} className={`tb-me ${more ? 'on' : ''}`} aria-label="Mais" onClick={() => setMore(m => !m)}>
        {(data.settings.userName || 'K').trim()[0].toUpperCase()}</motion.button>
    </header>
    {view !== 'assistente' && <div className="kai-float"><KaiBuddy size={50} mood={kaiMood.mood} level={data.settings.kaiXp ?? 0} onTap={() => setView('assistente')} /><span className="kai-tip"><span><b>Kai</b> · {kaiMood.tip}</span><small title={sync.cloudError ?? sync.error ?? ''}><i className="dot" style={{ background: sync.status === 'error' || sync.cloudSync === 'erro' ? 'var(--bad)' : sync.cloudSync === 'ok' || sync.cloudName || sync.excelName ? 'var(--ok)' : 'var(--faint)' }} />{sync.cloudSync === 'erro' ? `Falhou: ${sync.cloudError}` : sync.status === 'error' ? `Erro: ${sync.error ?? 'ao salvar'}` : sync.cloudSync === 'ok' ? `Sincronizado às ${sync.lastCloud}` : sync.cloudName || sync.excelName ? (sync.lastSaved ? `Salvo ${sync.lastSaved}` : 'Conectado') : window.kairotecDesktop ? 'Só neste computador' : 'Só neste navegador'}</small></span></div>}
    <ImportSheet />
    <Meeting />
    <AnimatePresence>{party > 0 && <Confetti key={party} icon={partyIcon} done={() => { setParty(0); setPartyIcon(undefined) }} />}</AnimatePresence>
    <AnimatePresence>{more && <motion.div className="sheet-bg" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMore(false)}>
      <motion.div className="sheet" initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 380, damping: 34 }}
        drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: .5 }} onDragEnd={(_, i) => i.offset.y > 80 && setMore(false)} onClick={e => e.stopPropagation()}>
        <div className="sheet-grab" />
        <div className="sheet-grid">{MORE.map((m, i) => <motion.button key={m.id} className="sheet-it" aria-label={m.l}
          initial={{ opacity: 0, y: 18, scale: .94 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ ...spring, delay: .05 + i * .05 }} whileTap={{ scale: .95 }}
          onClick={() => { setView(m.id); setMore(false) }}>
          <span className="sheet-ic" style={{ background: m.bg }}><Icon n={m.icon} /></span><b>{m.l}</b><small>{m.d}</small></motion.button>)}</div>
      </motion.div></motion.div>}</AnimatePresence>
    <PullRefresh />
    <Tour open={!!data.settings.onboarded && !data.settings.tourKai} onDone={() => replaceAll({ ...live.current, settings: { ...live.current.settings, tourKai: true } })} />
    <Modal open={keys} onClose={() => setKeys(false)} title="⌨️ Atalhos de teclado">
      <div className="keys">{[
        ['Ctrl K', 'Buscar ou executar qualquer coisa'], ['N', 'Criar (tarefa, evento ou página)'], ['Ctrl B', 'Recolher / abrir o menu'],
        ['Alt 1…0', 'Ir direto para uma aba'], ['[  ]', 'Aba anterior / próxima'], ['Ctrl Z / Ctrl Y', 'Desfazer / refazer'],
        ['Esc', 'Fechar janela'], ['← → (no cartão)', 'Mudar a coluna da tarefa'], ['Espaço (no cartão)', 'Concluir'], ['Enter (no cartão)', 'Abrir'],
        ['/ (nas notas)', 'Inserir bloco'], ['Ctrl Alt K', 'Criação rápida (app de PC, de qualquer lugar)'], ['?', 'Esta tela'],
      ].map(([k, l]) => <div key={k} className="key-row"><kbd>{k}</kbd><span>{l}</span></div>)}</div>
    </Modal>
    <nav className="side">
      <div className="side-top">
        <button className="nav search" onClick={() => setPal(true)}><span className="ico"><Icon n="search" /></span><span className="lbl">Buscar</span><kbd>Ctrl K</kbd></button>
        <motion.button whileTap={{ scale: .88, rotate: 90 }} className="brand-new" onClick={create} title={`${view === 'notas' ? 'Nova página' : view === 'calendario' ? 'Novo evento' : 'Nova tarefa'} (N)`} aria-label="Criar"><Icon n="plus" s={18} /></motion.button>
      </div>
      {NAV.map((n, i) => <Fragment key={n.id}>{i === 2 && <motion.button className="nav-plus" whileTap={{ scale: .88, rotate: 90 }} aria-label="Criar" onClick={create}><Icon n="plus" s={24} /></motion.button>}{i === 4 && <div className="side-sec">Ferramentas</div>}<motion.button whileTap={{ scale: .94 }} key={n.id} className={`nav ${view === n.id ? 'on' : ''} ${n.mob ? '' : 'more'}`} onClick={() => setView(n.id)} aria-label={n.l}>
        {view === n.id && <motion.div layoutId="navpill" className="nav-pill" transition={spring} />}
        <span className="ico"><Icon n={n.i} s={18} /></span><span className="lbl">{n.l}</span>
        {n.id === 'entregas' && overdue > 0 ? <span className="chip" style={{ color: 'var(--bad)' }}>{overdue}</span> : <kbd>Alt {n.k}</kbd>}
      </motion.button></Fragment>)}
      <div className="side-sec">Projetos</div>
      {data.projects.map(p => <div key={p.id} className="nav proj"><span className="dot" style={{ background: p.color }} /><span>{p.name}</span><kbd>{data.tasks.filter(t => t.projectId === p.id && t.status !== 'done').length}</kbd></div>)}
      <div className="side-foot" title={sync.error}>
        <motion.span className="dot" animate={{ scale: sync.status === 'saving' ? [1, 1.5, 1] : 1 }} transition={{ repeat: sync.status === 'saving' ? Infinity : 0, duration: .8 }}
          style={{ background: sync.status === 'error' ? 'var(--bad)' : sync.cloudName || sync.excelName ? 'var(--ok)' : 'var(--faint)' }} />
        {sync.status === 'error' ? 'Erro ao sincronizar' : sync.cloudName || sync.excelName ? (sync.lastSaved ? `Sincronizado ${sync.lastSaved}` : 'Conectado') : window.kairotecDesktop ? 'Só neste computador' : 'Só neste navegador'}
      </div>
    </nav>
    <main className="main" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}><AnimatePresence mode="wait" custom={dir}><motion.div key={view} custom={dir} variants={SLIDE} initial="in" animate="on" exit="out" transition={{ type: 'spring', stiffness: 420, damping: 36 }} style={{ height: view === 'notas' ? '100%' : undefined }}><Cur /></motion.div></AnimatePresence></main>
    <FocusTimer />
    <Palette open={pal} close={() => setPal(false)} go={setView} />
    <AnimatePresence>{!data.settings.onboarded && <Onboarding key="ob" />}</AnimatePresence>
    <div className="toasts"><AnimatePresence>{toasts.filter(t => !hidT.includes(t.id)).slice(isMob ? -1 : -3).map(t => <motion.div key={t.id} className="toast" layout initial={{ opacity: 0, y: 20, scale: .9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, x: 0, scale: .95 }} transition={spring}
      drag="x" dragSnapToOrigin onDragEnd={(_, i) => { if (Math.abs(i.offset.x) > 70) setHidT(h => [...h.slice(-20), t.id]) }} onClick={e => { if (!(e.target as HTMLElement).closest('.toast-act')) setHidT(h => [...h.slice(-20), t.id]) }}>{t.msg}{t.action && <button className="toast-act" onClick={() => t.action!.run()}>{t.action.label}</button>}</motion.div>)}</AnimatePresence></div>
  </div>
}

const SLIDE = {
  in: (d: number) => ({ opacity: 0, x: d * 28 }),
  on: { opacity: 1, x: 0 },
  out: (d: number) => ({ opacity: 0, x: d * -20, transition: { duration: .12 } }),
}
const MORE = [
  { id: 'bemestar', l: 'Bem-estar', d: 'Humor e hábitos 🔥', icon: 'heart', bg: 'linear-gradient(135deg, #ffb3c7, #f06a8a)' },
  { id: 'ideias', l: 'Ideias', d: 'Fale e a Kai organiza', icon: 'bulb', bg: 'linear-gradient(135deg, #ffe08a, #f5a623)' },
  { id: 'assistente', l: 'Kai', d: 'Sua assistente que aprende', icon: 'spark', bg: 'linear-gradient(135deg, #c9a7ff, #8a5cf6)' },
  { id: 'insights', l: 'Insights', d: 'Seu BI pessoal', icon: 'chart', bg: 'linear-gradient(135deg, #8fb8ff, #4f7fe8)' },
  { id: 'rotinas', l: 'Rotinas', d: 'Hábitos e recorrências', icon: 'bolt', bg: 'linear-gradient(135deg, #ffc27a, #f0884a)' },
  { id: 'ajustes', l: 'Ajustes', d: 'Tema, conexões, dados', icon: 'gear', bg: 'linear-gradient(135deg, #b9b2ad, #7d726c)' },
] as const

const CONF = Array.from({ length: 46 }, (_, i) => ({ x: Math.random() * 100, d: Math.random() * .5, r: Math.random() * 540 - 270, s: 6 + Math.random() * 7, c: ['var(--accent)', 'var(--ok)', 'var(--warn)', 'var(--info)', 'var(--c2)', 'var(--kai-cheek)'][i % 6], round: i % 3 === 0 }))
function Confetti({ done, icon }: { done: () => void; icon?: string }) {
  useEffect(() => { const t = setTimeout(done, 2600); return () => clearTimeout(t) }, [done])
  // cada conquista comemora do seu jeito: chuva do ícone dela + confete
  return <motion.div className="confetti" aria-hidden initial={{ opacity: 1 }} exit={{ opacity: 0 }}>
    {icon && CONF.slice(0, 18).map((c, i) => <motion.b key={'e' + i} style={{ position: 'absolute', left: `${(c.x + 7) % 100}%`, fontSize: 18 + c.s * 1.6 }}
      initial={{ y: -40, rotate: 0, scale: .6 }} animate={{ y: '105vh', rotate: c.r / 3, scale: [.6, 1.2, 1] }} transition={{ duration: 2.4 + c.d, delay: c.d + .1, ease: 'easeIn' }}>{icon}</motion.b>)}
    {CONF.map((c, i) => <motion.i key={i} style={{ left: `${c.x}%`, width: c.s, height: c.round ? c.s : c.s * .45, background: c.c, borderRadius: c.round ? '50%' : 2 }}
      initial={{ y: -30, rotate: 0, opacity: 1 }} animate={{ y: '105vh', rotate: c.r, x: [0, 20, -14, 8], opacity: [1, 1, .8, 0] }} transition={{ duration: 2.2 + c.d, delay: c.d, ease: 'easeIn' }} />)}
  </motion.div>
}

export default function App() {
  return <MotionConfig reducedMotion="user"><StoreProvider><EditorsProvider><Shell /></EditorsProvider></StoreProvider></MotionConfig>
}
