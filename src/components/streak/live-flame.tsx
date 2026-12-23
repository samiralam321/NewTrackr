"use client"

import { useId, useSyncExternalStore } from "react"
import { FLAME_CORE, FLAME_OUTER, StreakFlame, streakTier } from "@/components/ui/streak-flame"

/*
 * The streak mark, burning. For one large flame at a time: lists keep the still StreakFlame.
 *
 * Every point of the drawing is pushed by a wave that climbs from the base to the tip, so the foot stands still and
 * the tip licks around, the way fire does. The waves fit the loop exactly, so it has no visible start or end.
 */

const FRAMES = 20
const BASE = 22.2
const TOP = 1.8

/** One round of the loop as a list of paths. `size` shrinks the shape towards its foot, `phase` sets it apart. */
function burn(path: string, { size = 1, sway = 1, phase = 0 } = {}) {
  const frames = Array.from({ length: FRAMES + 1 }, (_, f) => {
    const t = (f / FRAMES) * Math.PI * 2 + phase
    return path.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, px, py) => {
      const x = 12 + (Number(px) - 12) * size
      const y = BASE + (Number(py) - BASE) * size
      const h = Math.max(0, (BASE - y) / (BASE - TOP)) // 0 at the foot, 1 at the tip
      const dx = sway * h ** 1.7 * (1.5 * Math.sin(t - h * 2.6) + 0.7 * Math.sin(2 * t - h * 4 + 1))
      const dy = sway * h ** 2 * (1.1 * Math.sin(2 * t - x * 0.35) + 0.5 * Math.sin(3 * t + 2))
      return `${(x + dx).toFixed(2)} ${(y + dy).toFixed(2)}`
    })
  })
  return { first: frames[0], all: frames.join(";") }
}

const LAYERS = {
  outer: burn(FLAME_OUTER),
  middle: burn(FLAME_OUTER, { size: 0.76, sway: 1.25, phase: 1.9 }),
  core: burn(FLAME_CORE, { sway: 1.7, phase: 3.6 }),
}
const EMBERS = [
  { x: "13.2;14.6;13.6;15.2", dur: "2.3s", begin: "0.5s", r: 0.62 },
  { x: "10.6;9.4;10.4;9", dur: "2.9s", begin: "1.6s", r: 0.5 },
]

const CALM = "(prefers-reduced-motion: reduce)"
const watchCalm = (run: () => void) => {
  const m = window.matchMedia(CALM)
  m.addEventListener("change", run)
  return () => m.removeEventListener("change", run)
}

export function LiveFlame({ days, className = "" }: { days: number; className?: string }) {
  const id = useId().replace(/:/g, "")
  const calm = useSyncExternalStore(watchCalm, () => window.matchMedia(CALM).matches, () => true)
  // No streak, no fire
  if (calm || days < 1) return <StreakFlame days={days} className={className} />
  const c = streakTier(days)
  const layer = (part: { first: string; all: string }, fill: string, dur: string) => (
    <path d={part.first} fill={fill}>
      <animate attributeName="d" values={part.all} dur={dur} repeatCount="indefinite" />
    </path>
  )
  return (
    <svg viewBox="0 0 24 24" data-live-flame="" className={`flame-lit shrink-0 overflow-visible ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={`lf${id}`} gradientUnits="userSpaceOnUse" x1="12" y1={BASE} x2="12" y2={TOP}>
          <stop offset="0" stopColor={c.to} />
          <stop offset="1" stopColor={c.from} />
        </linearGradient>
        <linearGradient id={`lm${id}`} gradientUnits="userSpaceOnUse" x1="12" y1={BASE} x2="12" y2="7">
          <stop offset="0" stopColor={c.from} />
          <stop offset="1" stopColor={c.from} stopOpacity="0.35" />
        </linearGradient>
      </defs>
      {EMBERS.map(e => (
        <circle key={e.dur} cx="12" cy="6" r={e.r} fill={c.to} opacity="0">
          <animate attributeName="cx" values={e.x} dur={e.dur} begin={e.begin} repeatCount="indefinite" />
          <animate attributeName="cy" values="7;-2.5" dur={e.dur} begin={e.begin} repeatCount="indefinite" />
          <animate attributeName="opacity" values="0;0.9;0.7;0;0" keyTimes="0;0.2;0.5;0.8;1" dur={e.dur} begin={e.begin} repeatCount="indefinite" />
        </circle>
      ))}
      {layer(LAYERS.outer, `url(#lf${id})`, "1.9s")}
      {layer(LAYERS.middle, `url(#lm${id})`, "1.5s")}
      {layer(LAYERS.core, c.core, "1.2s")}
    </svg>
  )
}
