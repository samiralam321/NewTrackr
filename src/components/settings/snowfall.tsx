'use client'

import { useEffect, useRef, useState } from "react"
import { readSnow } from "@/lib/appearance"
import { pageZoom } from "@/lib/layout-width"

type Flake = { x: number; y: number; r: number; vy: number; sway: number; phase: number; o: number; crystal: boolean; spin: number; a: number }

/**
 * Gentle snowfall over the app when turned on in Display. One canvas, no DOM per flake: soft round
 * flakes in three depths plus a few six-armed crystals that turn slowly as they fall. Never blocks
 * taps, pauses when the app is in the background, and stays off for people who ask for reduced motion.
 */
export function Snowfall() {
  const [on, setOn] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const sync = () => setOn(readSnow() && !window.matchMedia("(prefers-reduced-motion: reduce)").matches)
    sync()
    window.addEventListener("trackr:appearance", sync)
    window.addEventListener("storage", sync)
    return () => { window.removeEventListener("trackr:appearance", sync); window.removeEventListener("storage", sync) }
  }, [])

  useEffect(() => {
    if (!on) return
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d")
    if (!canvas || !ctx) return

    let w = 0, h = 0, dpr = 1
    let flakes: Flake[] = []
    const make = (top = false): Flake => {
      const depth = Math.random()
      const crystal = Math.random() < 0.09
      return {
        x: Math.random() * w,
        y: top ? -10 - Math.random() * 40 : Math.random() * h,
        r: crystal ? 4 + depth * 3.5 : 0.8 + depth * 2.4,
        vy: 0.25 + depth * 0.75,
        sway: 0.3 + Math.random() * 0.9,
        phase: Math.random() * Math.PI * 2,
        o: 0.35 + depth * 0.55,
        crystal,
        spin: (Math.random() - 0.5) * 0.01,
        a: Math.random() * Math.PI,
      }
    }
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      const z = pageZoom()
      w = window.innerWidth / z; h = window.innerHeight / z
      canvas.width = w * dpr; canvas.height = h * dpr
      canvas.style.width = `${w}px`; canvas.style.height = `${h}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const count = Math.round(Math.min(140, (w * h) / 9000))
      if (flakes.length === 0) flakes = Array.from({ length: count }, () => make())
      else flakes.length = Math.min(flakes.length, count)
      while (flakes.length < count) flakes.push(make())
    }
    resize()
    window.addEventListener("resize", resize)

    const dark = () => document.documentElement.classList.contains("dark")
    let raf = 0
    let last = performance.now()
    let wind = 0
    const tick = (now: number) => {
      const dt = Math.min(48, now - last) / 16.67
      last = now
      wind += (Math.sin(now / 4000) * 0.35 - wind) * 0.01
      ctx.clearRect(0, 0, w, h)
      // On light backgrounds pure white would vanish: use a cool blue-grey with a soft edge
      const color = dark() ? "255,255,255" : "148,163,196"
      for (const f of flakes) {
        f.phase += 0.012 * dt
        f.y += f.vy * dt
        f.x += (Math.sin(f.phase) * f.sway * 0.35 + wind) * dt
        if (f.y > h + 12) Object.assign(f, make(true))
        if (f.x > w + 12) f.x = -12
        else if (f.x < -12) f.x = w + 12
        ctx.globalAlpha = f.o
        if (f.crystal) {
          f.a += f.spin * dt
          ctx.save()
          ctx.translate(f.x, f.y)
          ctx.rotate(f.a)
          ctx.strokeStyle = `rgb(${color})`
          ctx.lineWidth = 1.1
          ctx.lineCap = "round"
          ctx.beginPath()
          for (let i = 0; i < 6; i++) {
            const ang = (Math.PI / 3) * i
            const cx = Math.cos(ang), cy = Math.sin(ang)
            ctx.moveTo(0, 0); ctx.lineTo(cx * f.r, cy * f.r)
            // little side branches
            const bx = cx * f.r * 0.55, by = cy * f.r * 0.55
            const b = f.r * 0.32
            ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(ang + 0.7) * b, by + Math.sin(ang + 0.7) * b)
            ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(ang - 0.7) * b, by + Math.sin(ang - 0.7) * b)
          }
          ctx.stroke()
          ctx.restore()
        } else {
          ctx.fillStyle = `rgb(${color})`
          ctx.beginPath()
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      ctx.globalAlpha = 1
      raf = requestAnimationFrame(tick)
    }
    const start = () => { cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(tick) }
    const onVis = () => { if (document.visibilityState === "hidden") cancelAnimationFrame(raf); else start() }
    document.addEventListener("visibilitychange", onVis)
    start()
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener("resize", resize)
      document.removeEventListener("visibilitychange", onVis)
    }
  }, [on])

  if (!on) return null
  return <canvas ref={canvasRef} aria-hidden="true" className="snowfall pointer-events-none fixed inset-0 z-[45]" />
}
