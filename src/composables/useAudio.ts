import { settings } from './useSettings'

/**
 * Web Audio 合成音效 — 无音频文件。
 * AudioContext 惰性创建（首次用户手势时调用 ensureAudio()）。
 */

let ctx: AudioContext | null = null
let noiseBuffer: AudioBuffer | null = null

export function ensureAudio(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return null
    ctx = new AC()
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

function tone(
  freq: number,
  dur = 0.08,
  type: OscillatorType = 'square',
  vol = 0.12,
  slideTo?: number,
) {
  if (!settings.soundOn) return
  const c = ensureAudio()
  if (!c) return
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, c.currentTime)
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur)
  g.gain.setValueAtTime(vol, c.currentTime)
  g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur)
  o.connect(g).connect(c.destination)
  o.start()
  o.stop(c.currentTime + dur)
}

function noise(dur = 0.2, vol = 0.18) {
  if (!settings.soundOn) return
  const c = ensureAudio()
  if (!c) return
  if (!noiseBuffer) {
    noiseBuffer = c.createBuffer(1, c.sampleRate * 0.3, c.sampleRate)
    const data = noiseBuffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  const src = c.createBufferSource()
  src.buffer = noiseBuffer
  const g = c.createGain()
  g.gain.setValueAtTime(vol, c.currentTime)
  g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur)
  const f = c.createBiquadFilter()
  f.type = 'lowpass'
  f.frequency.setValueAtTime(2200, c.currentTime)
  f.frequency.exponentialRampToValueAtTime(220, c.currentTime + dur)
  src.connect(f).connect(g).connect(c.destination)
  src.start()
  src.stop(c.currentTime + dur)
}

export const sfx = {
  /** 正确按键 — 音高随连击上升 */
  correct(combo: number) {
    tone(620 + Math.min(combo, 30) * 12, 0.06, 'triangle', 0.1)
  },
  wrong() {
    tone(150, 0.18, 'sawtooth', 0.14, 90)
  },
  wordDone() {
    tone(523, 0.07, 'square', 0.1)
    setTimeout(() => tone(784, 0.1, 'square', 0.1), 70)
  },
  shoot() {
    tone(880, 0.08, 'sawtooth', 0.08, 220)
  },
  explode() {
    noise(0.22, 0.2)
    tone(120, 0.18, 'sawtooth', 0.1, 50)
  },
  hit() {
    tone(220, 0.15, 'sawtooth', 0.16, 60)
    noise(0.15, 0.14)
  },
  levelClear() {
    const seq = [523, 659, 784, 1047]
    seq.forEach((f, i) => setTimeout(() => tone(f, 0.12, 'square', 0.1), i * 110))
  },
  gameOver() {
    tone(440, 0.6, 'sawtooth', 0.14, 110)
  },
  tick() {
    tone(440, 0.05, 'square', 0.06)
  },
  go() {
    tone(880, 0.15, 'square', 0.1)
  },
}
