'use client'

import { Children, useEffect, useLayoutEffect, useRef, useState } from "react"

/**
 * X-style swipeable tab content. Panels sit side by side and follow the finger.
 *
 * Nothing re-renders while the finger moves: the track and the tab underline are moved directly, and the final
 * slide is a CSS transition, so it runs on the compositor and stays smooth even if React is busy.
 * Neighbours are always laid out (outside the visible area), so a swipe never has to build a list first.
 * Only the active panel takes up height, and every tab remembers its own scroll position.
 */

const EASE = "cubic-bezier(0.22, 0.8, 0.26, 1)"
const TAP_MS = 280
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect

function scrollParent(el: HTMLElement | null) {
  for (let p = el?.parentElement; p; p = p.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(p).overflowY)) return p
  }
  return null
}

const inFlow = (i: number): React.CSSProperties => ({ position: "relative", left: `${i * 100}%`, width: "100%" })
const aside = (i: number): React.CSSProperties => ({ position: "absolute", top: 0, left: `${i * 100}%`, width: "100%" })

export function SwipePager({
  index,
  onIndexChange,
  indicatorRef,
  children,
  className = "",
}: {
  index: number
  onIndexChange: (i: number) => void
  /** An element as wide as one tab, moved in step with the panels */
  indicatorRef?: React.RefObject<HTMLElement | null>
  children: React.ReactNode
  className?: string
}) {
  const panels = Children.toArray(children)
  const count = panels.length
  const [first] = useState(index) // styles after the first render are written directly
  const rootRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const changeRef = useRef(onIndexChange)
  const goRef = useRef<(i: number, ms?: number) => void>(() => {})
  const suppressClick = useRef(false)
  const shown = useRef(index) // the panel that is in the page flow
  const scrolls = useRef<number[]>([])
  const seen = useRef(index) // last index the page gave us
  const reported = useRef<number[]>([]) // swipes the page has not confirmed yet
  useEffect(() => { changeRef.current = onIndexChange }, [onIndexChange])

  useIsoLayoutEffect(() => {
    const root = rootRef.current
    const track = trackRef.current
    if (!root || !track) return
    const scroller = scrollParent(root)
    const panel = (i: number) => track.children[i] as HTMLElement | undefined
    const indicator = () => indicatorRef?.current
    const still = window.matchMedia("(prefers-reduced-motion: reduce)")

    let target = shown.current
    let timer = 0
    let from: number | null = null // scroll position when the panels started moving

    // A short tab still fills the screen, so a taller neighbour is not cut off while it slides in
    const fit = () => {
      if (scroller) root.style.minHeight = `${Math.max(0, scroller.clientHeight - (root.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop))}px`
    }

    const place = (p: number, ms: number) => {
      const transition = ms ? `transform ${ms}ms ${EASE}` : "none"
      track.style.transition = transition
      track.style.transform = `translate3d(${-p * 100}%, 0, 0)`
      const bar = indicator()
      if (bar) {
        bar.style.transition = transition
        bar.style.transform = `translate3d(${Math.max(-0.15, Math.min(count - 0.85, p)) * 100}%, 0, 0)`
      }
    }

    /** Where the track is right now, in panels (also in the middle of a transition) */
    const current = () => {
      const m = new DOMMatrixReadOnly(getComputedStyle(track).transform)
      return -m.m41 / (track.clientWidth || 1)
    }

    // Shift the neighbours so each shows the part of its list you were last reading
    const lift = () => {
      if (from !== null || !scroller) return
      from = scroller.scrollTop
      for (let i = 0; i < count; i++) {
        const el = panel(i)
        if (el && i !== shown.current) el.style.top = `${from - (scrolls.current[i] ?? 0)}px`
      }
    }

    /** The slide is over: put the new panel in the page flow at its own scroll position */
    const land = () => {
      const old = shown.current
      const startedAt = from
      from = null
      if (old !== target) {
        const moved = scroller && startedAt !== null ? scroller.scrollTop - startedAt : 0
        if (startedAt !== null) scrolls.current[old] = startedAt
        shown.current = target
        for (let i = 0; i < count; i++) {
          const el = panel(i)
          if (!el) continue
          el.style.position = i === target ? "relative" : "absolute"
          el.style.top = "0px"
        }
        if (scroller) scroller.scrollTop = Math.max(0, (scrolls.current[target] ?? 0) + moved)
      }
    }

    const go = (i: number, ms = TAP_MS) => {
      clearTimeout(timer)
      lift()
      target = i
      const t = still.matches ? 0 : ms
      place(i, t)
      if (t) timer = window.setTimeout(land, t + 16)
      else land()
    }
    goRef.current = (i, ms) => { if (i !== target) go(i, ms) }

    let startX = 0, startY = 0, startP = 0
    let axis: "x" | "y" | null = null
    let tracking = false
    let p = target
    let frame = 0
    let samples: { x: number; t: number }[] = []

    const onStart = (e: TouchEvent) => {
      suppressClick.current = false
      if (e.touches.length !== 1 || (e.target as HTMLElement).closest("[data-no-swipe], input, textarea")) { tracking = false; return }
      tracking = true
      axis = null
      startX = e.touches[0].clientX
      startY = e.touches[0].clientY
      samples = [{ x: startX, t: e.timeStamp }]
    }
    const onMove = (e: TouchEvent) => {
      if (!tracking) return
      const { clientX, clientY } = e.touches[0]
      if (!axis) {
        const x = Math.abs(clientX - startX)
        const y = Math.abs(clientY - startY)
        if (x < 7 && y < 7) return
        axis = x > y * 1.15 ? "x" : "y"
        if (axis === "y") { tracking = false; return }
        // Catch the panels where they are, even in the middle of a slide
        clearTimeout(timer)
        startP = current()
        startX = clientX
        lift()
      }
      if (e.cancelable) e.preventDefault()
      samples.push({ x: clientX, t: e.timeStamp })
      if (samples.length > 6) samples.shift()
      p = startP - (clientX - startX) / (root.clientWidth || 1)
      if (p < 0) p *= 0.28 // rubber band past the first and last tab
      else if (p > count - 1) p = count - 1 + (p - count + 1) * 0.28
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; place(p, 0) })
    }
    const onEnd = (e: TouchEvent) => {
      if (!tracking) return
      tracking = false
      if (axis !== "x") return
      cancelAnimationFrame(frame)
      frame = 0
      suppressClick.current = true
      window.setTimeout(() => { suppressClick.current = false }, 60)
      // Speed over the last moments only, in panels per ms
      const now = samples[samples.length - 1]
      const then = samples.find(s => now.t - s.t < 90) ?? now
      const idle = e.timeStamp - now.t > 80
      const v = idle || now.t === then.t ? 0 : -(now.x - then.x) / (now.t - then.t) / (root.clientWidth || 1)
      // One tab per flick, counted from the tab it was heading to, so two quick flicks move two tabs
      const base = target
      let next = Math.round(p)
      if (e.type !== "touchcancel" && Math.abs(v) > 0.0007 && (p - startP) * v > 0) next = base + Math.sign(v)
      next = Math.max(0, Math.min(count - 1, Math.max(base - 1, Math.min(base + 1, next))))
      // Carry on at about the speed of the finger
      const left = Math.abs(next - p)
      const ms = Math.round(Math.max(150, Math.min(300, v ? (left / Math.abs(v)) * 2.2 : 180 + left * 200)))
      place(p, 0)
      void track.offsetWidth
      go(next, ms)
      const before = reported.current.at(-1) ?? seen.current
      if (next !== before) { reported.current.push(next); changeRef.current(next) }
    }

    fit()
    place(target, 0)
    const ro = new ResizeObserver(fit)
    if (scroller) ro.observe(scroller)
    root.addEventListener("touchstart", onStart, { passive: true })
    root.addEventListener("touchmove", onMove, { passive: false })
    root.addEventListener("touchend", onEnd, { passive: true })
    root.addEventListener("touchcancel", onEnd, { passive: true })
    return () => {
      clearTimeout(timer)
      cancelAnimationFrame(frame)
      land()
      ro.disconnect()
      root.removeEventListener("touchstart", onStart)
      root.removeEventListener("touchmove", onMove)
      root.removeEventListener("touchend", onEnd)
      root.removeEventListener("touchcancel", onEnd)
    }
  }, [count, indicatorRef])

  // Tab taps slide too
  useEffect(() => {
    if (index === seen.current) return
    seen.current = index
    // The page confirming a swipe is not a tap, and may arrive when the next swipe has already begun
    const known = reported.current.indexOf(index)
    if (known >= 0) { reported.current.splice(0, known + 1); return }
    goRef.current(index)
  }, [index])

  return (
    <div
      ref={rootRef}
      className={`relative overflow-hidden touch-pan-y ${className}`}
      onClickCapture={e => {
        if (suppressClick.current) { e.preventDefault(); e.stopPropagation(); suppressClick.current = false }
      }}
    >
      <div ref={trackRef} className="relative will-change-transform">
        {panels.map((panel, i) => (
          <div key={i} role="tabpanel" inert={i !== index} style={i === first ? inFlow(i) : aside(i)}>
            {panel}
          </div>
        ))}
      </div>
    </div>
  )
}
