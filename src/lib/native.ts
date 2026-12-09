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
    // APKs antigos não têm o plugin App nem versão com data: são sempre "velhos"
    let built = NaN
    try { built = Date.parse((await App.getInfo()).version) } catch { /* plugin ausente = APK antigo */ }
    if (isNaN(built)) return true
    const r = await fetch('https://api.github.com/repos/mesferatus/mudar-nome-depois-/releases/tags/android')
    if (!r.ok) return false
    const rel = await r.json() as { assets?: { name: string; updated_at: string }[] }
    const a = rel.assets?.find(x => x.name.endsWith('.apk'))
    return !!a && Date.parse(a.updated_at) - built > 30 * 60000
  } catch { return false }
}

/** Tela pedida por um atalho do ícone (assistente | nova | agenda). Lido uma vez. */
export async function takeShortcut(): Promise<string | null> {
  if (!isNative()) return null
  try {
    const { Preferences } = await import('@capacitor/preferences')
    const { value } = await Preferences.get({ key: 'atalho' })
    if (value) await Preferences.remove({ key: 'atalho' })
    return value
  } catch { return null }
}

/** Texto compartilhado de outro app (Android → Compartilhar → Kairotec). Lido uma vez e apagado. */
export async function takeShared(): Promise<string | null> {
  if (!isNative()) return null
  try {
    const { Preferences } = await import('@capacitor/preferences')
    const { value } = await Preferences.get({ key: 'shared' })
    if (!value) return null
    await Preferences.remove({ key: 'shared' })
    return value
  } catch { return null }
}
