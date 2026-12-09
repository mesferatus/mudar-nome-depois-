/*
 * Backup automático semanal.
 *  • Guarda até 6 cópias no próprio aparelho (IndexedDB), uma por semana.
 *  • No app de PC (.exe), grava também um arquivo em Documentos\Kairotec\Backups.
 * Assim nada se perde mesmo se a sincronização ou o token pararem de funcionar.
 */
import type { Data } from './types'
import { kvGet, kvSet } from './idb'

export interface Backup { at: string; size: number; data: Data }
const KEY = 'backups', KEEP = 6, WEEK = 7 * 864e5

export const listBackups = async () => ((await kvGet<Backup[]>(KEY).catch(() => undefined)) ?? [])

export async function makeBackup(d: Data, force = false): Promise<Backup | null> {
  const all = await listBackups()
  if (!force && all[0] && Date.now() - new Date(all[0].at).getTime() < WEEK) return null
  const json = JSON.stringify(d), b: Backup = { at: new Date().toISOString(), size: json.length, data: JSON.parse(json) }
  await kvSet(KEY, [b, ...all].slice(0, KEEP))
  try { await window.kairotecDesktop?.backup?.(json) } catch { /* sem arquivo, segue só no aparelho */ }
  return b
}
