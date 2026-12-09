/*
 * Lista compartilhada AO VIVO (ex.: compras com outra pessoa).
 * Usa a mesma conta do GitHub da sincronização: cada lista vira um Gist secreto.
 * Quem recebe o link vê a lista se atualizando sozinha (sem instalar nada e sem login).
 */
import { gh, syncConnected } from './cloudsync'
import type { Task } from './types'

const FILE = 'kairotec-lista.json'
export type SharedList = { title: string; items: { text: string; done: boolean }[]; at: string; by?: string }
export const canShareLive = () => syncConnected()

const payload = (t: Task, by?: string): SharedList => ({ title: t.title, items: (t.checklist ?? []).map(c => ({ text: c.text, done: c.done })), at: new Date().toISOString(), by })

export async function createShared(t: Task, by?: string): Promise<string> {
  const g = await gh('/gists', { method: 'POST', body: JSON.stringify({ description: `Kairotec · lista “${t.title}”`, public: false, files: { [FILE]: { content: JSON.stringify(payload(t, by)) } } }) })
  return g.id as string
}
export async function updateShared(id: string, t: Task, by?: string) {
  await gh(`/gists/${id}`, { method: 'PATCH', body: JSON.stringify({ files: { [FILE]: { content: JSON.stringify(payload(t, by)) } } }) })
}
export async function stopShared(id: string) { await gh(`/gists/${id}`, { method: 'DELETE' }).catch(() => {}) }

/** Para quem abriu o link: lê a lista (sem login). */
export async function readShared(id: string): Promise<SharedList | null> {
  const r = await fetch(`https://api.github.com/gists/${encodeURIComponent(id)}`, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' })
  if (!r.ok) return null
  const g = await r.json(); const f = g.files?.[FILE]; if (!f) return null
  return JSON.parse(f.truncated ? await (await fetch(f.raw_url)).text() : f.content)
}
export const shareUrl = (base: string, id: string) => `${base}?lista=${id}`
