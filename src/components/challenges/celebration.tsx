"use client"

import { useEffect, useRef, useState } from "react"

const COLORS = ["#8B5CF6", "#A78BFA", "#C4B5FD", "#F59E0B", "#FCD34D", "#34D399", "#FFFFFF"]
const STEPS = 12

/**
 * Two bursts of paper from the bottom corners, once. The whole flight of every piece is worked out beforehand and
 * only moves and fades, so the graphics chip draws it by itself and it stays smooth while the page is still busy.
 */
export function Celebration({ accuracy }: { accuracy: number }) {
  const box = useRef<HTMLDivElement>(null)
  const [done, setDone] = useState(false)
  const startedAt = useRef(0)
  const count = accuracy >= 100 ? 64 : 44

  useEffect(() => {
    const el = box.current
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    // You left the Arena in the middle of it and came back: it had its moment
    if (startedAt.current && performance.now() - startedAt.current > 300) { setDone(true); return }
    startedAt.current ||= performance.now()
    const w = el.clientWidth, h = el.clientHeight
    // A phone has less room, and less power
    const pieces = ([...el.children] as HTMLElement[]).slice(0, w < 768 ? count * 0.6 : count)
    let left = pieces.length
    const flights = pieces.map((piece, i) => {
      const side = i % 2 ? -1 : 1
      const wide = (0.12 + Math.random() * 0.42) * Math.min(w, 1100)
      const high = (0.45 + Math.random() * 0.45) * h
      const seconds = 2.3 + Math.random() * 0.9
      const top = 0.34 // when it is at its highest
      const turn = (Math.random() < 0.5 ? -1 : 1) * (200 + Math.random() * 420)
      const flips = 1.5 + Math.random() * 2.5
      const sway = 6 + Math.random() * 14
      const frames = Array.from({ length: STEPS + 1 }, (_, k): Keyframe => {
        const t = k / STEPS
        const x = side * wide * (1 - (1 - t) ** 2.2) + Math.sin(t * 9 + i) * sway * t
        const y = t < top ? -high * (1 - (1 - t / top) ** 2) : -high + high * 1.12 * ((t - top) / (1 - top)) ** 1.7
        const flip = Math.cos(t * flips * Math.PI * 2)
        return { transform: `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${(turn * t).toFixed(1)}deg) scaleY(${flip.toFixed(3)})`, opacity: t > 0.82 ? +((1 - t) / 0.18).toFixed(3) : 1 }
      })
      const flight = piece.animate(frames, { duration: seconds * 1000, delay: Math.random() * 160, fill: "both" })
      flight.onfinish = () => { if (--left === 0) setDone(true) }
      return flight
    })
    return () => flights.forEach(f => f.cancel())
  }, [count])

  if (done) return null
  return (
    <div ref={box} aria-hidden="true" data-celebration="" className="fixed inset-0 z-[100] overflow-hidden pointer-events-none">
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className="absolute -bottom-3 opacity-0"
          style={{ [i % 2 ? "right" : "left"]: 0, width: 7 + (i % 4) * 1.5, height: i % 5 === 0 ? 7 : 12, borderRadius: i % 5 === 0 ? 99 : 2, background: COLORS[i % COLORS.length] }}
        />
      ))}
    </div>
  )
}
