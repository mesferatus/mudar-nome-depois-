/*
 * Conta Microsoft direto (Outlook + OneDrive/Excel) pelo Microsoft Graph.
 *
 * Login por CÓDIGO DE DISPOSITIVO: o app mostra um código, você abre microsoft.com/devicelogin,
 * digita o código e entra com a sua conta. Nada de senha no app.
 * Precisa de um "ID do aplicativo" (grátis): portal.azure.com → Registros de aplicativo → Novo registro
 * → "Contas em qualquer diretório e pessoais" → Autenticação → "Permitir fluxos de cliente público" = Sim.
 * O ID e os tokens ficam SÓ neste aparelho (nunca vão para backup, sincronização ou Excel).
 */
import type { Data } from './types'
import { fromOutlook, mergeOutlook, type OutlookItem } from './outlook'

const K_CLIENT = 'kairotec:ms-client', K_TOKEN = 'kairotec:ms-token', K_ETAG = 'kairotec:ms-xlsx-etag'
const SCOPE = 'offline_access User.Read Calendars.Read Files.ReadWrite'
const AUTH = 'https://login.microsoftonline.com/common/oauth2/v2.0', GRAPH = 'https://graph.microsoft.com/v1.0'
export const XLSX_PATH = 'Kairotec/Kairotec.xlsx'

const get = (k: string) => { try { return localStorage.getItem(k) ?? '' } catch { return '' } }
const set = (k: string, v: string) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k) } catch { /* ignore */ } }
type Tok = { access: string; refresh: string; exp: number; nome?: string }
const tok = (): Tok | null => { try { return JSON.parse(get(K_TOKEN) || 'null') } catch { return null } }

export const msClientId = () => get(K_CLIENT)
export const setMsClientId = (id: string) => set(K_CLIENT, id.trim())
export const msConnected = () => !!tok()?.refresh
export const msUser = () => tok()?.nome
export function msDisconnect() { set(K_TOKEN, ''); set(K_ETAG, '') }

/** fetch que funciona no app de PC (sem bloqueio de CORS) e no navegador/celular. */
async function http(url: string, init: { method?: string; headers?: Record<string, string>; body?: string; bytes?: Uint8Array; wantBytes?: boolean } = {}) {
  const desk = window.kairotecDesktop
  if (desk) {
    const b64 = init.bytes ? btoa(Array.from(init.bytes, c => String.fromCharCode(c)).join('')) : undefined
    const r = await desk.fetch({ url, method: init.method, headers: init.headers, body: init.body, bodyBase64: b64, wantBase64: init.wantBytes })
    return { ok: r.ok, status: r.status, text: r.text, bytes: r.base64 ? Uint8Array.from(atob(r.base64), c => c.charCodeAt(0)) : undefined }
  }
  const r = await fetch(url, { method: init.method, headers: init.headers, body: init.bytes ? new Blob([init.bytes]) : init.body })
  if (init.wantBytes) return { ok: r.ok, status: r.status, text: '', bytes: new Uint8Array(await r.arrayBuffer()) }
  return { ok: r.ok, status: r.status, text: await r.text() }
}
const form = (o: Record<string, string>) => Object.entries(o).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')
const FORM = { 'Content-Type': 'application/x-www-form-urlencoded' }

export interface DeviceCode { user_code: string; device_code: string; verification_uri: string; interval: number; expires_in: number; message: string }
/** Passo 1: pede o código para você digitar em microsoft.com/devicelogin */
export async function msStartLogin(): Promise<DeviceCode> {
  const id = msClientId(); if (!id) throw new Error('Cole primeiro o ID do aplicativo (veja o passo a passo).')
  const r = await http(`${AUTH}/devicecode`, { method: 'POST', headers: FORM, body: form({ client_id: id, scope: SCOPE }) })
  const j = JSON.parse(r.text || '{}')
  if (!r.ok) throw new Error(j.error_description?.split('\r\n')[0] ?? `A Microsoft respondeu ${r.status}`)
  return j
}
/** Passo 2: espera você entrar com a conta (checa a cada poucos segundos). */
export async function msWaitLogin(dc: DeviceCode, cancelled: () => boolean): Promise<void> {
  const end = Date.now() + dc.expires_in * 1000
  while (Date.now() < end && !cancelled()) {
    await new Promise(r => setTimeout(r, (dc.interval || 5) * 1000))
    const r = await http(`${AUTH}/token`, { method: 'POST', headers: FORM, body: form({ client_id: msClientId(), grant_type: 'urn:ietf:params:oauth:grant-type:device_code', device_code: dc.device_code }) })
    const j = JSON.parse(r.text || '{}')
    if (r.ok) { save(j); try { const me = await graph('/me?$select=displayName,mail,userPrincipalName'); const t = tok()!; set(K_TOKEN, JSON.stringify({ ...t, nome: me.mail ?? me.userPrincipalName ?? me.displayName })) } catch { /* ignore */ } return }
    if (j.error !== 'authorization_pending' && j.error !== 'slow_down') throw new Error(j.error_description?.split('\r\n')[0] ?? j.error ?? 'Falha no login')
  }
  if (!cancelled()) throw new Error('O código expirou — tente de novo.')
}
function save(j: { access_token: string; refresh_token?: string; expires_in: number }) {
  const old = tok()
  set(K_TOKEN, JSON.stringify({ access: j.access_token, refresh: j.refresh_token ?? old?.refresh ?? '', exp: Date.now() + (j.expires_in - 120) * 1000, nome: old?.nome }))
}
async function access(): Promise<string> {
  const t = tok(); if (!t) throw new Error('Conta Microsoft não conectada')
  if (Date.now() < t.exp) return t.access
  const r = await http(`${AUTH}/token`, { method: 'POST', headers: FORM, body: form({ client_id: msClientId(), grant_type: 'refresh_token', refresh_token: t.refresh, scope: SCOPE }) })
  const j = JSON.parse(r.text || '{}')
  if (!r.ok) { if (j.error === 'invalid_grant') msDisconnect(); throw new Error('Sessão da Microsoft expirou — conecte de novo') }
  save(j); return j.access_token
}
async function graph(path: string, init: { method?: string; headers?: Record<string, string>; body?: string; bytes?: Uint8Array } = {}) {
  const r = await http(GRAPH + path, { ...init, headers: { Authorization: `Bearer ${await access()}`, ...init.headers } })
  if (!r.ok) throw new Error(`Microsoft Graph respondeu ${r.status}${r.status === 403 ? ' (sua empresa pode ter bloqueado este acesso)' : ''}`)
  return r.text ? JSON.parse(r.text) : {}
}

// ---------------- Outlook (agenda) ----------------
/** Traz a agenda da conta (7 dias para trás, 60 para frente). */
export async function msSyncCalendar(d: Data): Promise<{ data: Data; count: number }> {
  const a = new Date(Date.now() - 7 * 864e5).toISOString(), b = new Date(Date.now() + 60 * 864e5).toISOString()
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
  let url: string | undefined = `/me/calendarView?startDateTime=${a}&endDateTime=${b}&$top=200&$select=id,subject,start,end,location,isAllDay,showAs,isCancelled`
  const items: OutlookItem[] = []
  for (let page = 0; url && page < 10; page++) {
    const j = await graph(url, { headers: { Prefer: `outlook.timezone="${tz}"` } })
    for (const e of j.value ?? []) {
      if (e.isCancelled) continue
      items.push({ id: e.id, subject: e.subject ?? '(sem título)', start: e.start.dateTime, end: e.end.dateTime, location: e.location?.displayName || undefined, allDay: e.isAllDay, busy: e.showAs === 'free' ? 0 : 2 })
    }
    url = j['@odata.nextLink']?.replace(GRAPH, '')
  }
  const fresh = fromOutlook(items)
  return { data: { ...mergeOutlook(d, fresh, 'outlook'), settings: { ...d.settings, lastOutlookSync: new Date().toISOString() } }, count: fresh.length }
}

// ---------------- Excel no OneDrive (ao vivo) ----------------
/** Envia a planilha para o OneDrive (substitui). Guarda a etiqueta para saber se você editou lá depois. */
export async function msUploadExcel(blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  const j = await graph(`/me/drive/root:/${XLSX_PATH}:/content`, { method: 'PUT', headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }, bytes })
  set(K_ETAG, j.eTag ?? ''); return j.webUrl as string | undefined
}
/** Se a planilha foi editada no Excel (outra etiqueta), baixa para aplicar as mudanças no app. */
export async function msPullExcel(): Promise<Uint8Array | undefined> {
  const meta = await graph(`/me/drive/root:/${XLSX_PATH}?$select=eTag,webUrl`).catch(() => null)
  if (!meta?.eTag || meta.eTag === get(K_ETAG)) return
  const r = await http(`${GRAPH}/me/drive/root:/${XLSX_PATH}:/content`, { headers: { Authorization: `Bearer ${await access()}` }, wantBytes: true })
  if (!r.ok || !r.bytes) return
  set(K_ETAG, meta.eTag); return r.bytes
}
export async function msExcelUrl() { return (await graph(`/me/drive/root:/${XLSX_PATH}?$select=webUrl`).catch(() => null))?.webUrl as string | undefined }
