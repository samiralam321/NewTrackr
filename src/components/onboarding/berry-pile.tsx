'use client'

/**
 * The Trackr characters as real toys: they rain in, bounce, pile up on whatever they are given as a floor, and can be
 * picked up and thrown. Positions are solved in small steps (position based dynamics), which keeps a pile calm; once
 * everything lies still the loop stops until somebody touches it.
 */

import { useEffect, useImperativeHandle, useRef, useState, type Ref, type RefObject } from "react"
import { pageZoom } from "@/lib/layout-width"
import { atRest, newBall, step, type World } from "@/components/onboarding/berry-physics"

const CAST = ["grape", "ninja", "lemon", "astro", "cherry", "mint", "party", "kitty", "mango", "wizard", "peach", "sky", "blossom", "lime", "royal", "bubblegum", "blueberry", "dapper", "cozy", "luna", "pixel", "rosie"]

export type PileHandle = {
  /** Everyone jumps, and goes on jumping until `gather` or `rest` */
  hop: () => void
  /** Everyone flies into one point */
  gather: (x: number, y: number, ms: number) => void
  /** Back to lying around */
  rest: () => void
}

/** Same pile every time for the same size: no surprises, no two alike next to each other */
function random(seed: number) {
  return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
}

export function BerryPile({ floor, top, tag, ref }: { floor: RefObject<HTMLElement | null>; top: RefObject<HTMLElement | null>; tag: string; ref?: Ref<PileHandle> }) {
  const layer = useRef<HTMLDivElement>(null)
  const [cast, setCast] = useState<{ name: string; r: number }[]>([])
  const world = useRef<{ wake: () => void } & Partial<PileHandle>>({ wake: () => {} })

  // As many as fit in the space between the words and the floor
  useEffect(() => {
    const el = layer.current
    if (!el) return
    const z = pageZoom(), W = el.clientWidth, H = el.clientHeight
    const ground = floor.current ? floor.current.getBoundingClientRect().top / z : H
    const from = (top.current?.getBoundingClientRect().bottom ?? 0) / z
    const room = Math.max(70, ground - from), wide = W >= 768
    const base = wide ? Math.min(66, room * 0.24) : Math.min(43, Math.max(24, room * 0.17))
    const count = Math.max(5, Math.min(CAST.length, Math.round((W * room * (wide ? 0.42 : 0.5)) / (Math.PI * base * base))))
    const rnd = random(77)
    setCast(CAST.slice(0, count).map(name => ({ name, r: Math.round(base * (0.74 + rnd() * 0.5)) })))
  }, [floor, top])

  useImperativeHandle(ref, () => ({
    hop: () => world.current.hop?.(),
    gather: (x, y, ms) => world.current.gather?.(x, y, ms),
    rest: () => world.current.rest?.(),
  }), [])

  useEffect(() => {
    const box = layer.current
    if (!box || !cast.length) return
    const nodes = [...box.querySelectorAll<HTMLElement>("[data-ball]")]
    const label = box.querySelector<HTMLElement>("[data-tag]")!
    const rnd = random(2024)
    const z = pageZoom()
    const W = box.clientWidth

    const balls = cast.map((c, i) => newBall(c.r + rnd() * (W - c.r * 2), -c.r - 40 - i * 78, c.r, { vx: (rnd() - 0.5) * 160, a: (rnd() - 0.5) * 2 }))
    // The @username is a pill: a few circles on a stick
    const tw = label.offsetWidth, tr = label.offsetHeight / 2, n = Math.max(2, Math.ceil((tw - tr * 2) / (tr * 1.5)) + 1), gap = (tw - tr * 2) / (n - 1)
    const tagX = Math.max(tr, W / 2 - tw / 2), tagY = -tr - 40 - Math.floor(cast.length * 0.7) * 78
    const stick = Array.from({ length: n }, (_, i) => newBall(tagX + tr + i * gap, tagY - i * 9, tr, { tag: true }))
    balls.push(...stick)
    const w: World = { balls, stick, gap, width: W, ground: 0, lean: 0, held: null }
    const measure = () => {
      w.width = box.clientWidth
      w.ground = floor.current ? (floor.current.getBoundingClientRect().top - box.getBoundingClientRect().top) / pageZoom() - (w.width < 768 ? 10 : 0) : box.clientHeight
    }
    measure()
    const me = world.current
    let finger = { id: -1, moved: 0 }

    const draw = () => {
      nodes.forEach((el, i) => { const b = balls[i]; el.style.transform = `translate3d(${b.x - b.r}px,${b.y - b.r}px,0) rotate(${b.a.toFixed(3)}rad)` })
      const f = stick[0], l = stick[n - 1]
      let angle = Math.atan2(l.y - f.y, l.x - f.x)
      if (angle > Math.PI / 2) angle -= Math.PI
      else if (angle < -Math.PI / 2) angle += Math.PI
      label.style.transform = `translate3d(${(f.x + l.x) / 2 - tw / 2}px,${(f.y + l.y) / 2 - tr}px,0) rotate(${angle.toFixed(3)}rad)`
    }

    let raf = 0, last = 0, calm = 0
    const frame = (t: number) => {
      const dt = Math.min(1 / 18, last ? (t - last) / 1000 : 1 / 60)
      last = t
      step(w, dt)
      draw()
      calm = atRest(w) ? calm + 1 : 0
      raf = calm > 20 ? 0 : requestAnimationFrame(frame)
    }
    let ready = false
    me.wake = () => { calm = 0; if (!raf && ready) { last = 0; raf = requestAnimationFrame(frame) } }
    const start = () => {
      if (box.style.opacity === "1") return
      clearTimeout(late)
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        for (let i = 0; i < 420; i++) step(w, 1 / 60)
        draw()
      } else {
        ready = true
        me.wake()
      }
      box.style.opacity = "1"
    }
    // On the way to the profile page the browser itself moves them, on the graphics chip: the page is being built
    // at that moment, and anything drawn from here would stand still meanwhile
    let moves: Animation[] = []
    const everyone = [...nodes, label]
    me.hop = () => {
      if (!ready || moves.length) return
      cancelAnimationFrame(raf)
      raf = 1 // the pile stays as it is
      w.held = null
      // Tapped while they were still falling in: they land first
      const air = everyone.map(el => el.style.transform), falling = !atRest(w)
      for (let i = 0; i < 300 && !atRest(w); i++) step(w, 1 / 60)
      draw()
      const land = falling ? 360 : 0
      const falls = falling ? everyone.map((el, i) => el.animate([{ transform: air[i] }, { transform: el.style.transform }], { duration: land, easing: "cubic-bezier(0.5,0,0.9,0.6)", fill: "forwards" })) : []
      const hops = everyone.map((el, i) => {
        const at = el.style.transform, up = `translate3d(0,${-(46 + (i % 4) * 22)}px,0) `
        return el.animate([{ transform: at, easing: "cubic-bezier(0.2,0.7,0.4,1)" }, { transform: up + at, offset: 0.42, easing: "cubic-bezier(0.6,0,0.85,0.4)" }, { transform: at, offset: 0.84 }, { transform: at }], { duration: 620 + (i % 5) * 55, delay: land + (i % 3) * 35, iterations: Infinity })
      })
      moves = [...falls, ...hops]
    }
    me.gather = (x, y, ms) => {
      const now = everyone.map(el => getComputedStyle(el).transform)
      const was = moves
      moves = everyone.map((el, i) => el.animate([{ transform: now[i], opacity: 1 }, { opacity: 1, offset: 0.75 }, { transform: `translate3d(${x - el.offsetWidth / 2}px,${y - el.offsetHeight / 2}px,0) scale(0.12)`, opacity: 0 }], { duration: ms * (0.8 + (i % 4) * 0.066), easing: "cubic-bezier(0.55,0,0.4,1)", fill: "forwards" }))
      was.forEach(m => m.cancel())
    }
    me.rest = () => {
      moves.forEach(m => m.cancel())
      moves = []
      raf = 0
      me.wake()
    }

    // Nobody falls in before all the pictures are there. Those still missing after a while show up when they arrive.
    Promise.all(nodes.map(el => (el as HTMLImageElement).decode().catch(() => {}))).then(start)
    const late = setTimeout(() => {
      nodes.forEach(el => {
        if ((el as HTMLImageElement).naturalWidth) return
        el.style.visibility = "hidden"
        el.addEventListener("load", () => { el.style.visibility = "" }, { once: true })
      })
      start()
    }, 4000)

    // Picking one up. A tap makes it jump.
    const point = (e: PointerEvent) => { const r = box.getBoundingClientRect(); return { x: (e.clientX - r.x) / z, y: (e.clientY - r.y) / z } }
    const down = (e: PointerEvent) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>("[data-ball],[data-tag]")
      if (!el || moves.length) return
      e.preventDefault()
      const p = point(e)
      const b = el.hasAttribute("data-tag") ? stick.reduce((a, c) => (Math.hypot(c.x - p.x, c.y - p.y) < Math.hypot(a.x - p.x, a.y - p.y) ? c : a)) : balls[nodes.indexOf(el)]
      w.held = { b, ...p }
      finger = { id: e.pointerId, moved: 0 }
      box.setPointerCapture(e.pointerId)
      me.wake()
    }
    const move = (e: PointerEvent) => {
      const h = w.held
      if (!h || finger.id !== e.pointerId) return
      const p = point(e)
      finger.moved += Math.hypot(p.x - h.x, p.y - h.y)
      h.x = p.x; h.y = p.y
      me.wake()
    }
    const up = (e: PointerEvent) => {
      const h = w.held
      if (!h || finger.id !== e.pointerId) return
      if (finger.moved < 8) { h.b.vy = -980; h.b.vx = (h.b.x - h.x) * 14; h.b.spin = h.b.x > h.x ? 9 : -9 }
      w.held = null
      me.wake()
    }
    // Where the phone tells how it is held, the pile slides along a little
    const tilt = (e: DeviceOrientationEvent) => {
      const g = Math.max(-1, Math.min(1, (e.gamma ?? 0) / 45)) * 0.5
      if (Math.abs(g - w.lean) < 0.05 || window.innerWidth > window.innerHeight) return
      w.lean = Math.abs(g) < 0.08 ? 0 : g
      me.wake()
    }
    const size = new ResizeObserver(() => { measure(); me.wake() })
    size.observe(box)
    box.addEventListener("pointerdown", down)
    box.addEventListener("pointermove", move)
    box.addEventListener("pointerup", up)
    box.addEventListener("pointercancel", up)
    window.addEventListener("deviceorientation", tilt)
    return () => {
      moves.forEach(m => m.cancel())
      me.hop = me.gather = me.rest = undefined
      cancelAnimationFrame(raf)
      raf = 1 // nothing starts it again
      clearTimeout(late)
      size.disconnect()
      window.removeEventListener("deviceorientation", tilt)
      box.removeEventListener("pointerdown", down)
      box.removeEventListener("pointermove", move)
      box.removeEventListener("pointerup", up)
      box.removeEventListener("pointercancel", up)
    }
  }, [cast, floor])

  return (
    <div ref={layer} aria-hidden="true" data-pile="" className="absolute inset-0 overflow-hidden pointer-events-none select-none" style={{ opacity: 0 }}>
      {cast.map(c => (
        // eslint-disable-next-line @next/next/no-img-element -- small drawings from this site
        <img key={c.name} data-ball="" src={`/avatars/still/${c.name}.svg`} alt="" draggable={false} width={c.r * 2} height={c.r * 2} className="setup-toy absolute left-0 top-0 rounded-full pointer-events-auto touch-none cursor-grab active:cursor-grabbing" style={{ width: c.r * 2, height: c.r * 2 }} />
      ))}
      <span data-tag="" className="setup-toy absolute left-0 top-0 max-w-[88%] h-[46px] px-5 inline-flex items-center rounded-full bg-white text-[17px] font-bold tracking-[-0.01em] text-[#0f1419] pointer-events-auto touch-none cursor-grab active:cursor-grabbing"><span className="truncate">{tag}</span></span>
    </div>
  )
}
