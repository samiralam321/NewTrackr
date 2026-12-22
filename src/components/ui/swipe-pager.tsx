'use client'

import { Children, useEffect, useRef, useState } from "react"

/**
 * X-style swipeable tab content. Panels sit side by side; a horizontal swipe anywhere on the content
 * drags them with the finger and settles on the next or previous tab. Vertical scrolling stays with the
 * browser (touch-action: pan-y), and the gesture only takes over once the finger clearly moves sideways.
 * Only the active panel takes up height, so a short tab never leaves a long empty scroll.
 */
export function SwipePager({
  index,
  onIndexChange,
  children,
  className = "",
}: {
  index: number
  onIndexChange: (i: number) => void
  children: React.ReactNode
  className?: string
}) {
  const panels = Children.toArray(children)
  const count = panels.length
  const rootRef = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<number | null>(null) // px offset while the finger is down
  const [settling, setSettling] = useState(false)
  const suppressClick = useRef(false)
  const indexRef = useRef(index)
  const changeRef = useRef(onIndexChange)
  useEffect(() => { indexRef.current = index; changeRef.current = onIndexChange }, [index, onIndexChange])

  useEffect(() => {
    const el = rootRef.current
    if (!el) return
    let startX = 0, startY = 0, startT = 0
    let axis: "x" | "y" | null = null
    let dx = 0
    let tracking = false

    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) { tracking = false; return }
      // Leave horizontally scrolling rows (chips, carousels) alone
      if ((e.target as HTMLElement).closest("[data-no-swipe], input, textarea")) { tracking = false; return }
      tracking = true
      axis = null
      dx = 0
      startX = e.touches[0].clientX
      startY = e.touches[0].clientY
      startT = performance.now()
    }
    const onMove = (e: TouchEvent) => {
      if (!tracking) return
      const x = e.touches[0].clientX - startX
      const y = e.touches[0].clientY - startY
      if (!axis) {
        if (Math.abs(x) < 8 && Math.abs(y) < 8) return
        axis = Math.abs(x) > Math.abs(y) * 1.15 ? "x" : "y"
        if (axis === "y") { tracking = false; return }
      }
      if (e.cancelable) e.preventDefault()
      const i = indexRef.current
      // Rubber band past the first and last tab
      const atEdge = (i === 0 && x > 0) || (i === count - 1 && x < 0)
      dx = atEdge ? x * 0.25 : x
      setDrag(dx)
    }
    const onEnd = () => {
      if (!tracking) return
      tracking = false
      if (axis !== "x") { setDrag(null); return }
      suppressClick.current = Math.abs(dx) > 6
      const width = el.clientWidth || 1
      const v = dx / Math.max(1, performance.now() - startT) // px per ms
      const i = indexRef.current
      let next = i
      if ((dx < -width * 0.22 || v < -0.45) && i < count - 1) next = i + 1
      else if ((dx > width * 0.22 || v > 0.45) && i > 0) next = i - 1
      setSettling(true)
      setDrag(null)
      if (next !== i) changeRef.current(next)
      window.setTimeout(() => setSettling(false), 320)
    }

    el.addEventListener("touchstart", onStart, { passive: true })
    el.addEventListener("touchmove", onMove, { passive: false })
    el.addEventListener("touchend", onEnd, { passive: true })
    el.addEventListener("touchcancel", onEnd, { passive: true })
    return () => {
      el.removeEventListener("touchstart", onStart)
      el.removeEventListener("touchmove", onMove)
      el.removeEventListener("touchend", onEnd)
      el.removeEventListener("touchcancel", onEnd)
    }
  }, [count])

  // Animate tab changes made by tapping the tab bar too
  const prevIndex = useRef(index)
  useEffect(() => {
    if (prevIndex.current === index) return
    prevIndex.current = index
    setSettling(true)
    const t = window.setTimeout(() => setSettling(false), 320)
    return () => clearTimeout(t)
  }, [index])

  const moving = drag !== null || settling
  const offset = drag ?? 0

  return (
    <div
      ref={rootRef}
      className={`overflow-hidden touch-pan-y ${className}`}
      onClickCapture={e => {
        if (suppressClick.current) { e.preventDefault(); e.stopPropagation(); suppressClick.current = false }
      }}
    >
      <div
        className="flex items-start will-change-transform"
        style={{
          transform: `translate3d(calc(${-index * 100}% + ${offset}px), 0, 0)`,
          transition: drag !== null ? "none" : "transform 300ms cubic-bezier(0.2, 0.8, 0.2, 1)",
        }}
      >
        {panels.map((panel, i) => (
          <div
            key={i}
            role="tabpanel"
            aria-hidden={i !== index}
            className="w-full shrink-0 min-w-0"
            // Neighbours are only laid out while a swipe or slide is in progress
            style={i === index ? undefined : moving && Math.abs(i - index) === 1 ? { maxHeight: "100dvh", overflow: "hidden" } : { height: 0, overflow: "hidden" }}
          >
            {panel}
          </div>
        ))}
      </div>
    </div>
  )
}
