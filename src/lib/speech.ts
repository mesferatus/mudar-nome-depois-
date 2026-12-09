/*
 * A Kai fala em voz alta.
 *  • "navegador": voz do próprio aparelho (grátis, offline no celular e no Windows)
 *  • "elevenlabs": vozes realistas da ElevenLabs — usa a SUA chave, que fica só neste aparelho
 *    (nunca vai para backup, sincronização ou Excel).
 */
const K_KEY = 'kairotec:eleven-key'
const get = (k: string) => { try { return localStorage.getItem(k) ?? '' } catch { return '' } }
const set = (k: string, v: string) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k) } catch { /* ignore */ } }
export const elevenKey = () => get(K_KEY)
export const setElevenKey = (k: string) => set(K_KEY, k.trim())

/** Vozes multilíngues da biblioteca pública da ElevenLabs que falam bem português. */
export const ELEVEN_VOICES = [
  { id: 'EXAVITQu4vr4xnSDxMaL', nome: 'Sarah · suave' },
  { id: 'XrExE9yKIg1WjnnlVkGX', nome: 'Matilda · calorosa' },
  { id: 'pFZP5JQG7iQjIQuC4Bku', nome: 'Lily · doce' },
  { id: 'cgSgspJ2msm6clMCkdW9', nome: 'Jessica · animada' },
  { id: 'FGY2WhTYpPnrIDTdsKH5', nome: 'Laura · alegre' },
  { id: 'TX3LPaxmHKxFdv7VOQHJ', nome: 'Liam · masculina' },
]

/** Tira emojis, marcadores e símbolos para a fala ficar natural. */
export const speakable = (s: string) => s
  .replace(/\p{Extended_Pictographic}/gu, '').replace(/\u200d/g, '').replace(/\ufe0f/g, '')
  .replace(/^[•\-*]\s*/gm, '').replace(/[“”"#*_>`]/g, '').replace(/\n+/g, '. ').replace(/\s+/g, ' ').replace(/\s+\./g, '.').replace(/(\.\s*){2,}/g, '. ').trim()

let audio: HTMLAudioElement | null = null
const cache = new Map<string, string>() // frase → áudio já gerado (economiza créditos)

export function stopSpeaking() {
  try { window.speechSynthesis?.cancel() } catch { /* ignore */ }
  if (audio) { audio.pause(); audio = null }
}

function browserSpeak(text: string, rate = 1.05) {
  const ss = window.speechSynthesis; if (!ss) return false
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'pt-BR'; u.rate = rate; u.pitch = 1.15
  const vs = ss.getVoices().filter(v => v.lang.toLowerCase().startsWith('pt'))
  u.voice = vs.find(v => /female|feminina|francisca|maria|luciana|vitoria|thalita/i.test(v.name)) ?? vs.find(v => v.lang === 'pt-BR') ?? vs[0] ?? null
  ss.cancel(); ss.speak(u); return true
}

export async function speak(text: string, mode: 'off' | 'navegador' | 'elevenlabs' = 'navegador', voice = ELEVEN_VOICES[0].id): Promise<'ok' | 'fallback' | 'off'> {
  const t = speakable(text).slice(0, 600); if (!t || mode === 'off') return 'off'
  stopSpeaking()
  const key = elevenKey()
  if (mode === 'elevenlabs' && key) {
    try {
      const ck = voice + '|' + t
      let url = cache.get(ck)
      if (!url) {
        const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_64`, {
          method: 'POST', headers: { 'xi-api-key': key, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
          body: JSON.stringify({ text: t, model_id: 'eleven_flash_v2_5', language_code: 'pt', voice_settings: { stability: .45, similarity_boost: .8, style: .35 } }),
        })
        if (!r.ok) throw new Error(String(r.status))
        url = URL.createObjectURL(await r.blob())
        if (cache.size > 40) { const [k0, u0] = cache.entries().next().value!; URL.revokeObjectURL(u0); cache.delete(k0) }
        cache.set(ck, url)
      }
      audio = new Audio(url); await audio.play(); return 'ok'
    } catch { browserSpeak(t); return 'fallback' }
  }
  return browserSpeak(t) ? 'ok' : 'off'
}

/** Espera a Kai terminar de falar (para a conversa contínua voltar a ouvir). */
export async function whenSilent(maxMs = 30000): Promise<void> {
  const t0 = Date.now()
  await new Promise(r => setTimeout(r, 250))
  while (Date.now() - t0 < maxMs) {
    const a = audio && !audio.paused && !audio.ended
    const s = typeof speechSynthesis !== 'undefined' && (speechSynthesis.speaking || speechSynthesis.pending)
    if (!a && !s) return
    await new Promise(r => setTimeout(r, 200))
  }
}
