import { createPersistedStore } from '@/lib/store'

/**
 * Built-in UI sounds, synthesized with the Web Audio API so there are no audio files to load.
 * The context is created and resumed on the first user gesture to respect autoplay rules.
 */
export const soundStore = createPersistedStore<{ on: boolean }>('bp.sound.v1', { on: true })

type WebkitWindow = Window & { webkitAudioContext?: typeof AudioContext }

let ctx: AudioContext | null = null
let master: GainNode | null = null
let lastHover = 0
let lastClick = 0
let noise: AudioBuffer | null = null

function ensure(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as WebkitWindow).webkitAudioContext
    if (!Ctor) return null
    ctx = new Ctor()
    master = ctx.createGain()
    master.gain.value = 0.6
    master.connect(ctx.destination)
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

/** Call from any user gesture so later sounds are allowed to play. */
export function unlockAudio() {
  ensure()
}

function ready(): AudioContext | null {
  if (!soundStore.get().on || document.hidden) return null
  const audio = ensure()
  return audio && audio.state === 'running' ? audio : null
}

function tone(audio: AudioContext, freq: number, at: number, length: number, gain: number, type: OscillatorType = 'sine') {
  if (!master) return
  const osc = audio.createOscillator()
  const amp = audio.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, at)
  amp.gain.setValueAtTime(0.0001, at)
  amp.gain.linearRampToValueAtTime(gain, at + 0.004)
  amp.gain.exponentialRampToValueAtTime(0.0001, at + length)
  osc.connect(amp)
  amp.connect(master)
  osc.start(at)
  osc.stop(at + length + 0.02)
}

/** A very short, soft crystalline pop for hover and touch. */
export function playHover() {
  const now = performance.now()
  if (now - lastHover < 90) return
  lastHover = now
  const audio = ready()
  if (!audio) return
  const t = audio.currentTime
  tone(audio, 1760, t, 0.09, 0.022)
  tone(audio, 2637, t + 0.02, 0.12, 0.016, 'triangle')
}

/** Frees the audio hardware while the tab is hidden. */
export function suspendAudio() {
  if (ctx && ctx.state === 'running') void ctx.suspend()
}

/** Wakes audio again when the tab is visible (only if it was already unlocked by a gesture). */
export function resumeAudio() {
  if (ctx && ctx.state === 'suspended') void ctx.resume()
}

/** A bright rising sparkle chime with a touch of glitter noise for clicks. */
export function playClick() {
  const now = performance.now()
  if (now - lastClick < 45) return
  lastClick = now
  const audio = ready()
  if (!audio || !master) return
  const t = audio.currentTime
  const notes = [1318.5, 1661.2, 1975.5, 2637]
  notes.forEach((freq, i) => {
    tone(audio, freq, t + i * 0.045, 0.32, 0.04 - i * 0.004, i % 2 ? 'triangle' : 'sine')
  })

  if (!noise || noise.sampleRate !== audio.sampleRate) {
    const length = Math.floor(audio.sampleRate * 0.14)
    noise = audio.createBuffer(1, length, audio.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length)
  }
  const source = audio.createBufferSource()
  const filter = audio.createBiquadFilter()
  const amp = audio.createGain()
  source.buffer = noise
  filter.type = 'highpass'
  filter.frequency.value = 6500
  amp.gain.value = 0.03
  source.connect(filter)
  filter.connect(amp)
  amp.connect(master)
  source.start(t + 0.02)
}

/** Short coin-style ping for scoring. */
export function playScore() {
  const audio = ready()
  if (!audio) return
  const t = audio.currentTime
  tone(audio, 1568, t, 0.1, 0.035, 'triangle')
  tone(audio, 2093, t + 0.06, 0.16, 0.035, 'triangle')
}

/** Low blip for a miss, crash or penalty. */
export function playBad() {
  const audio = ready()
  if (!audio) return
  const t = audio.currentTime
  tone(audio, 220, t, 0.16, 0.05, 'sawtooth')
  tone(audio, 165, t + 0.08, 0.2, 0.045, 'sawtooth')
}

/** Dice rattle: a few quick clicks. */
export function playDice() {
  const audio = ready()
  if (!audio) return
  const t = audio.currentTime
  for (let i = 0; i < 5; i += 1) tone(audio, 500 + Math.random() * 500, t + i * 0.055, 0.05, 0.03, 'square')
}

/** Victory arpeggio. */
export function playWin() {
  const audio = ready()
  if (!audio) return
  const t = audio.currentTime
  ;[523, 659, 784, 1047, 1319].forEach((freq, i) => tone(audio, freq, t + i * 0.09, 0.3, 0.04, 'triangle'))
}
