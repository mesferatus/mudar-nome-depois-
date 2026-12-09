/** Dados do widget do Android (tela inicial): saudação + tarefas de hoje. Só roda no app Android. */
import { Capacitor } from '@capacitor/core'
import type { Data } from './types'

let last = ''
export async function updateWidget(d: Data) {
  try {
    if (!Capacitor.isNativePlatform()) return
    const now = new Date(), t = now.toISOString().slice(0, 10), h = now.getHours()
    const hoje = d.tasks.filter(x => x.status !== 'done' && x.due && x.due <= t).sort((a, b) => (a.due ?? '').localeCompare(b.due ?? ''))
    const atras = hoje.filter(x => x.due! < t).length
    const payload = JSON.stringify({
      hello: `${h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'}${d.settings.userName ? `, ${d.settings.userName.split(' ')[0]}` : ''}!`,
      sub: hoje.length ? `${hoje.length} para hoje${atras ? ` · ${atras} atrasada${atras > 1 ? 's' : ''}` : ''}` : 'Dia livre ✿',
      tasks: hoje.map(x => x.title),
    })
    if (payload === last) return
    last = payload
    const { Preferences } = await import('@capacitor/preferences')
    await Preferences.set({ key: 'widget', value: payload })
  } catch { /* fora do Android */ }
}
