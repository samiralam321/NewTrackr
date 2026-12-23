'use client'

/**
 * The ⋮ menu on a post, comment or chat: a small card that grows out of the button, so it opens right under the
 * finger and the post stays in view. On phones a tap outside, a scroll or Back closes it.
 */

import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react"
import { createPortal } from "react-dom"
import { useBackToClose } from "@/lib/overlay-history"
import { isPhoneLayout, pageZoom, subscribeLayoutWidth } from "@/lib/layout-width"

export type PostMenuItem = {
  key: string
  label: string
  icon: React.ReactNode
  onSelect: () => void
  danger?: boolean
}

export function useIsPhone() {
  return useSyncExternalStore(subscribeLayoutWidth, isPhoneLayout, () => false)
}

/** Desktop: is there too little room under this button for a menu? */
export const opensUp = (button: Element, rows = 5) => button.getBoundingClientRect().bottom + (rows * 42 + 24) * pageZoom() > window.innerHeight

const CARD = "rounded-[20px] bg-white dark:bg-[#1c1e22] py-1.5 overflow-hidden shadow-[0_12px_40px_rgba(15,20,25,0.22),0_0_0_1px_rgba(15,20,25,0.06)] dark:shadow-[0_12px_40px_rgba(0,0,0,0.6),0_0_0_1px_rgba(255,255,255,0.09)]"

function Rows({ items }: { items: PostMenuItem[] }) {
  return items.map((item, i) => (
    <div key={item.key} role="none">
      {/* A line before the actions that remove or report */}
      {item.danger && i > 0 && !items[i - 1].danger && <div role="separator" className="my-1.5 mx-4 h-px bg-[#e6eaed] dark:bg-white/10" />}
      <button
        type="button"
        role="menuitem"
        onClick={item.onSelect}
        className={`w-full flex items-center gap-3.5 pl-4 pr-6 h-[46px] md:h-10 text-left text-[16px] md:text-[15px] font-medium cursor-pointer outline-none hover:bg-black/[0.04] focus-visible:bg-black/[0.05] active:bg-black/[0.07] dark:hover:bg-white/[0.06] dark:focus-visible:bg-white/[0.07] dark:active:bg-white/10 ${item.danger ? "text-[#d91c2a] dark:text-[#ff6b75]" : "text-[#0f1419] dark:text-[#e7e9ea]"}`}
      >
        <span className={`w-5 h-5 grid place-items-center shrink-0 ${item.danger ? "" : "text-[#536471] dark:text-[#8b98a5]"}`}>{item.icon}</span>
        <span className="truncate">{item.label}</span>
      </button>
    </div>
  ))
}

export function PostMenu({ open, onClose, items, up = false, alignLeft = false, anchor, zIndex = 200, label = "Post options" }: {
  open: boolean
  onClose: () => void
  items: PostMenuItem[]
  /** Desktop: open above the button */
  up?: boolean
  /** Desktop: grow to the right, for a button near the left edge */
  alignLeft?: boolean
  /** Phones: the ⋮ button the menu grows out of */
  anchor?: Element | null
  zIndex?: number
  label?: string
}) {
  const isPhone = useIsPhone()
  const box = useRef<HTMLDivElement>(null)
  useBackToClose(open && isPhone, onClose)

  // Escape closes, arrows move
  useEffect(() => {
    if (!open) return
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onClose()
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return
      e.preventDefault()
      const rows = [...(box.current?.querySelectorAll("button") || [])]
      const at = rows.indexOf(document.activeElement as HTMLButtonElement)
      rows[e.key === "ArrowDown" ? (at + 1) % rows.length : (at <= 0 ? rows.length : at) - 1]?.focus()
    }
    window.addEventListener("keydown", key)
    return () => window.removeEventListener("keydown", key)
  }, [open, onClose])

  // Phones: right under the button, or above it when there is no room. Measured before it is painted.
  useLayoutEffect(() => {
    const card = box.current
    if (!open || !isPhone || !card || !anchor) return
    const z = pageZoom(), r = anchor.getBoundingClientRect()
    const b = { top: r.top / z, bottom: r.bottom / z, left: r.left / z, right: r.right / z, width: r.width / z }
    const h = card.offsetHeight
    const below = b.bottom + 4 + h <= window.innerHeight / z - 12
    const top = below ? b.bottom + 4 : Math.max(12, b.top - 4 - h)
    card.style.top = `${top}px`
    // Something near the left edge: lined up with its left side instead
    const left = b.right - card.offsetWidth < 10
    card.style.right = left ? "auto" : `${Math.max(10, window.innerWidth / z - b.right)}px`
    card.style.left = left ? `${Math.max(10, b.left)}px` : "auto"
    card.style.transformOrigin = `${left ? `${b.width / 2}px` : `calc(100% - ${b.width / 2}px)`} ${below ? "0" : "100%"}`
  }, [open, isPhone, anchor, items.length])

  if (isPhone) {
    if (typeof document === "undefined") return null
    return createPortal(
      <div
        className="smooth-layer pop-layer post-menu-container fixed inset-0"
        style={{ zIndex }}
        data-state={open ? "open" : "closed"}
        aria-hidden={!open}
        inert={!open}
      >
        <div className="pop-shade absolute inset-0 bg-black/20 dark:bg-black/45 touch-none" onClick={onClose} onTouchMove={onClose} />
        <div ref={box} role="menu" aria-label={label} className={`pop-card absolute w-max min-w-[216px] max-w-[min(300px,calc(100vw-20px))] ${CARD}`}>
          <Rows items={items} />
        </div>
      </div>,
      document.body
    )
  }

  if (!open) return null
  return (
    <div
      ref={box}
      role="menu"
      aria-label={label}
      className={`absolute ${alignLeft ? "left-0" : "right-0"} ${up ? "bottom-9" : "top-9"} ${up ? (alignLeft ? "origin-bottom-left" : "origin-bottom-right") : alignLeft ? "origin-top-left" : "origin-top-right"} w-max min-w-[200px] max-w-[280px] z-50 animate-in fade-in zoom-in-95 duration-150 ${CARD}`}
    >
      <Rows items={items} />
    </div>
  )
}
