'use client'

/**
 * A hundred days as a vine: one leaf per day, and the real badge where each tick is earned (days 5, 30 and 100).
 * It grows once when it comes into view; after that the slider moves it.
 */

import { useEffect, useRef, useState } from "react"
import { VerifiedBadge } from "@/components/ui/verified-badge"
import { TICKS, plural } from "@/lib/utils/streak"

type Point = { x: number; y: number; a: number }
const round = (n: number) => Math.round(n * 10) / 10

/** The stem: `rows` gentle waves, joined by half circles so the vine turns back at the edges */
function grow(width: number, rows: number, gap: number, wave: number) {
  const edge = rows > 1 ? gap / 2 + 14 : 34, top = wave + (rows > 1 ? 30 : 44), raw: { x: number; y: number }[] = []
  for (let r = 0; r < rows; r++) {
    const back = r % 2 === 1, y0 = top + r * gap
    for (let k = 0; k <= 80; k++) {
      const t = k / 80, x = edge + (width - edge * 2) * (back ? 1 - t : t)
      raw.push({ x, y: y0 + Math.sin(t * Math.PI * (rows > 1 ? 2 : 4)) * wave })
    }
    if (r < rows - 1) for (let k = 1; k < 20; k++) {
      const a = (k / 20) * Math.PI
      raw.push({ x: (back ? edge : width - edge) + Math.sin(a) * (gap / 2) * (back ? -1 : 1), y: y0 + (gap / 2) * (1 - Math.cos(a)) })
    }
  }
  const len = [0]
  for (let k = 1; k < raw.length; k++) len.push(len[k - 1] + Math.hypot(raw[k].x - raw[k - 1].x, raw[k].y - raw[k - 1].y))
  const total = len[len.length - 1]
  const days: Point[] = Array.from({ length: 100 }, (_, d) => {
    const want = (total * (d + 1)) / 100
    let k = len.findIndex(l => l >= want - 1e-6)
    if (k < 1) k = 1
    const f = (want - len[k - 1]) / (len[k] - len[k - 1]), p = raw[k - 1], q = raw[k]
    return { x: round(p.x + (q.x - p.x) * f), y: round(p.y + (q.y - p.y) * f), a: Math.round((Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI) }
  })
  return { width, height: top + (rows - 1) * gap + wave + (rows > 1 ? 62 : 90), d: "M" + raw.map(p => `${round(p.x)} ${round(p.y)}`).join("L"), days }
}

const WIDE = grow(1200, 1, 0, 56), TALL = grow(360, 4, 84, 9)

function Vine({ day, shape, className, size }: { day: number; shape: ReturnType<typeof grow>; className: string; size: number }) {
  return (
    <div className={`lv-vine ${className}`} aria-hidden="true">
      <svg viewBox={`0 0 ${shape.width} ${shape.height}`}>
      <path d={shape.d} className="lv-ghost" />
      <path d={shape.d} pathLength={100} className="lv-stem" style={{ strokeDasharray: `${day} 200` }} />
      {shape.days.map((p, n) => (
        <g key={n} transform={`translate(${p.x} ${p.y}) rotate(${p.a + (n % 2 ? 58 : -58) + ((n * 37) % 17) - 8}) scale(${size * (0.82 + ((n * 53) % 30) / 100)})`}>
          <path d="M0 0C5-9 15-11 25-1C16 8 6 8 0 0Z" className="lv-leaf" data-on={n < day} style={{ fill: ["#7CCB5E", "#5DB24A", "#93D873"][n % 3] }} />
        </g>
      ))}
      {TICKS.map(t => {
        const p = shape.days[t.days - 1]
        return <path key={t.days} d={`M${p.x} ${p.y}v14`} className="lv-stalk" data-on={day >= t.days} />
      })}
      </svg>
      {/* The badges people wear in the app */}
      {TICKS.map(t => {
        const p = shape.days[t.days - 1]
        return (
          <span key={t.days} className="lv-badge" data-on={day >= t.days} style={{ left: `${(p.x / shape.width) * 100}%`, top: `${((p.y + 8) / shape.height) * 100}%` }}>
            <VerifiedBadge level={t.level} />
          </span>
        )
      })}
    </div>
  )
}

export function StreakVine() {
  const [day, setDay] = useState(100)
  const box = useRef<HTMLDivElement>(null)
  const stop = useRef<() => void>(() => {})

  useEffect(() => {
    const el = box.current
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return
    let frame = 0
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      io.disconnect()
      const start = performance.now()
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / 4200)
        setDay(Math.max(1, Math.round((t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2) * 100)))
        if (t < 1) frame = requestAnimationFrame(step)
      }
      frame = requestAnimationFrame(step)
    }, { threshold: 0.35 })
    io.observe(el)
    stop.current = () => { io.disconnect(); cancelAnimationFrame(frame) }
    return () => stop.current()
  }, [])

  const next = TICKS.find(t => t.days > day), last = [...TICKS].reverse().find(t => t.days <= day)
  return (
    <div ref={box} className="lv">
      <div className="lv-head">
        <h2 className="l-h2">One leaf <em>a day.</em></h2>
        <p className="l-sub">Post something you learned and your streak grows by one. Three ticks wait along the way, and every one of them is earned.</p>
      </div>
      <Vine day={day} shape={WIDE} className="lv-wide" size={1.6} />
      <Vine day={day} shape={TALL} className="lv-tall" size={0.86} />
      <div className="lv-foot">
        <p className="lv-day"><span>Day</span> {day}</p>
        <div className="lv-slide">
          <input type="range" min={1} max={100} value={day} aria-label="Streak day" aria-valuetext={`Day ${day}`} style={{ ["--v" as string]: `${((day - 1) / 99) * 100}%` }}
            onChange={e => { stop.current(); setDay(Number(e.target.value)) }} />
          <p><b style={{ color: last ? undefined : "#6B6580" }}>{last && <VerifiedBadge level={last.level} size="md" />}{last ? `${last.name} earned` : "Just getting started"}</b>{next ? `${plural(next.days - day)} to the ${next.name}` : "Drag back to see any day"}</p>
        </div>
      </div>
    </div>
  )
}
