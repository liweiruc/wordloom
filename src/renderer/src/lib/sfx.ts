import { useCallback } from 'react'
import { useApp } from './useApp'

// Sound effects, synthesized with the Web Audio API: no audio files to download, so they work
// offline like the rest of the app. Kept short and soft; a wrong answer should not sting.

export type Sfx = 'correct' | 'near' | 'wrong' | 'combo' | 'cheer' | 'tap' | 'badge'

let ctx: AudioContext | null = null

function context(): AudioContext | null {
  if (ctx) return ctx
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  ctx = new Ctor()
  return ctx
}

// iPadOS only lets audio start from a tap or key press. Answers are judged after an await,
// outside the gesture, so the context is created and resumed on the first gesture instead.
function unlock(): void {
  const c = context()
  if (c && c.state !== 'running') void c.resume()
}
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', unlock, { capture: true })
  window.addEventListener('keydown', unlock, { capture: true })
}

interface Note {
  freq: number
  /** Seconds after the sound starts. */
  at: number
  dur: number
  type?: OscillatorType
  gain?: number
}

function play(notes: Note[]): void {
  const c = context()
  if (!c) return
  if (c.state !== 'running') void c.resume()
  const t0 = c.currentTime + 0.01
  for (const n of notes) {
    const osc = c.createOscillator()
    const gain = c.createGain()
    osc.type = n.type ?? 'sine'
    osc.frequency.value = n.freq
    const start = t0 + n.at
    const peak = n.gain ?? 0.18
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(peak, start + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + n.dur)
    osc.connect(gain).connect(c.destination)
    osc.start(start)
    osc.stop(start + n.dur + 0.02)
  }
}

// C major, so everything sounds friendly together.
const C5 = 523.25
const E5 = 659.25
const G5 = 783.99
const C6 = 1046.5
const SCALE = [C5, 587.33, E5, 698.46, G5, 880, 987.77, C6, 1174.66, 1318.51]

export function playSfx(sound: Sfx, step = 0): void {
  switch (sound) {
    case 'correct':
      return play([
        { freq: E5, at: 0, dur: 0.12 },
        { freq: C6, at: 0.09, dur: 0.22 }
      ])
    case 'near':
      return play([{ freq: G5, at: 0, dur: 0.2, type: 'triangle', gain: 0.14 }])
    case 'wrong':
      return play([
        { freq: 220, at: 0, dur: 0.16, type: 'triangle', gain: 0.16 },
        { freq: 185, at: 0.12, dur: 0.24, type: 'triangle', gain: 0.14 }
      ])
    case 'combo': {
      // Each step of the combo climbs the scale, up to its top.
      const i = Math.min(Math.max(step - 3, 0), SCALE.length - 3)
      return play([
        { freq: SCALE[i], at: 0.22, dur: 0.1, gain: 0.12 },
        { freq: SCALE[i + 1], at: 0.3, dur: 0.1, gain: 0.12 },
        { freq: SCALE[i + 2], at: 0.38, dur: 0.2, gain: 0.14 }
      ])
    }
    case 'cheer':
      return play([
        { freq: C5, at: 0, dur: 0.14 },
        { freq: E5, at: 0.1, dur: 0.14 },
        { freq: G5, at: 0.2, dur: 0.14 },
        { freq: C6, at: 0.3, dur: 0.45, gain: 0.2 },
        { freq: G5, at: 0.3, dur: 0.45, gain: 0.1 }
      ])
    case 'tap':
      return play([{ freq: 880, at: 0, dur: 0.06, gain: 0.08 }])
    case 'badge':
      return play([
        { freq: G5, at: 0, dur: 0.1 },
        { freq: C6, at: 0.08, dur: 0.1 },
        { freq: 1318.51, at: 0.16, dur: 0.1 },
        { freq: 1567.98, at: 0.24, dur: 0.5, gain: 0.16 }
      ])
  }
}

/** playSfx, silenced when sound effects are turned off in the settings. */
export function useSfx(): (sound: Sfx, step?: number) => void {
  const { settings } = useApp()
  const enabled = settings?.settings.display.sounds ?? true
  return useCallback(
    (sound: Sfx, step?: number) => {
      if (enabled) playSfx(sound, step)
    },
    [enabled]
  )
}
