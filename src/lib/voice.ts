/*
 * Ditado por voz pelo próprio navegador (Chrome/Edge, PC e celular), em português, sem custo.
 * Onde não existir (alguns apps Android), dá para usar o 🎤 do teclado do celular, que funciona em qualquer campo.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { Capacitor } from '@capacitor/core'
import { SpeechRecognition as Native } from '@capacitor-community/speech-recognition'

const native = () => { try { return Capacitor.isNativePlatform() } catch { return false } }
export const voiceSupported = () => native() || (typeof window !== 'undefined' && !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition))

/** No app Android: usa o reconhecimento de voz do próprio celular (janelinha do Google). */
function listenNative(onText: (finalText: string, interim: string) => void, onEnd: (err?: string) => void) {
  let cancelled = false
  ;(async () => {
    try {
      const perm = await Native.requestPermissions()
      if (perm.speechRecognition !== 'granted') return onEnd('permissao')
      const r = await Native.start({ language: 'pt-BR', maxResults: 1, popup: true, partialResults: false, prompt: 'Fale com a Kai…' })
      if (!cancelled && r?.matches?.[0]) onText(r.matches[0], '')
      onEnd()
    } catch (e) { onEnd(cancelled ? undefined : String((e as Error)?.message ?? e)) }
  })()
  return () => { cancelled = true; Native.stop().catch(() => {}); onEnd() }
}

export function listen(onText: (finalText: string, interim: string) => void, onEnd: (err?: string) => void) {
  if (native()) return listenNative(onText, onEnd)
  const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
  if (!SR) { onEnd('sem-suporte'); return () => {} }
  // no PC o ditado do navegador manda o áudio para o servidor do Chrome/Edge: sem internet não funciona
  if (!navigator.onLine) { onEnd('offline'); return () => {} }
  const r = new SR()
  r.lang = 'pt-BR'; r.continuous = true; r.interimResults = true
  let stopped = false
  r.onresult = (e: any) => {
    let fin = '', inter = ''
    for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript; if (e.results[i].isFinal) fin += t; else inter += t }
    onText(fin, inter)
  }
  r.onerror = (e: any) => { if (e.error !== 'no-speech' && e.error !== 'aborted') { stopped = true; onEnd(e.error === 'not-allowed' ? 'permissao' : e.error === 'network' ? 'offline' : e.error) } }
  r.onend = () => { if (!stopped) { try { r.start() } catch { onEnd() } } } // continua ouvindo até você parar
  r.start()
  return () => { stopped = true; try { r.stop() } catch { /* ignore */ } onEnd() }
}

/** Mensagem clara para cada problema do ditado. */
export function voiceError(err?: string): string | undefined {
  if (!err) return
  if (err === 'permissao') return '🎤 Libere o microfone para o Kairotec (ícone de cadeado na barra de endereço ou nas configurações do app).'
  if (err === 'offline') return '📡 O ditado do PC precisa de internet. Sem rede, use o Win+H do Windows ou o 🎤 do teclado do celular.'
  if (err === 'sem-suporte') return 'Este navegador não tem ditado. Use o Chrome ou o Edge, ou o 🎤 do teclado do celular.'
  if (err === 'audio-capture') return '🎤 Nenhum microfone encontrado.'
  return 'O ditado parou — toque de novo.'
}
