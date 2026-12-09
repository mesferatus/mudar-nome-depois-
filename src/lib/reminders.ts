import { Capacitor } from '@capacitor/core'
import { eventsOn } from './recur'
import { useEffect } from 'react'
import type { Data } from './types'
import { iso, toMin } from './date'

/** Lembretes do navegador: 10 min antes de eventos e resumo das entregas do dia (uma vez por dia). */
export function useReminders(data: Data) {
  useEffect(() => {
    if (!data.settings.reminders || !('Notification' in window) || Notification.permission !== 'granted') return
    const seen = (k: string) => { try { if (localStorage.getItem(k)) return true; localStorage.setItem(k, '1') } catch { /* ignore */ } return false }
    const tick = () => {
      const now = new Date(), today = iso(now), m = now.getHours() * 60 + now.getMinutes()
      for (const e of eventsOn(data.events, today)) {
        const diff = toMin(e.start) - m
        if (e.date === today && diff >= 0 && diff <= 10 && !seen(`kt:rem:${e.id}:${today}`))
          new Notification(`Em ${diff} min · ${e.title}`, { body: `${e.start}–${e.end}${e.location ? ` · ${e.location}` : ''}`, icon: '/icon-192.png', tag: e.id })
      }
      const due = data.tasks.filter(t => t.due === today && t.status !== 'done')
      if (due.length && now.getHours() >= 8 && !seen(`kt:rem:day:${today}`))
        new Notification(`${due.length} entrega(s) para hoje`, { body: due.slice(0, 4).map(t => `• ${t.title}`).join('\n'), icon: '/icon-192.png', tag: 'day' })
    }
    tick(); const i = setInterval(tick, 30000); return () => clearInterval(i)
  }, [data])
}

/*
 * Lembretes da Kai ("me lembra de… às 15h").
 * Com o app aberto: aviso na tela + som + notificação. No app Android: também agenda uma
 * notificação do sistema, que chega mesmo com o app fechado.
 */
type Lembrete = NonNullable<Data['lembretes']>[number]
const nid = (s: string) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h) % 2147483000 }

export async function scheduleNative(list: Lembrete[]) {
  try {
    if (!Capacitor.isNativePlatform()) return
    const { LocalNotifications } = await import('@capacitor/local-notifications')
    if ((await LocalNotifications.requestPermissions()).display !== 'granted') return
    const future = list.filter(l => !l.done && new Date(l.at).getTime() > Date.now() + 5000)
    const pending = (await LocalNotifications.getPending()).notifications.map(n => n.id)
    const want = future.map(l => nid(l.id)), drop = pending.filter(id => !want.includes(id))
    if (drop.length) await LocalNotifications.cancel({ notifications: drop.map(id => ({ id })) })
    const add = future.filter(l => !pending.includes(nid(l.id)))
    if (add.length) await LocalNotifications.schedule({ notifications: add.map(l => ({ id: nid(l.id), title: '🔔 Kai lembrando', body: l.texto, schedule: { at: new Date(l.at), allowWhileIdle: true } })) })
  } catch { /* sem plugin (navegador) */ }
}

export function useKaiReminders(data: Data, fire: (l: Lembrete) => void) {
  useEffect(() => {
    const tick = () => { const now = Date.now(); for (const l of data.lembretes ?? []) if (!l.done && new Date(l.at).getTime() <= now) fire(l) }
    tick(); const i = setInterval(tick, 15000); return () => clearInterval(i)
  }, [data.lembretes, fire])
  useEffect(() => { scheduleNative(data.lembretes ?? []) }, [data.lembretes])
}
