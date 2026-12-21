'use client'

/**
 * Refreshing the home feed, like X.
 *  - Phones: pull the timeline down from the top. A ring fills as you pull; let go past the line and it spins
 *    while the feed reloads.
 *  - Desktop: a refresh button in the Home header.
 * Both ask the feed to reload with a `trackr:feed-refresh` event; the feed calls `detail.done()` when finished.
 */

import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { createPortal } from "react-dom"
import { RotateCw } from "lucide-react"

const TRIGGER = 72 // px of pull (after resistance) that starts a refresh
const MAX = 120

export function requestFeedRefresh(): Promise<void> {
  return new Promise(resolve => {
    let settled = false
    const done = () => { if (!settled) { settled = true; resolve() } }
    window.dispatchEvent(new CustomEvent("trackr:feed-refresh", { detail: { done } }))
    // Never spin forever, even if no feed answered
    setTimeout(done, 8000)
  })
}

const noopSubscribe = () => () => {}

function haptic() {
  try { navigator.vibrate?.(8) } catch { /* not supported */ }
}

export function PullToRefresh({ scrollerId = "main-feed-container" }: { scrollerId?: string }) {
  const ring = useRef<HTMLDivElement>(null)
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false)
  const [refreshing, setRefreshing] = useState(false)
  const refreshingRef = useRef(false)

  useEffect(() => {
    const scroller = document.getElementById(scrollerId)
    const el = ring.current
    if (!scroller || !el || !mounted) return
    if (!window.matchMedia("(max-width: 767px)").matches) return

    let startY = 0
    let startX = 0
    let pulling = false
    let dist = 0
    let armed = false

    const paint = (d: number, animate: boolean) => {
      const p = Math.min(d / TRIGGER, 1)
      el.style.transition = animate ? "transform 260ms cubic-bezier(.2,.8,.2,1), opacity 200ms" : "none"
      el.style.transform = `translate(-50%, ${d - 56}px)`
      el.style.opacity = d > 4 ? "1" : "0"
      el.style.setProperty("--p", String(p))
      el.dataset.ready = p >= 1 ? "1" : "0"
    }

    const onStart = (e: TouchEvent) => {
      if (refreshingRef.current || scroller.scrollTop > 0 || e.touches.length !== 1) return
      startY = e.touches[0].clientY
      startX = e.touches[0].clientX
      pulling = true
      dist = 0
      armed = false
    }

    const onMove = (e: TouchEvent) => {
      if (!pulling) return
      const dy = e.touches[0].clientY - startY
      const dx = e.touches[0].clientX - startX
      if (dist === 0 && (dy <= 0 || Math.abs(dx) > Math.abs(dy))) {
        // Scrolling up or swiping sideways: not a pull
        if (dy < 0 || Math.abs(dx) > 8) pulling = false
        return
      }
      if (scroller.scrollTop > 0) { pulling = false; return }
      if (e.cancelable) e.preventDefault()
      dist = Math.min(MAX, dy * 0.5)
      if (dist >= TRIGGER && !armed) { armed = true; haptic() }
      if (dist < TRIGGER) armed = false
      paint(dist, false)
    }

    const onEnd = async () => {
      if (!pulling) return
      pulling = false
      if (dist >= TRIGGER) {
        refreshingRef.current = true
        setRefreshing(true)
        paint(TRIGGER, true)
        await requestFeedRefresh()
        refreshingRef.current = false
        setRefreshing(false)
      }
      dist = 0
      paint(0, true)
    }

    scroller.addEventListener("touchstart", onStart, { passive: true })
    scroller.addEventListener("touchmove", onMove, { passive: false })
    scroller.addEventListener("touchend", onEnd)
    scroller.addEventListener("touchcancel", onEnd)
    return () => {
      scroller.removeEventListener("touchstart", onStart)
      scroller.removeEventListener("touchmove", onMove)
      scroller.removeEventListener("touchend", onEnd)
      scroller.removeEventListener("touchcancel", onEnd)
    }
  }, [scrollerId, mounted])

  if (!mounted) return null
  return createPortal(
    <div
      ref={ring}
      aria-hidden={!refreshing}
      role="status"
      className="ptr-ring md:hidden fixed left-1/2 top-[104px] z-40 w-10 h-10 rounded-full bg-white dark:bg-[#16181c] shadow-[0_4px_16px_rgba(15,20,25,0.16)] grid place-items-center pointer-events-none"
      style={{ transform: "translate(-50%, -56px)", opacity: 0 }}
      data-refreshing={refreshing ? "1" : "0"}
    >
      <svg viewBox="0 0 36 36" className="w-6 h-6 ptr-svg">
        <circle cx="18" cy="18" r="14" fill="none" strokeWidth="3.4" className="stroke-[#eff3f4] dark:stroke-[#2f3336]" />
        <circle
          cx="18" cy="18" r="14" fill="none" strokeWidth="3.4" strokeLinecap="round"
          className="ptr-arc stroke-[#7C3AED]"
          pathLength={100}
        />
      </svg>
      <span className="sr-only">{refreshing ? "Refreshing feed" : ""}</span>
    </div>,
    document.body
  )
}

export function FeedRefreshButton() {
  const [spinning, setSpinning] = useState(false)
  return (
    <button
      type="button"
      onClick={async () => {
        if (spinning) return
        setSpinning(true)
        document.getElementById("main-feed-container")?.scrollTo({ top: 0, behavior: "smooth" })
        await requestFeedRefresh()
        setSpinning(false)
      }}
      className="ml-auto grid place-items-center w-9 h-9 rounded-full text-[#0f1419] dark:text-[#e7e9ea] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] active:scale-95 transition-all cursor-pointer"
      aria-label="Refresh feed"
      title="Refresh feed"
    >
      <RotateCw className={`w-[18px] h-[18px] ${spinning ? "animate-spin" : ""}`} strokeWidth={2.2} />
    </button>
  )
}
