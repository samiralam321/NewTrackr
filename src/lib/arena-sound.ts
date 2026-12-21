'use client'

/**
 * Daily Arena sound effects, synthesised with the Web Audio API (no audio files to download).
 * Soft, short and musical: a marimba-like pop for picking an answer, a light tick for moving between
 * questions, a clock tick in the last 10 seconds, and chimes for entering, finishing and results.
 * The mute choice is remembered on the device.
 */

import { useCallback, useSyncExternalStore } from "react"

const KEY = "trackr_arena_muted"
let ctx: AudioContext | null = null
let master: GainNode | null = null
const listeners = new Set<() => void>()

function muted() {
  try { return localStorage.getItem(KEY) === "1" } catch { return false }
}

function audio() {
  if (typeof window === "undefined") return null
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return null
    ctx = new AC()
    master = ctx.createGain()
    master.gain.value = 0.55
    master.connect(ctx.destination)
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {})
  return ctx
}

/** One soft note: sine body plus a quiet overtone, fast attack and exponential decay. */
function note(freq: number, at = 0, dur = 0.22, vol = 0.22, type: OscillatorType = "sine") {
  const c = audio()
  if (!c || !master) return
  const t = c.currentTime + at
  const g = c.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  g.connect(master)
  const o = c.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  o.connect(g)
  o.start(t)
  o.stop(t + dur + 0.02)
  // overtone gives the marimba-like "wood" colour
  const g2 = c.createGain()
  g2.gain.setValueAtTime(0.0001, t)
  g2.gain.exponentialRampToValueAtTime(vol * 0.18, t + 0.008)
  g2.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.4)
  g2.connect(master)
  const o2 = c.createOscillator()
  o2.frequency.setValueAtTime(freq * 4, t)
  o2.connect(g2)
  o2.start(t)
  o2.stop(t + dur)
}

const SOUNDS = {
  /** Entering the arena: rising three-note call */
  start: () => { note(523.25, 0, 0.25, 0.2); note(659.25, 0.09, 0.25, 0.2); note(783.99, 0.18, 0.45, 0.22) },
  /** Picking an answer */
  select: () => { note(880, 0, 0.14, 0.18); note(1318.5, 0.035, 0.12, 0.08) },
  /** Moving to the next or previous question */
  move: () => note(587.33, 0, 0.09, 0.09, "triangle"),
  /** Each of the last 10 seconds */
  tick: () => note(1046.5, 0, 0.05, 0.08, "square"),
  /** Submitting */
  submit: () => { note(659.25, 0, 0.18, 0.18); note(987.77, 0.08, 0.3, 0.18) },
  /** Results: a bright arpeggio for a strong run */
  win: () => [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => note(f, i * 0.085, 0.5, 0.2)),
  /** Results: gentle, encouraging two notes */
  done: () => { note(587.33, 0, 0.3, 0.17); note(783.99, 0.12, 0.5, 0.17) },
}

export type ArenaSound = keyof typeof SOUNDS

export function playArenaSound(name: ArenaSound) {
  if (muted()) return
  try { SOUNDS[name]() } catch {}
}

function subscribe(cb: () => void) {
  listeners.add(cb)
  return () => { listeners.delete(cb) }
}

/** [isMuted, toggle] shared by every Arena screen */
export function useArenaMute() {
  const isMuted = useSyncExternalStore(subscribe, muted, () => false)
  const toggle = useCallback(() => {
    const next = !muted()
    try { localStorage.setItem(KEY, next ? "1" : "0") } catch {}
    listeners.forEach(l => l())
    if (!next) playArenaSound("select")
  }, [])
  return [isMuted, toggle] as const
}
