/*
 * Ditado por voz pelo próprio navegador (Chrome/Edge, PC e celular), em português, sem custo.
 * Onde não existir (alguns apps Android), dá para usar o 🎤 do teclado do celular, que funciona em qualquer campo.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
export const voiceSupported = () => typeof window !== 'undefined' && !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition)

export function listen(onText: (finalText: string, interim: string) => void, onEnd: (err?: string) => void) {
  const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
  if (!SR) { onEnd('sem-suporte'); return () => {} }
  const r = new SR()
  r.lang = 'pt-BR'; r.continuous = true; r.interimResults = true
  let stopped = false
  r.onresult = (e: any) => {
    let fin = '', inter = ''
    for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript; if (e.results[i].isFinal) fin += t; else inter += t }
    onText(fin, inter)
  }
  r.onerror = (e: any) => { if (e.error !== 'no-speech' && e.error !== 'aborted') { stopped = true; onEnd(e.error === 'not-allowed' ? 'permissao' : e.error) } }
  r.onend = () => { if (!stopped) { try { r.start() } catch { onEnd() } } } // continua ouvindo até você parar
  r.start()
  return () => { stopped = true; try { r.stop() } catch { /* ignore */ } onEnd() }
}
