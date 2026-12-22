let ctx: AudioContext | undefined
let on = true
export const setSound = (v: boolean) => { on = v }

const note = (freq: number, at: number, len: number, type: OscillatorType = 'triangle', vol = 0.12) => {
  if (!ctx) return
  const o = ctx.createOscillator()
  const g = ctx.createGain()
  o.type = type
  o.frequency.value = freq
  g.gain.setValueAtTime(0, ctx.currentTime + at)
  g.gain.linearRampToValueAtTime(vol, ctx.currentTime + at + 0.015)
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + len)
  o.connect(g).connect(ctx.destination)
  o.start(ctx.currentTime + at)
  o.stop(ctx.currentTime + at + len + 0.02)
}

export const play = (what: 'right' | 'wrong' | 'rest' | 'finish', run = 0) => {
  if (!on) return
  try {
    ctx ??= new AudioContext()
    ctx.resume().catch(() => { /* no sound device */ })
    if (what === 'right') { const up = Math.min(run, 6) * 40; note(520 + up, 0, 0.14); note(780 + up, 0.09, 0.22) }
    if (what === 'wrong') { note(220, 0, 0.2, 'sine', 0.14); note(174, 0.12, 0.28, 'sine', 0.14) }
    if (what === 'rest') [392, 523, 659].forEach((f, i) => note(f, i * 0.1, 0.25))
    if (what === 'finish') [523, 659, 784, 1047, 784, 1047].forEach((f, i) => note(f, i * 0.12, 0.35))
  } catch { /* no sound available, carry on */ }
}

export const buzz = (ok: boolean) => { if (on) try { navigator.vibrate?.(ok ? 18 : [30, 50, 30]) } catch { /* not supported */ } }
