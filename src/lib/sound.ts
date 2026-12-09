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

/*
 * Som ambiente para o foco (chuva, café, mar) — ruído sintetizado e filtrado, sem arquivos de áudio.
 * Toca mesmo com os "sons do app" desligados (é você que liga). Devolve a função que para.
 */
export type Ambient = 'chuva' | 'cafe' | 'mar'
export function ambient(kind: Ambient, vol = .5): () => void {
  const c = ac(); if (!c) return () => {}
  const len = c.sampleRate * 4, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0)
  let b0 = 0, b1 = 0, b2 = 0, last = 0
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1
    if (kind === 'mar' || kind === 'cafe') { last = (last + .02 * w) / 1.02; d[i] = last * 3.5 } // ruído marrom (grave)
    else { b0 = .99765 * b0 + w * .099; b1 = .963 * b1 + w * .2965; b2 = .57 * b2 + w * 1.0526; d[i] = (b0 + b1 + b2 + w * .1848) * .2 } // ruído rosa (chuva)
  }
  const src = c.createBufferSource(); src.buffer = buf; src.loop = true
  const f = c.createBiquadFilter(), g = c.createGain(), master = c.createGain()
  f.type = kind === 'chuva' ? 'highpass' : 'lowpass'; f.frequency.value = kind === 'chuva' ? 900 : kind === 'cafe' ? 700 : 500
  g.gain.value = kind === 'chuva' ? .5 : .9
  master.gain.setValueAtTime(0, c.currentTime); master.gain.linearRampToValueAtTime(vol * .35, c.currentTime + 1.5)
  src.connect(f).connect(g).connect(master).connect(c.destination); src.start()
  // mar: ondas (volume sobe e desce devagar)
  let lfo: OscillatorNode | undefined
  if (kind === 'mar') { lfo = c.createOscillator(); const lg = c.createGain(); lfo.frequency.value = .09; lg.gain.value = .45; lfo.connect(lg).connect(g.gain); lfo.start() }
  // detalhes: gotas na chuva, xícaras no café
  const iv = setInterval(() => {
    if (kind === 'chuva' && Math.random() < .5) { const t = c.currentTime, o = c.createOscillator(), gg = c.createGain(); o.frequency.value = 1800 + Math.random() * 2400; gg.gain.setValueAtTime(vol * .012, t); gg.gain.exponentialRampToValueAtTime(.0001, t + .05); o.connect(gg).connect(master); o.start(t); o.stop(t + .06) }
    if (kind === 'cafe' && Math.random() < .12) { const t = c.currentTime + Math.random(); [2600, 3900].forEach((fq, k) => { const o = c.createOscillator(), gg = c.createGain(); o.frequency.value = fq; gg.gain.setValueAtTime(vol * .02 / (k + 1), t); gg.gain.exponentialRampToValueAtTime(.0001, t + .25); o.connect(gg).connect(master); o.start(t); o.stop(t + .3) }) }
  }, 220)
  return () => {
    clearInterval(iv); const t = c.currentTime
    master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(master.gain.value, t); master.gain.linearRampToValueAtTime(0, t + .8)
    setTimeout(() => { try { src.stop(); lfo?.stop() } catch { /* ignore */ } }, 900)
  }
}
