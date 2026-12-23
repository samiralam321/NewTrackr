'use client'

/**
 * Refreshing the home feed, like X.
 *  - Phones: pull the timeline down from the top. A ring fills as you pull; let go past the line and it spins
 *    while the feed reloads.
 *  - Desktop: a refresh button in the Home header.
 * Both ask the feed to reload with a `trackr:feed-refresh` event; the feed calls `detail.done()` when finished.
 */

import { visibleScroller } from "@/lib/utils/scroll"
import { isPhoneLayout, pageZoom } from "@/lib/layout-width"
import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { createPortal } from "react-dom"
import { useRouter } from "next/navigation"
import { RotateCw } from "lucide-react"

const TRIGGER = 72 // px of pull (after resistance) that starts a refresh
const MAX = 120

const AT_TOP = 2 // px; momentum scrolling can leave the list a fraction of a pixel from 0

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

export function PullToRefresh({
  scrollerId = "main-feed-container",
  refreshServer = false,
  top = 104,
}: {
  scrollerId?: string
  /** Where the ring comes down from: the bottom of the page's sticky header */
  top?: number
  /** Also re-render the server parts of the page (e.g. profile counts) */
  refreshServer?: boolean
}) {
  const router = useRouter()
  const ring = useRef<HTMLDivElement>(null)
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false)
  const [refreshing, setRefreshing] = useState(false)
  const refreshingRef = useRef(false)

  useEffect(() => {
    const list = () => visibleScroller(scrollerId) // the open tab's list
    const scroller = list()?.closest("main")
    const el = ring.current
    if (!scroller || !el || !mounted) return
    if (!isPhoneLayout()) return

    let startY = 0
    let startX = 0
    let tracking = false // finger down at the top of the list
    let decided = false // direction locked in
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
      tracking = false
      if (refreshingRef.current || e.touches.length !== 1) return
      if ((list()?.scrollTop ?? 0) > AT_TOP) return
      startY = e.touches[0].clientY
      startX = e.touches[0].clientX
      tracking = true
      decided = false
      pulling = false
      dist = 0
      armed = false
    }

    const onMove = (e: TouchEvent) => {
      if (!tracking) return
      const dy = e.touches[0].clientY - startY
      const dx = e.touches[0].clientX - startX
      if (!decided) {
        // Ignore the first few pixels of finger wobble, then lock the direction
        if (Math.abs(dy) < 6 && Math.abs(dx) < 6) return
        decided = true
        pulling = dy > 0 && Math.abs(dy) > Math.abs(dx) && (list()?.scrollTop ?? 0) <= AT_TOP
        if (!pulling) { tracking = false; return }
        startY = e.touches[0].clientY - 6 // no jump when the pull starts
      }
      if (!pulling) return
      if (e.cancelable) e.preventDefault()
      const pull = Math.max(0, e.touches[0].clientY - startY) / pageZoom()
      dist = Math.min(MAX, pull * 0.55)
      if (dist >= TRIGGER && !armed) { armed = true; haptic() }
      if (dist < TRIGGER) armed = false
      paint(dist, false)
    }

    const run = async () => {
      if (refreshingRef.current) return
      refreshingRef.current = true
      setRefreshing(true)
      paint(TRIGGER, true)
      if (refreshServer) router.refresh()
      await requestFeedRefresh()
      refreshingRef.current = false
      setRefreshing(false)
      dist = 0
      paint(0, true)
    }

    const onEnd = async () => {
      const wasPulling = tracking && pulling
      tracking = false
      pulling = false
      if (!wasPulling) return
      if (dist >= TRIGGER) { await run(); return }
      dist = 0
      paint(0, true)
    }

    // Tapping Home again while already at the top refreshes, like X
    const onTapRefresh = () => { void run() }
    window.addEventListener("trackr:pull-refresh", onTapRefresh)

    scroller.addEventListener("touchstart", onStart, { passive: true })
    scroller.addEventListener("touchmove", onMove, { passive: false })
    scroller.addEventListener("touchend", onEnd)
    scroller.addEventListener("touchcancel", onEnd)
    return () => {
      scroller.removeEventListener("touchstart", onStart)
      scroller.removeEventListener("touchmove", onMove)
      scroller.removeEventListener("touchend", onEnd)
      scroller.removeEventListener("touchcancel", onEnd)
      window.removeEventListener("trackr:pull-refresh", onTapRefresh)
    }
  }, [scrollerId, mounted, refreshServer, router])

  if (!mounted) return null
  return createPortal(
    <div
      ref={ring}
      aria-hidden={!refreshing}
      role="status"
      className="ptr-ring md:hidden fixed left-1/2 z-40 w-10 h-10 rounded-full bg-white dark:bg-[#16181c] shadow-[0_4px_16px_rgba(15,20,25,0.16)] grid place-items-center pointer-events-none"
      style={{ top, transform: "translate(-50%, -56px)", opacity: 0 }}
      data-refreshing={refreshing ? "1" : "0"}
    >
      <svg viewBox="0 0 36 36" className="w-6 h-6 ptr-svg">
        <circle cx="18" cy="18" r="14" fill="none" strokeWidth="3.4" className="stroke-[#eff3f4] dark:stroke-[#2f3336]" />
        <circle
          cx="18" cy="18" r="14" fill="none" strokeWidth="3.4" strokeLinecap="round"
          className="ptr-arc stroke-violet-600"
          pathLength={100}
        />
      </svg>
      <span className="sr-only">{refreshing ? "Refreshing feed" : ""}</span>
    </div>,
    document.body
  )
}

export function FeedRefreshButton({ refreshServer = false, className = "ml-auto" }: { refreshServer?: boolean; className?: string }) {
  const router = useRouter()
  const [spinning, setSpinning] = useState(false)
  return (
    <button
      type="button"
      onClick={async () => {
        if (spinning) return
        setSpinning(true)
        visibleScroller()?.scrollTo({ top: 0, behavior: "smooth" })
        if (refreshServer) router.refresh()
        await requestFeedRefresh()
        setSpinning(false)
      }}
      className={`${className} grid place-items-center w-9 h-9 rounded-full text-[#0f1419] dark:text-[#e7e9ea] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] active:scale-95 transition-all cursor-pointer`}
      aria-label="Refresh feed"
      title="Refresh feed"
    >
      <RotateCw className={`w-[18px] h-[18px] ${spinning ? "animate-spin" : ""}`} strokeWidth={2.2} />
    </button>
  )
}
