/*
 * Coisas do app Android:
 *  • botão voltar: fecha janelas, depois volta para o Início, e só então minimiza o app
 *  • aviso quando sai um APK novo (compara a data do APK instalado com a do Release "android")
 */
import { Capacitor } from '@capacitor/core'
import { App } from '@capacitor/app'

export const isNative = () => { try { return Capacitor.isNativePlatform() } catch { return false } }
export const APK_URL = 'https://github.com/mesferatus/mudar-nome-depois-/releases/download/android/Kairotec.apk'

/** Liga o botão voltar. `back()` devolve true se tratou (fechou algo ou mudou de tela). */
export function onBackButton(back: () => boolean) {
  if (!isNative()) return () => {}
  const h = App.addListener('backButton', () => { if (!back()) App.minimizeApp() })
  return () => { h.then(x => x.remove()) }
}

/** Há APK mais novo que o instalado? (o CI grava a data da compilação no versionName) */
export async function apkUpdateAvailable(): Promise<boolean> {
  if (!isNative()) return false
  try {
    const k = 'kairotec:apk-check', last = +(localStorage.getItem(k) ?? 0)
    if (Date.now() - last < 6 * 36e5) return false
    localStorage.setItem(k, String(Date.now()))
    const info = await App.getInfo()
    const built = Date.parse(info.version) // versionName = 2026-12-09T12:00:00Z
    if (isNaN(built)) return false
    const r = await fetch('https://api.github.com/repos/mesferatus/mudar-nome-depois-/releases/tags/android')
    if (!r.ok) return false
    const rel = await r.json() as { assets?: { name: string; updated_at: string }[] }
    const a = rel.assets?.find(x => x.name.endsWith('.apk'))
    return !!a && Date.parse(a.updated_at) - built > 30 * 60000
  } catch { return false }
}
