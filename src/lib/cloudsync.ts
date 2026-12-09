import type { Data } from './types'

/*
 * Sincronização entre aparelhos usando um Gist secreto da sua conta do GitHub.
 * O token fica só neste aparelho (nunca vai para backup, Excel ou OneDrive).
 */
const K_TOKEN = 'kairotec:sync-token', K_GIST = 'kairotec:sync-gist', K_BASE = 'kairotec:sync-base'
const FILE = 'kairotec-dados.json', API = 'https://api.github.com'

const get = (k: string) => { try { return localStorage.getItem(k) ?? undefined } catch { return undefined } }
const set = (k: string, v?: string) => { try { if (v === undefined) localStorage.removeItem(k); else localStorage.setItem(k, v) } catch { /* ignore */ } }
export const syncConnected = () => !!get(K_TOKEN) && !!get(K_GIST)

export async function gh(path: string, init: RequestInit = {}) {
  const r = await fetch(API + path, { ...init, headers: { Authorization: `Bearer ${get(K_TOKEN)}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json', ...init.headers } })
  if (r.status === 401) throw new Error('Token inválido ou expirado')
  if (!r.ok) throw new Error(`GitHub respondeu ${r.status}`)
  return r.json()
}

/** Conecta: acha o gist do Kairotec na conta (outro aparelho já criou?) ou cria um novo. */
export async function connectSync(token: string, local: Data): Promise<{ remote?: Data }> {
  set(K_TOKEN, token.trim())
  try {
    const list: { id: string; files: Record<string, unknown> }[] = await gh('/gists?per_page=100')
    const found = list.find(g => g.files[FILE])
    if (found) { set(K_GIST, found.id); return { remote: await pullRaw() } }
    const g = await gh('/gists', { method: 'POST', body: JSON.stringify({ description: 'Kairotec · dados (não apague)', public: false, files: { [FILE]: { content: JSON.stringify(local) } } }) })
    set(K_GIST, g.id); set(K_BASE, local.updatedAt); return {}
  } catch (e) { set(K_TOKEN); set(K_GIST); throw e }
}
export function disconnectSync() { set(K_TOKEN); set(K_GIST); set(K_BASE) }

async function pullRaw(): Promise<Data | undefined> {
  const g = await gh(`/gists/${get(K_GIST)}`)
  const f = g.files?.[FILE]; if (!f) return
  const txt = f.truncated ? await (await fetch(f.raw_url)).text() : f.content
  return JSON.parse(txt)
}

/**
 * Junta duas versões sem perder nada:
 *  • itens novos dos dois lados entram;
 *  • o que foi apagado em um aparelho (lista "apagados") some nos dois — nada "ressuscita";
 *  • notas: vale a edição mais recente (updatedAt); demais itens: vale o local;
 *  • hábitos: junta os dias marcados nos dois aparelhos; diário: um registro por dia.
 */
export function mergeData(local: Data, remote: Data): Data {
  const tomb = new Map<string, string>()
  ;[...(remote.apagados ?? []), ...(local.apagados ?? [])].forEach(x => { if ((tomb.get(x.id) ?? '') < x.at) tomb.set(x.id, x.at) })
  const alive = <T extends { id: string }>(xs: T[]) => xs.filter(x => !tomb.has(x.id))
  const byId = <T extends { id: string }>(a: T[] = [], b: T[] = [], pick: (l: T, r: T) => T = l => l) => {
    const m = new Map(b.map(x => [x.id, x])); a.forEach(x => { const r = m.get(x.id); m.set(x.id, r ? pick(x, r) : x) }); return alive([...m.values()])
  }
  const newer = <T extends { updatedAt?: string }>(l: T, r: T) => ((r.updatedAt ?? '') > (l.updatedAt ?? '') ? r : l)
  const diario = new Map((remote.diario ?? []).map(x => [x.date, x])); (local.diario ?? []).forEach(x => diario.set(x.date, x))
  const habitos = byId(local.habitos, remote.habitos, (l, r) => ({ ...l, days: [...new Set([...l.days, ...r.days])].sort() }))
  const apagados = [...tomb].map(([id, at]) => ({ id, at })).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 2000)
  return {
    ...remote, ...local,
    projects: byId(local.projects, remote.projects), tasks: byId(local.tasks, remote.tasks), events: byId(local.events, remote.events),
    notes: byId(local.notes, remote.notes, newer),
    lembretes: byId(local.lembretes, remote.lembretes, (l, r) => ({ ...l, done: l.done || r.done })),
    gastos: byId(local.gastos, remote.gastos), metas: byId(local.metas, remote.metas),
    habitos, diario: [...diario.values()], apagados,
    settings: { ...remote.settings, ...local.settings, kai: byId((local.settings.kai ?? []).map(k => ({ ...k, id: k.frase })), (remote.settings.kai ?? []).map(k => ({ ...k, id: k.frase }))).map(({ frase, intent }) => ({ frase, intent })), kaiXp: Math.max(local.settings.kaiXp ?? 0, remote.settings.kaiXp ?? 0), diasDeUso: [...new Set([...(local.settings.diasDeUso ?? []), ...(remote.settings.diasDeUso ?? [])])].sort().slice(-400) },
    updatedAt: new Date().toISOString(),
  }
}

/** Busca a versão da nuvem. Devolve os dados a aplicar (ou nada, se o local já está em dia). */
export async function pullSync(local: Data): Promise<Data | undefined> {
  if (!syncConnected()) return
  const remote = await pullRaw(); if (!remote) return
  const base = get(K_BASE) ?? ''
  if (remote.updatedAt <= base || remote.updatedAt === local.updatedAt) return
  set(K_BASE, remote.updatedAt)
  return local.updatedAt > base ? mergeData(local, remote) : remote
}

export async function pushSync(d: Data) {
  if (!syncConnected()) return
  await gh(`/gists/${get(K_GIST)}`, { method: 'PATCH', body: JSON.stringify({ files: { [FILE]: { content: JSON.stringify(d) } } }) })
  set(K_BASE, d.updatedAt)
}

// ---------------- código de pareamento (QR) ----------------
/** Gera o código que leva token + gist para outro aparelho. */
export function pairCode(): string | undefined {
  const t = get(K_TOKEN), g = get(K_GIST); if (!t || !g) return
  return 'KT1.' + btoa(JSON.stringify({ t, g })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
/** Lê um código de pareamento e conecta este aparelho. */
export function applyPairCode(code: string): boolean {
  const m = code.trim().match(/^KT1\.([\w-]+)$/); if (!m) return false
  try {
    const { t, g } = JSON.parse(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')))
    if (typeof t !== 'string' || typeof g !== 'string') return false
    set(K_TOKEN, t); set(K_GIST, g); set(K_BASE, ''); return true
  } catch { return false }
}
