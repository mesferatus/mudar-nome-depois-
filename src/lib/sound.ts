/*
 * Sons fofinhos do Kairotec, sintetizados na hora (Web Audio) — nenhum arquivo, nada pesado.
 * Liga/desliga em Ajustes → Você. Volume baixinho de propósito.
 */
type Name = 'pop' | 'tap' | 'chime' | 'fanfare' | 'boing' | 'whoosh' | 'tick' | 'ding' | 'send' | 'coin'
let on = true
let ctx: AudioContext | null = null
export const setSoundOn = (v: boolean) => { on = v }

function ac() {
  if (!ctx) { const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext; if (!C) return null; ctx = new C() }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  return ctx
}
function tone(freq: number, at: number, dur: number, type: OscillatorType = 'sine', vol = .08, slide?: number) {
  const c = ac(); if (!c) return
  const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain()
  o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur)
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + dur)
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + .05)
}
function noise(at: number, dur: number, vol = .03) {
  const c = ac(); if (!c) return
  const t = c.currentTime + at, len = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len)
  const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1800
  s.buffer = buf; g.gain.value = vol; s.connect(f).connect(g).connect(c.destination); s.start(t)
}

export function play(n: Name) {
  if (!on || typeof window === 'undefined') return
  try {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches && n !== 'tap') { /* respeita quem prefere menos estímulo */ }
    switch (n) {
      case 'pop': tone(660, 0, .09, 'sine', .09, 990); tone(1320, .06, .12, 'triangle', .05); break
      case 'coin': tone(988, 0, .08, 'square', .03); tone(1319, .07, .25, 'square', .03); break
      case 'tap': tone(880, 0, .05, 'sine', .035); break
      case 'send': tone(520, 0, .08, 'sine', .06, 780); break
      case 'chime': [784, 988, 1175, 1568].forEach((f, i) => tone(f, i * .09, .35, 'triangle', .06)); break
      case 'fanfare': [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i * .1, .28, 'triangle', .07)); break
      case 'boing': tone(300, 0, .25, 'sine', .08, 620); tone(620, .12, .18, 'sine', .04, 420); break
      case 'whoosh': noise(0, .35, .05); tone(400, 0, .35, 'sine', .03, 900); break
      case 'tick': noise(0, .025, .05); break
      case 'ding': tone(1568, 0, .5, 'sine', .07); tone(2093, .02, .6, 'sine', .03); break
    }
  } catch { /* sem áudio */ }
}
