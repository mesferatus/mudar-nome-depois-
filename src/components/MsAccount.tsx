import { useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useStore } from '../lib/store'
import { Btn, Card } from './ui'
import { msClientId, msConnected, msDisconnect, msExcelUrl, msStartLogin, msSyncCalendar, msUser, msWaitLogin, setMsClientId, type DeviceCode } from '../lib/msgraph'
import { play } from '../lib/sound'

/** Conta Microsoft direto: agenda do Outlook (qualquer aparelho) + planilha do Excel ao vivo no OneDrive. */
export function MsAccount() {
  const { data, replaceAll, setSettings, toast } = useStore()
  const s = data.settings
  const [id, setId] = useState(msClientId())
  const [dc, setDc] = useState<DeviceCode | null>(null)
  const [on, setOn] = useState(msConnected())
  const [busy, setBusy] = useState(false)
  const cancel = useRef(false)

  const login = async () => {
    setMsClientId(id); setBusy(true); cancel.current = false
    try {
      const c = await msStartLogin(); setDc(c)
      navigator.clipboard?.writeText(c.user_code).catch(() => {})
      await msWaitLogin(c, () => cancel.current)
      if (cancel.current) return
      setOn(true); setDc(null); play('chime'); toast(`Conta Microsoft conectada ✨ ${msUser() ?? ''}`)
      setSettings({ msOutlook: true, msExcel: true })
      const r = await msSyncCalendar(data); replaceAll({ ...r.data, settings: { ...r.data.settings, msOutlook: true, msExcel: true } }); toast(`Outlook: ${r.count} compromissos`)
    } catch (e) { toast((e as Error).message); setDc(null) } finally { setBusy(false) }
  }
  const syncNow = async () => { setBusy(true); try { const r = await msSyncCalendar(data); replaceAll(r.data); toast(`Outlook: ${r.count} compromissos ✓`) } catch (e) { toast((e as Error).message) } finally { setBusy(false) } }

  return <Card title="Conta Microsoft" sub={on ? (msUser() ?? 'conectada') : 'Outlook + Excel no OneDrive'}>
    {!on ? <>
      <div className="muted" style={{ fontSize: 13, lineHeight: 1.5 }}>Conecta direto na sua conta (pessoal ou do trabalho) e funciona no PC, no site e no celular: a agenda do Outlook entra no Calendário e a planilha do Kairotec fica <b>sempre atualizada no seu OneDrive</b> — e o que você mudar no Excel volta para o app.</div>
      <details className="ms-how"><summary>Passo a passo (5 min, grátis, uma vez só)</summary><ol>
        <li>Abra <b>portal.azure.com</b> e entre com a mesma conta.</li>
        <li>Procure <b>“Registros de aplicativo”</b> → <b>Novo registro</b>. Nome: Kairotec. Tipo de conta: <b>“Contas em qualquer diretório organizacional e contas pessoais”</b>. Registrar.</li>
        <li>Em <b>Autenticação</b>, ligue <b>“Permitir fluxos de clientes públicos”</b> = Sim e salve.</li>
        <li>Copie o <b>ID do aplicativo (cliente)</b> e cole aqui embaixo.</li>
      </ol><small className="muted">Se for conta da empresa e aparecer “precisa de aprovação do administrador”, a TI precisa liberar. Nesse caso continue usando o Outlook do app de PC.</small></details>
      <div className="row" style={{ gap: 6, marginTop: 8 }}><input className="input" placeholder="ID do aplicativo (ex.: 1a2b3c4d-…)" value={id} onChange={e => setId(e.target.value)} style={{ flex: 1 }} autoComplete="off" />
        <Btn variant="sm primary" disabled={!/^[0-9a-f-]{36}$/i.test(id.trim()) || busy} onClick={login}>{busy ? 'Aguardando…' : 'Conectar'}</Btn></div>
      <AnimatePresence>{dc && <motion.div className="ms-code" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
        <span>1. Abra</span><a href={dc.verification_uri} target="_blank" rel="noreferrer"><b>{dc.verification_uri.replace('https://', '')}</b></a>
        <span>2. Digite o código (já copiei 📋)</span><code>{dc.user_code}</code>
        <span className="muted">3. Entre com a sua conta e volte aqui — eu continuo sozinha.</span>
        <Btn variant="sm ghost" onClick={() => { cancel.current = true; setDc(null); setBusy(false) }}>Cancelar</Btn>
      </motion.div>}</AnimatePresence>
    </> : <>
      <label className="list-row"><input type="checkbox" checked={!!s.msOutlook} onChange={e => setSettings({ msOutlook: e.target.checked })} />
        <div style={{ flex: 1 }}><b>📅 Agenda do Outlook</b><div className="muted" style={{ fontSize: 12 }}>A cada 15 minutos, de 7 dias atrás até 60 à frente.</div></div>
        <Btn variant="sm" disabled={busy} onClick={syncNow}>{busy ? '…' : 'Agora'}</Btn></label>
      <label className="list-row"><input type="checkbox" checked={!!s.msExcel} onChange={e => setSettings({ msExcel: e.target.checked })} />
        <div style={{ flex: 1 }}><b>📊 Excel ao vivo no OneDrive</b><div className="muted" style={{ fontSize: 12 }}>OneDrive/Kairotec/Kairotec.xlsx se atualiza sozinho. Mudou status, prazo ou criou linha na aba Tarefas? Volta para o app em até 5 min.</div></div>
        <Btn variant="sm" onClick={async () => { const u = await msExcelUrl(); if (u) window.open(u, '_blank'); else toast('A planilha aparece em instantes') }}>Abrir</Btn></label>
      <div className="row" style={{ justifyContent: 'flex-end' }}><Btn variant="sm ghost" onClick={() => { msDisconnect(); setOn(false); setSettings({ msOutlook: false, msExcel: false }); toast('Conta Microsoft desconectada') }}>Desconectar</Btn></div>
    </>}
  </Card>
}
