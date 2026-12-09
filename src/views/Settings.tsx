import { hashPin } from '../lib/extras'
import { useEffect, useState, type ReactNode } from 'react'
import { listBackups, makeBackup, type Backup } from '../lib/backup'
import { AnimatePresence, motion } from 'framer-motion'
import { useStore } from '../lib/store'
import { Page, Btn, Icon, Seg } from '../components/ui'
import { fsSupported, pickCloud, pickExcel, readCloud, forget, download, syncAll, regrant } from '../lib/sync'
import { buildWorkbook } from '../lib/excel'
import { Connections } from '../components/Connections'
import { KaiFace } from '../components/Kai'
import { play, setSoundOn } from '../lib/sound'
import { parseIcs, icsKey } from '../lib/ics'
import { connectSync, disconnectSync, mergeData, syncConnected, hasSyncPass, setSyncPass } from '../lib/cloudsync'
import type { Data } from '../lib/types'

export const LIGHT = ['creme', 'morango', 'nuvem', 'jardim', 'lavanda', 'menta', 'sakura']
export const THEMES = [
  { id: 'kai', name: 'Kai 🌙', c: ['#0d0f22', '#3b3f8f', '#ffd98a'] },
  { id: 'cafe', name: 'Café', c: ['#0b0806', '#3d2a1c', '#f1dabf'] },
  { id: 'vinho', name: 'Vinho', c: ['#0a0708', '#5a1525', '#e2b46a'] },
  { id: 'oliva', name: 'Oliva', c: ['#080a07', '#2d3a1f', '#d8e3a5'] },
  { id: 'noite', name: 'Noite', c: ['#07080d', '#252d5e', '#b8c2ff'] },
  { id: 'creme', name: 'Creme', c: ['#f6efe6', '#fffbff', '#362417'] },
  { id: 'morango', name: 'Morango 🍓', c: ['#fff5f7', '#ff9fb5', '#f06a8a'] },
  { id: 'nuvem', name: 'Nuvem ☁️', c: ['#f2f8ff', '#8fb8ff', '#5b8def'] },
  { id: 'jardim', name: 'Jardim 🌸', c: ['#f4fbf3', '#8fd19e', '#4f9f62'] },
  { id: 'lavanda', name: 'Lavanda 💜', c: ['#f8f4ff', '#c9a7ff', '#9b6ee6'] },
  { id: 'bruxinha', name: 'Bruxinha 🔮', c: ['#120c1c', '#5b3a8f', '#b8f28a'] },
  { id: 'gotico', name: 'Gótico 🦇', c: ['#0a0809', '#5a1424', '#d4374f'] },
  { id: 'abobora', name: 'Abóbora 🎃', c: ['#140e1a', '#6b3f8f', '#ff9b42'] },
  { id: 'menta', name: 'Menta 🌿', c: ['#f1fbf8', '#7fd6bd', '#2f9e83'] },
  { id: 'oceano', name: 'Oceano 🐚', c: ['#06121c', '#1f6f8f', '#4fd1e0'] },
  { id: 'sakura', name: 'Sakura 🌸', c: ['#fdf6fa', '#f5b3d3', '#d9629e'] },
]

/** Seção recolhível no estilo dos ajustes do celular: só abre o que você quer ver. */
function Sec({ id, icon, title, sub, open, setOpen, children }: { id: string; icon: ReactNode; title: string; sub?: ReactNode; open: string | null; setOpen: (v: string | null) => void; children: ReactNode }) {
  const on = open === id
  return <div className={`sec ${on ? 'on' : ''}`}>
    <button className="sec-h" onClick={() => setOpen(on ? null : id)} aria-expanded={on}>
      <span className="sec-i">{icon}</span><span className="sec-t"><b>{title}</b>{sub && <small>{sub}</small>}</span>
      <motion.span className="sec-c" animate={{ rotate: on ? 90 : 0 }}>›</motion.span>
    </button>
    <AnimatePresence initial={false}>{on && <motion.div className="sec-b" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: .22 }}>
      <div className="sec-in">{children}</div></motion.div>}</AnimatePresence>
  </div>
}

function Backups() {
  const { data, replaceAll, toast } = useStore()
  const [list, setList] = useState<Backup[] | null>(null)
  const [prev, setPrev] = useState<{ data: Data; quando: string } | null>(null)
  const count = (d: Data) => [['Tarefas', d.tasks.length], ['Notas', d.notes.filter(n => !n.trashed).length], ['Eventos', d.events.length], ['Projetos', d.projects.length], ['Hábitos', d.habitos?.length ?? 0], ['Gastos', d.gastos?.length ?? 0]] as const
  const fromFile = (f?: File) => { if (!f) return; f.text().then(t => { try { const d = JSON.parse(t) as Data; if (!Array.isArray(d.tasks) || !Array.isArray(d.notes)) throw 0; setPrev({ data: d, quando: f.name }) } catch { toast('Esse arquivo não é um backup do Kairotec') } }) }
  const refresh = () => listBackups().then(setList)
  useEffect(() => { refresh() }, [])
  const kb = (n: number) => n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`
  return <div className="bk">
    <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
      <b style={{ flex: 1 }}>💾 Backup automático <small className="muted" style={{ fontWeight: 400 }}>· 1 por semana, guarda os 6 últimos{window.kairotecDesktop ? ' + arquivo em Documentos\\Kairotec\\Backups' : ''}</small></b>
      {window.kairotecDesktop && <Btn variant="sm ghost" onClick={() => window.kairotecDesktop?.backupDir()}>📂 Abrir pasta</Btn>}
      <Btn variant="sm" onClick={async () => { await makeBackup(data, true); refresh(); play('chime'); toast('Backup feito agora 💾') }}>Fazer agora</Btn>
    </div>
    {list && !list.length && <div className="muted" style={{ fontSize: 13 }}>O primeiro backup é feito sozinho em alguns segundos.</div>}
    {list?.map(b => <div key={b.at} className="list-row">
      <span style={{ flex: 1 }}>{new Date(b.at).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}<small className="muted"> · {b.data.tasks.length} tarefas · {b.data.notes.length} notas · {kb(b.size)}</small></span>
      <Btn variant="sm ghost" onClick={() => download(new Blob([JSON.stringify(b.data, null, 2)]), `kairotec-backup-${b.at.slice(0, 10)}.json`)}>Baixar</Btn>
      <Btn variant="sm ghost" onClick={() => setPrev({ data: b.data, quando: new Date(b.at).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) })}>Restaurar…</Btn>
    </div>)}
    <label className="btn sm ghost" style={{ justifySelf: 'start', cursor: 'pointer' }}>📂 Restaurar de um arquivo .json<input type="file" accept=".json,application/json" hidden onChange={e => fromFile(e.target.files?.[0])} /></label>
    <AnimatePresence>{prev && <motion.div className="bk-prev" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
      <b>Prévia · {prev.quando}</b>
      <table><thead><tr><th /><th>Agora</th><th>No backup</th></tr></thead><tbody>
        {count(data).map(([k, v], i) => { const b = count(prev.data)[i][1]; return <tr key={k}><td>{k}</td><td>{v}</td><td className={b < v ? 'menos' : b > v ? 'mais' : ''}>{b}{b !== v ? ` (${b > v ? '+' : ''}${b - v})` : ''}</td></tr> })}
      </tbody></table>
      <small className="muted">Os dados de agora são substituídos pelos do backup. Logo depois, Ctrl+Z desfaz.</small>
      <div className="row" style={{ gap: 6, justifyContent: 'flex-end' }}><Btn variant="sm ghost" onClick={() => setPrev(null)}>Cancelar</Btn><Btn variant="sm primary" onClick={() => { replaceAll({ ...prev.data, settings: { ...prev.data.settings, onboarded: true } }); setPrev(null); play('chime'); toast('Backup restaurado · Ctrl+Z desfaz') }}>Restaurar este backup</Btn></div>
    </motion.div>}</AnimatePresence>
  </div>
}

export default function Settings() {
  const [open, setOpen] = useState<string | null>(null)
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const { data, setSettings, sync, setSync, replaceAll, toast, upsertProject, removeProject, upsertEvent, startFresh } = useStore()
  const s = data.settings
  const fs = fsSupported()

  const connectCloud = async (mode: 'new' | 'open') => {
    try {
      const h = await pickCloud(mode)
      if (mode === 'open') { const d = await readCloud(); if (d && confirm('Carregar os dados deste arquivo? (substitui os dados atuais do app)')) replaceAll(d as Data) }
      else await syncAll(data)
      setSync({ cloudName: h.name }); toast('Arquivo de nuvem conectado')
    } catch { /* cancelado */ }
  }
  const connectExcel = async () => { try { const h = await pickExcel(); await syncAll(data); setSync({ excelName: h.name }); toast('Planilha conectada e atualizada') } catch { /* cancelado */ } }

  const cur = THEMES.find(t => t.id === s.theme) ?? THEMES[0]
  const p = { open, setOpen }
  return <Page>
    <div className="head"><div><h1>Ajustes</h1><p>Toque numa seção para abrir</p></div></div>
    <div className="settings-list">
      <motion.div className="sec-group" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 30, delay: 0.00 }}>
        <Sec id="voce" {...p} icon="👤" title="Você" sub={`${s.userName || 'Sem nome'} · semana começa ${s.weekStart ? 'segunda' : 'domingo'} · sons ${s.sounds === false ? 'desligados' : 'ligados'}`}>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
          <div className="field"><label>Seu nome</label><input className="input" value={s.userName} onChange={e => setSettings({ userName: e.target.value })} placeholder="Como quer ser chamada?" /></div>
          <div className="field"><label>Semana começa</label><Seg value={String(s.weekStart) as '0' | '1'} onChange={v => setSettings({ weekStart: Number(v) as 0 | 1 })} options={[{ v: '1', l: 'Segunda' }, { v: '0', l: 'Domingo' }]} /></div>
          <div className="field"><label>Sons fofinhos 🔔</label><Seg value={s.sounds === false ? 'off' : 'on'} onChange={v => { setSettings({ sounds: v === 'on' }); if (v === 'on') { setSoundOn(true); play('chime') } }} options={[{ v: 'on', l: 'Ligados' }, { v: 'off', l: 'Desligados' }]} /></div>
          <div className="field"><label>🔒 PIN para abrir</label>{s.pinHash
            ? <Btn variant="ghost" onClick={() => { if (confirm('Tirar o PIN do app?')) setSettings({ pinHash: undefined }) }}>Ligado · remover</Btn>
            : <Btn variant="ghost" onClick={async () => { const p = prompt('Escolha um PIN de 4 a 8 números'); if (!p) return; if (!/^\d{4,8}$/.test(p)) { alert('Use só números, de 4 a 8 dígitos'); return } if (prompt('Repita o PIN') !== p) { alert('Os PINs não batem'); return } setSettings({ pinHash: await hashPin(p) }) }}>Definir PIN</Btn>}</div>
        </div>
        </Sec>
        <Sec id="tema" {...p} icon={<span className="sec-sw" style={{ background: `linear-gradient(135deg, ${cur.c[1]}, ${cur.c[2]})` }} />} title="Tema" sub={cur.name}>
          <div className="themes">{THEMES.map(t => <button key={t.id} className={`tsw ${s.theme === t.id ? 'on' : ''}`} onClick={() => setSettings({ theme: t.id, temaAuto: undefined })}>
          <div className="pv" style={{ background: t.c[0] }}><div style={{ background: t.c[1] }} /><div style={{ padding: 8, display: 'grid', gap: 5, alignContent: 'start' }}><i style={{ height: 6, width: '60%', borderRadius: 4, background: t.c[2] }} /><i style={{ height: 6, width: '80%', borderRadius: 4, background: t.c[1] }} /><i style={{ height: 6, width: '40%', borderRadius: 4, background: t.c[1] }} /></div></div>
          <span className="tsw-n" data-theme={t.id}><KaiFace size={26} form={t.id} /><b style={{ fontSize: 13 }}>{t.name}</b></span></button>)}</div>
          <div className="auto-theme">
            <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={!!s.temaAuto} onChange={e => setSettings({ temaAuto: e.target.checked ? { dia: LIGHT.includes(s.theme) ? s.theme : 'creme', noite: LIGHT.includes(s.theme) ? 'kai' : s.theme, de: 7, ate: 19 } : undefined })} /> <b>🌗 Trocar sozinho pelo horário</b></label>
            {s.temaAuto && <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
              <span className="muted">☀️ Dia</span><select className="input" style={{ width: 'auto' }} value={s.temaAuto.dia} onChange={e => setSettings({ temaAuto: { ...s.temaAuto!, dia: e.target.value } })}>{THEMES.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
              <span className="muted">das</span><input className="input" type="number" min={0} max={23} style={{ width: 64 }} value={s.temaAuto.de ?? 7} onChange={e => setSettings({ temaAuto: { ...s.temaAuto!, de: Number(e.target.value) } })} />
              <span className="muted">às</span><input className="input" type="number" min={0} max={23} style={{ width: 64 }} value={s.temaAuto.ate ?? 19} onChange={e => setSettings({ temaAuto: { ...s.temaAuto!, ate: Number(e.target.value) } })} />
              <span className="muted">· 🌙 Noite</span><select className="input" style={{ width: 'auto' }} value={s.temaAuto.noite} onChange={e => setSettings({ temaAuto: { ...s.temaAuto!, noite: e.target.value } })}>{THEMES.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
            </div>}
          </div>
        </Sec>
      </motion.div>
      <motion.div className="sec-group" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 30, delay: 0.06 }}>
        <Sec id="conexoes" {...p} icon="🔗" title="Conexões" sub="Outlook, celular, Notion e app de desktop"><Connections /></Sec>
        <Sec id="sync" {...p} icon="🔄" title="Sincronizar aparelhos" sub={syncConnected() ? (sync.cloudSync === 'erro' ? '⚠ erro' : '● ligado') : 'desligado'}>
          <SyncPass />
          {syncConnected() ? <div className="list-row"><span style={{ fontSize: 18 }}>🔄</span><div style={{ flex: 1 }}><b>Sincronização ligada</b><div className="muted" style={{ fontSize: 12 }}>PC, celular e o app instalado ficam iguais sozinhos (envia ao salvar, busca ao abrir).</div></div>
          <Btn variant="sm ghost" onClick={() => { disconnectSync(); setSync({ cloudSync: undefined }); toast('Sincronização desligada neste aparelho') }}>Desligar</Btn></div> : <>
          <div className="muted" style={{ fontSize: 13, lineHeight: 1.6 }}>Guarda seus dados num <b>Gist secreto</b> da sua conta do GitHub. Faça uma vez em cada aparelho:<br />
            1. <a href="https://github.com/settings/tokens/new?scopes=gist&description=Kairotec" target="_blank" rel="noreferrer">Crie um token</a> (marque só <b>gist</b> e escolha "No expiration").<br />2. Cole abaixo e conecte. No segundo aparelho, use o mesmo token — ele encontra seus dados sozinho.</div>
          <div className="row" style={{ marginTop: 10 }}><input className="input" type="password" placeholder="ghp_… ou github_pat_…" value={token} onChange={e => setToken(e.target.value)} />
            <Btn variant="primary" disabled={!token.trim() || busy} onClick={async () => {
              setBusy(true)
              try { const { remote } = await connectSync(token, data); if (remote) { replaceAll(mergeData(data, remote)); toast('Conectado · dados dos outros aparelhos trazidos ✨') } else toast('Conectado · seus dados estão na nuvem ✨'); setSync({ cloudSync: 'ok' }); setToken('') }
              catch (e) { toast(`Não conectou: ${(e as Error).message}`) } finally { setBusy(false) }
            }}>{busy ? 'Conectando…' : 'Conectar'}</Btn></div>
          <div className="muted" style={{ fontSize: 11, marginTop: 8 }}>O Gist secreto não aparece no seu perfil nem em buscas, mas quem tiver o link consegue abrir — não guarde senhas nas notas.</div>
        </>}
        </Sec>
        <Sec id="nuvem" {...p} icon={<Icon n="cloud" />} title="Nuvem & Excel" sub={sync.excelName ? `● ${sync.excelName}` : sync.lastSaved ? `salvo às ${sync.lastSaved}` : fs ? 'OneDrive e planilha' : 'disponível no PC'}>
          {!fs && <div className="out" style={{ marginTop: 0, marginBottom: 12, color: 'var(--warn)' }}>Seu navegador não permite gravar direto em arquivos. Use Microsoft Edge ou Google Chrome — ou use os botões de exportar abaixo.</div>}
        {sync.error && <div className="out" style={{ marginTop: 0, marginBottom: 12, color: 'var(--bad)' }}>{sync.error} <Btn variant="sm" onClick={async () => { await regrant(); const r = await syncAll(data); setSync({ error: r.error, status: r.error ? 'error' : 'saved' }) }}>Tentar de novo</Btn></div>}
        <div className="list-row"><Icon n="cloud" /><div style={{ flex: 1 }}><b>Arquivo de dados (.json)</b><div className="muted" style={{ fontSize: 12 }}>Salve numa pasta do OneDrive/SharePoint: vira seu backup na nuvem e permite abrir em outro PC.</div>
          {sync.cloudName && <div className="mono" style={{ color: 'var(--ok)' }}>● {sync.cloudName}</div>}</div>
          {sync.cloudName ? <Btn variant="sm ghost" onClick={async () => { await forget('cloud'); setSync({ cloudName: undefined }) }}>Desconectar</Btn> : <>
            <Btn variant="sm" disabled={!fs} onClick={() => connectCloud('open')}>Abrir existente</Btn><Btn variant="sm primary" disabled={!fs} onClick={() => connectCloud('new')}>Criar</Btn></>}
        </div>
        <div className="list-row"><Icon n="sheet" /><div style={{ flex: 1 }}><b>Planilha Excel única (.xlsx)</b><div className="muted" style={{ fontSize: 12 }}>Tudo que você fizer aqui é reescrito automaticamente nessa planilha: Resumo, Planner de 3 meses, Tarefas, Agenda e Notas — formatada.</div>
          {sync.excelName && <div className="mono" style={{ color: 'var(--ok)' }}>● {sync.excelName}</div>}</div>
          {sync.excelName ? <Btn variant="sm ghost" onClick={async () => { await forget('excel'); setSync({ excelName: undefined }) }}>Desconectar</Btn> : <Btn variant="sm primary" disabled={!fs} onClick={connectExcel}>Escolher arquivo</Btn>}
        </div>
        <div className="row wrap" style={{ marginTop: 14, gap: 18 }}>
          <label className="row" style={{ gap: 6 }}><input type="checkbox" checked={s.autoCloud} onChange={e => setSettings({ autoCloud: e.target.checked })} /> Salvar dados automaticamente</label>
          <label className="row" style={{ gap: 6 }}><input type="checkbox" checked={s.autoExcel} onChange={e => setSettings({ autoExcel: e.target.checked })} /> Atualizar planilha automaticamente</label>
        </div>
        <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>Dica: se a planilha estiver aberta no Excel o Windows bloqueia a gravação; o app avisa e tenta de novo na próxima alteração.</div>
        </Sec>
      </motion.div>
      <motion.div className="sec-group" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 30, delay: 0.12 }}>
        <Sec id="projetos" {...p} icon="🗂️" title="Projetos" sub={`${data.projects.length} ${data.projects.length === 1 ? 'projeto' : 'projetos'}`}>
          {data.projects.map(p => <div key={p.id} className="list-row">
          <input type="color" value={p.color} onChange={e => upsertProject({ id: p.id, color: e.target.value })} style={{ width: 28, height: 28, border: 0, background: 'none', padding: 0 }} />
          <input className="input" value={p.name} onChange={e => upsertProject({ id: p.id, name: e.target.value })} style={{ flex: 1 }} />
          <span className="muted" style={{ fontSize: 12, width: 80 }}>{data.tasks.filter(t => t.projectId === p.id).length} tarefas</span>
          <Btn variant="ghost icon" onClick={() => confirm(`Remover projeto "${p.name}"?`) && removeProject(p.id)}><Icon n="trash" /></Btn></div>)}
        <Btn variant="sm" style={{ marginTop: 10 }} onClick={() => upsertProject({ name: 'Novo projeto', color: ['#5b8def', '#e0a458', '#6fbf8e', '#c97b9b', '#9b7fd1', '#4fb3b3', '#d0705a'][data.projects.length % 7] })}><Icon n="plus" /> Projeto</Btn>
        </Sec>
        <Sec id="avisos" {...p} icon="🔔" title="Lembretes e calendário" sub={s.reminders ? 'lembretes ligados' : 'importar .ics, lembretes'}>
          <div className="list-row"><Icon n="cal" /><div style={{ flex: 1 }}><b>Calendário do Outlook (.ics)</b><div className="muted" style={{ fontSize: 12 }}>No Outlook: Arquivo → Salvar calendário (.ics). Eventos repetidos não são duplicados.</div></div>
          <label className="btn sm">Importar<input type="file" accept=".ics,text/calendar" hidden onChange={async e => {
            const f = e.target.files?.[0]; if (!f) return
            const evs = parseIcs(await f.text()), have = new Set(data.events.map(icsKey))
            const fresh = evs.filter(x => !have.has(icsKey(x)))
            fresh.forEach(x => upsertEvent(x)); toast(`${fresh.length} evento(s) importado(s)${evs.length - fresh.length ? ` · ${evs.length - fresh.length} já existiam` : ''}`); e.target.value = ''
          }} /></label></div>
        <div className="list-row"><span style={{ fontSize: 18 }}>🔔</span><div style={{ flex: 1 }}><b>Lembretes</b><div className="muted" style={{ fontSize: 12 }}>Aviso 10 min antes de cada evento e um resumo das entregas do dia (com o app aberto ou instalado).</div></div>
          <Btn variant={s.reminders ? 'sm primary' : 'sm'} onClick={async () => {
            if (s.reminders) return setSettings({ reminders: false })
            if (!('Notification' in window)) return toast('Este navegador não suporta notificações')
            const p = await Notification.requestPermission(); if (p === 'granted') { setSettings({ reminders: true }); toast('Lembretes ligados 🔔') } else toast('Permissão negada no navegador')
          }}>{s.reminders ? 'Ligados' : 'Ligar'}</Btn></div>
        <div className="list-row"><span style={{ fontSize: 18 }}>👋</span><div style={{ flex: 1 }}><b>Boas-vindas</b><div className="muted" style={{ fontSize: 12 }}>Ver de novo a configuração inicial.</div></div>
          <Btn variant="sm" onClick={() => setSettings({ onboarded: false })}>Rever</Btn></div>
        <div className="list-row"><span style={{ fontSize: 18 }}>🧭</span><div style={{ flex: 1 }}><b>Tour com a Kai</b><div className="muted" style={{ fontSize: 12 }}>Ela mostra onde fica cada coisa.</div></div>
          <Btn variant="sm" onClick={() => setSettings({ tourKai: false })}>Começar</Btn></div>
        <div className="list-row"><span style={{ fontSize: 18 }}>⌨️</span><div style={{ flex: 1 }}><b>Atalhos de teclado</b><div className="muted" style={{ fontSize: 12 }}>Aperte ? em qualquer tela.{window.kairotecDesktop && " No PC: Ctrl+Alt+K nova tarefa · Ctrl+Alt+J Kai · Ctrl+Alt+M janela flutuante."}</div></div>
          <Btn variant="sm" onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: '?' }))}>Ver</Btn></div>
        </Sec>
        <Sec id="dados" {...p} icon="💾" title="Dados" sub="exportar, backup, começar do zero">
          <Backups />
          <Lixeira />
          <div className="row wrap">
          <Btn onClick={async () => download(await buildWorkbook(data), 'Kairotec-Planner.xlsx')}><Icon n="sheet" /> Baixar .xlsx</Btn>
          <Btn onClick={() => window.dispatchEvent(new Event('kairotec:import'))}>📥 Importar planilha</Btn>
          <Btn onClick={() => download(new Blob([JSON.stringify(data, null, 2)]), `kairotec-backup-${new Date().toISOString().slice(0, 10)}.json`)}><Icon n="download" /> Backup .json</Btn>
          <label className="btn"><Icon n="cloud" /> Importar .json<input type="file" accept=".json" hidden onChange={async e => { const f = e.target.files?.[0]; if (!f) return; try { const d = JSON.parse(await f.text()); if (confirm('Substituir todos os dados atuais?')) { replaceAll(d); toast('Dados importados') } } catch { toast('Arquivo inválido') } }} /></label>
          <Btn variant="ghost" onClick={() => { if (confirm('Apagar todas as tarefas, eventos, notas e projetos de exemplo (e os seus)? Tema, nome e conexões ficam. Dá para desfazer logo em seguida.')) startFresh() }}>✨ Começar do zero</Btn>
          <Btn variant="ghost" style={{ color: 'var(--bad)', marginLeft: 'auto' }} onClick={() => { if (confirm('Apagar TODOS os dados locais? (o arquivo de nuvem não é apagado)')) { localStorage.removeItem('kairotec:data'); location.reload() } }}>Resetar app</Btn>
        </div>
        </Sec>
      </motion.div>
    </div>
  </Page>
}

function Lixeira() {
  const { data, restoreBin } = useStore()
  const l = data.lixeira ?? []
  if (!l.length) return null
  return <details className="adv"><summary>🗑 Lixeira ({l.length}) · 30 dias</summary>
    {l.slice(0, 50).map(x => { const it = x.item as { id: string; title: string }
      return <div key={it.id + x.at} className="row" style={{ justifyContent: 'space-between', padding: '4px 0' }}>
        <span>{x.kind === 'task' ? '✅' : '📅'} {it.title}</span>
        <Btn onClick={() => restoreBin(it.id)}>Restaurar</Btn></div> })}
  </details>
}

function SyncPass() {
  const { toast } = useStore()
  const [on, setOn] = useState(hasSyncPass())
  const [v, setV] = useState('')
  return <details className="adv"><summary>🔐 Criptografar com minha senha {on ? '· ligado' : ''}</summary>
    <div className="muted" style={{ fontSize: 12, margin: '6px 0' }}>Use a mesma senha em todos os aparelhos. Ela fica só no aparelho — se esquecer, os dados da nuvem não abrem (os do aparelho continuam).</div>
    <div className="row" style={{ gap: 6 }}><input className="input" type="password" placeholder={on ? 'Nova senha' : 'Senha'} value={v} onChange={e => setV(e.target.value)} />
      <Btn variant="sm primary" onClick={() => { if (v.length < 6) { toast('Use pelo menos 6 caracteres'); return } setSyncPass(v); setV(''); setOn(true); toast('🔐 Sincronização criptografada') }}>Salvar</Btn>
      {on && <Btn variant="sm ghost" onClick={() => { setSyncPass(); setOn(false); toast('Criptografia desligada') }}>Tirar</Btn>}</div>
  </details>
}
