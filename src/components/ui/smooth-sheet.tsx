'use client'

/**
 * Bottom sheets and side drawers that stay smooth on mid-range Android phones.
 *
 * Why not framer-motion here: its spring moves the panel from JavaScript on every frame, and the first
 * frames land while React is still mounting the panel, so the slide stutters. These panels are moved by
 * CSS transitions on `transform` (run by the GPU compositor), are mounted closed and only slide once the
 * browser has painted them, and stay mounted after first use so reopening costs nothing. Drag-to-close
 * writes the transform straight to the element, then hands back to the transition.
 */

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react"
import { createPortal } from "react-dom"
import { useBackToClose } from "@/lib/overlay-history"
import { pageZoom } from "@/lib/layout-width"
import { holdStill } from "@/lib/calm"

const noop = () => () => {}
function useIsClient() {
  return useSyncExternalStore(noop, () => true, () => false)
}

/** Mounted from the first open (or `warm`) on; `shown` turns on a frame after mount so the slide is animated. */
function usePanelState(open: boolean, warm = false) {
  const [everOpened, setEverOpened] = useState(open)
  const [painted, setPainted] = useState(false)
  if (open && !everOpened) setEverOpened(true)

  useEffect(() => {
    if (!open) return
    let r2 = 0
    const r1 = requestAnimationFrame(() => { r2 = requestAnimationFrame(() => setPainted(true)) })
    return () => { cancelAnimationFrame(r1); cancelAnimationFrame(r2) }
  }, [open])

  useEffect(() => (open ? holdStill() : undefined), [open])

  return { mounted: everOpened || warm, shown: open && painted }
}

type Axis = "y" | "x-left"

function useDragToClose(axis: Axis, onClose: () => void) {
  const panelRef = useRef<HTMLDivElement>(null)
  const start = useRef<{ p: number; t: number; other: number; active: boolean; decided: boolean } | null>(null)

  const onPointerDown = useCallback((e: React.PointerEvent) => {
    const panel = panelRef.current
    if (!panel || e.pointerType === "mouse") return
    // Let inner scroll areas scroll; only drag the sheet when it is scrolled to the top
    const scroller = (e.target as HTMLElement).closest("[data-sheet-scroll]") as HTMLElement | null
    if (axis === "y" && scroller && scroller.scrollTop > 0) return
    start.current = {
      p: axis === "y" ? e.clientY : e.clientX,
      other: axis === "y" ? e.clientX : e.clientY,
      t: performance.now(),
      active: false,
      decided: false,
    }
  }, [axis])

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    const s = start.current
    const panel = panelRef.current
    if (!s || !panel) return
    const along = (axis === "y" ? e.clientY : e.clientX) - s.p
    const across = (axis === "y" ? e.clientX : e.clientY) - s.other
    if (!s.decided) {
      if (Math.abs(along) < 6 && Math.abs(across) < 6) return
      s.decided = true
      s.active = Math.abs(along) > Math.abs(across) && (axis === "y" ? along > 0 : along < 0)
      if (!s.active) { start.current = null; return }
      panel.style.transition = "none"
    }
    if (!s.active) return
    const d = (axis === "y" ? Math.max(0, along) : Math.min(0, along)) / pageZoom()
    panel.style.transform = axis === "y" ? `translate3d(0,${d}px,0)` : `translate3d(${d}px,0,0)`
  }, [axis])

  const onPointerEnd = useCallback((e: React.PointerEvent) => {
    const s = start.current
    const panel = panelRef.current
    start.current = null
    if (!s || !s.active || !panel) return
    const along = (axis === "y" ? e.clientY : e.clientX) - s.p
    const dist = (axis === "y" ? along : -along) / pageZoom()
    const velocity = dist / Math.max(1, performance.now() - s.t) // px per ms
    panel.style.transition = ""
    panel.style.transform = ""
    if (dist > 80 || velocity > 0.5) onClose()
  }, [axis, onClose])

  return { panelRef, handlers: { onPointerDown, onPointerMove, onPointerUp: onPointerEnd, onPointerCancel: onPointerEnd } }
}

/**
 * A list at its top that is pulled down belongs to the sheet, not to the list. The browser would start scrolling the
 * list and cancel the drag, so it is told not to, only for that one movement.
 */
function usePullFromList(panelRef: React.RefObject<HTMLDivElement | null>, mounted: boolean) {
  useEffect(() => {
    const panel = panelRef.current
    if (!mounted || !panel) return
    let from: { x: number; y: number } | null = null
    const start = (e: TouchEvent) => {
      const list = (e.target as Element).closest("[data-sheet-scroll]")
      from = e.touches.length === 1 && list && list.scrollTop <= 0 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null
    }
    const move = (e: TouchEvent) => {
      if (!from || !e.cancelable) return
      const down = e.touches[0].clientY - from.y
      if (down > Math.abs(e.touches[0].clientX - from.x)) e.preventDefault()
      else if (down < 0) from = null // the list is being scrolled
    }
    panel.addEventListener("touchstart", start, { passive: true })
    panel.addEventListener("touchmove", move, { passive: false })
    return () => { panel.removeEventListener("touchstart", start); panel.removeEventListener("touchmove", move) }
  }, [panelRef, mounted])
}

function useEscape(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose() }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onClose])
}

export function BottomSheet({
  open,
  onClose,
  label,
  children,
  className = "",
  zIndex = 200,
  warm = false,
}: {
  open: boolean
  onClose: () => void
  label: string
  children: React.ReactNode
  className?: string
  zIndex?: number
  /** Made ready while closed, so that the first tap only has to slide it */
  warm?: boolean
}) {
  const isClient = useIsClient()
  const { mounted, shown } = usePanelState(open, warm)
  const { panelRef, handlers } = useDragToClose("y", onClose)
  usePullFromList(panelRef, isClient && mounted)
  useEscape(open, onClose)
  useBackToClose(open, onClose)
  if (!isClient || !mounted) return null

  return createPortal(
    <div
      className="smooth-layer fixed inset-0"
      style={{ zIndex }}
      data-state={shown ? "open" : "closed"}
      aria-hidden={!open}
      inert={!open}
    >
      <div className="smooth-backdrop absolute inset-0 bg-[#0f1419]/40 dark:bg-[#5b7083]/30" onClick={onClose} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className={`smooth-sheet absolute inset-x-0 bottom-0 bg-white dark:bg-black rounded-t-[20px] shadow-[0_-8px_40px_rgba(0,0,0,0.12)] pb-[env(safe-area-inset-bottom,0px)] touch-pan-x ${className}`}
        {...handlers}
      >
        <div className="flex justify-center pt-2.5 pb-1.5" aria-hidden="true">
          <div className="w-10 h-1 rounded-full bg-[#cfd9de] dark:bg-[#333639]" />
        </div>
        {children}
      </div>
    </div>,
    document.body
  )
}

export function SideDrawer({
  open,
  onClose,
  label,
  children,
  className = "",
}: {
  open: boolean
  onClose: () => void
  label: string
  children: React.ReactNode
  className?: string
}) {
  const isClient = useIsClient()
  const { mounted, shown } = usePanelState(open)
  const { panelRef, handlers } = useDragToClose("x-left", onClose)
  useEscape(open, onClose)
  useBackToClose(open, onClose)
  if (!isClient || !mounted) return null

  return createPortal(
    <div
      className="smooth-layer fixed inset-0 z-[200]"
      data-state={shown ? "open" : "closed"}
      aria-hidden={!open}
      inert={!open}
    >
      <div className="smooth-backdrop absolute inset-0 bg-black/40 dark:bg-[#5b7083]/30" onClick={onClose} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className={`smooth-drawer absolute inset-y-0 left-0 w-[82%] max-w-[300px] bg-white dark:bg-black flex flex-col shadow-2xl pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] touch-pan-y ${className}`}
        {...handlers}
      >
        {children}
      </div>
    </div>,
    document.body
  )
}
