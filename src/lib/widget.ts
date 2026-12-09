/** Dados do widget do Android (tela inicial): saudação + tarefas de hoje. Só roda no app Android. */
import { Capacitor } from '@capacitor/core'
import type { Data } from './types'
import { eventsOn } from './recur'

let last = ''
const eventsBetween = (d: Data, a: string, b: string) => {
  const out: { t: string; d: string; s: string }[] = []
  for (let x = new Date(a + 'T12:00'); x.toISOString().slice(0, 10) <= b; x.setDate(x.getDate() + 1)) {
    const ds = x.toISOString().slice(0, 10)
    eventsOn(d.events, ds).sort((p, q) => p.start.localeCompare(q.start)).forEach(e => out.push({ t: e.title, d: ds, s: e.start }))
  }
  return out
}
export async function updateWidget(d: Data) {
  try {
    if (!Capacitor.isNativePlatform()) return
    const now = new Date(), t = now.toISOString().slice(0, 10), h = now.getHours()
    const hoje = d.tasks.filter(x => x.status !== 'done' && x.due && x.due <= t).sort((a, b) => (a.due ?? '').localeCompare(b.due ?? ''))
    const lim = new Date(now.getTime() + 14 * 864e5).toISOString().slice(0, 10)
    const atras = hoje.filter(x => x.due! < t).length
    const payload = JSON.stringify({
      hello: `${h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'}${d.settings.userName ? `, ${d.settings.userName.split(' ')[0]}` : ''}!`,
      sub: hoje.length ? `${hoje.length} para hoje${atras ? ` · ${atras} atrasada${atras > 1 ? 's' : ''}` : ''}` : 'Dia livre ✿',
      tasks: hoje.map(x => x.title),
      // o widget recalcula sozinho a partir disto (próximos 14 dias)
      name: d.settings.userName?.split(' ')[0] ?? '',
      items: d.tasks.filter(x => x.status !== 'done' && x.due && x.due <= lim).sort((a, b) => a.due!.localeCompare(b.due!)).slice(0, 60).map(x => ({ t: x.title, d: x.due })),
      events: eventsBetween(d, t, lim).slice(0, 60),
    })
    if (payload === last) return
    last = payload
    const { Preferences } = await import('@capacitor/preferences')
    await Preferences.set({ key: 'widget', value: payload })
  } catch { /* fora do Android */ }
}
