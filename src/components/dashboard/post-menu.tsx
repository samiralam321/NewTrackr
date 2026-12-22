'use client'

/**
 * The ⋮ menu on a post or comment. Phones get a short sheet from the bottom: the everyday actions side by side,
 * the rest as rows. Tapping outside, swiping down or Back closes it. Desktop gets a compact popover by the button.
 */

import { useEffect, useRef, useSyncExternalStore } from "react"
import { BottomSheet } from "@/components/ui/smooth-sheet"

export type PostMenuItem = {
  key: string
  label: string
  icon: React.ReactNode
  onSelect: () => void
  danger?: boolean
  /** On phones: a square button with this short name, next to the others */
  tile?: string
}

const query = "(max-width: 767px)"
function subscribe(cb: () => void) {
  const m = window.matchMedia(query)
  m.addEventListener("change", cb)
  return () => m.removeEventListener("change", cb)
}
export function useIsPhone() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false)
}

/** Desktop: is there too little room under this button for a menu? */
export const opensUp = (button: Element, rows = 5) => button.getBoundingClientRect().bottom + rows * 42 + 24 > window.innerHeight

export function PostMenu({ open, onClose, items, up = false, zIndex, label = "Post options" }: {
  open: boolean
  onClose: () => void
  items: PostMenuItem[]
  /** Desktop: open above the button */
  up?: boolean
  zIndex?: number
  label?: string
}) {
  const isPhone = useIsPhone()
  const box = useRef<HTMLDivElement>(null)
  const popover = open && !isPhone

  // Desktop keyboard: Escape closes, arrows move
  useEffect(() => {
    if (!popover) return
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
  }, [popover, onClose])

  if (isPhone) {
    const tiles = items.filter(i => i.tile)
    const rows = items.filter(i => !i.tile)
    return (
      <BottomSheet open={open} onClose={onClose} label={label} zIndex={zIndex} className="post-menu-container">
        {tiles.length > 0 && (
          <div className="grid gap-2 px-4 pt-1.5 pb-1.5" style={{ gridTemplateColumns: `repeat(${tiles.length}, minmax(0, 1fr))` }}>
            {tiles.map(item => (
              <button key={item.key} type="button" onClick={item.onSelect} aria-label={item.label} className="h-[68px] rounded-2xl bg-[#f3f1f9] dark:bg-[#1b1a21] flex flex-col items-center justify-center gap-1.5 text-[#0f1419] dark:text-[#e7e9ea] active:scale-[0.96] active:bg-violet-600/15 transition-[transform,background-color] duration-150">
                <span className="grid place-items-center text-violet-600 dark:text-violet-400">{item.icon}</span>
                <span className="text-[13px] leading-4 font-semibold">{item.tile}</span>
              </button>
            ))}
          </div>
        )}
        <div className="pb-2">
          {rows.map(item => (
            <button
              key={item.key}
              type="button"
              onClick={item.onSelect}
              className={`w-full flex items-center gap-3.5 px-5 h-12 text-left text-[16px] font-semibold active:bg-black/[0.04] dark:active:bg-white/[0.06] ${item.danger ? "text-[#f4212e]" : "text-[#0f1419] dark:text-[#e7e9ea]"}`}
            >
              <span className={`w-5 h-5 grid place-items-center shrink-0 ${item.danger ? "" : "text-[#536471] dark:text-[#71767b]"}`}>{item.icon}</span>
              <span className="truncate">{item.label}</span>
            </button>
          ))}
        </div>
      </BottomSheet>
    )
  }

  if (!open) return null
  return (
    <div
      ref={box}
      role="menu"
      aria-label={label}
      className={`absolute right-0 ${up ? "bottom-9 origin-bottom-right" : "top-9 origin-top-right"} w-max min-w-[200px] max-w-[280px] bg-white dark:bg-black rounded-2xl shadow-[0_0_15px_rgba(101,119,134,0.2),0_0_3px_1px_rgba(101,119,134,0.15)] dark:shadow-[0_0_15px_rgba(255,255,255,0.12),0_0_3px_1px_rgba(255,255,255,0.08)] py-1 z-50 animate-in fade-in zoom-in-95 duration-150 overflow-hidden`}
    >
      {items.map(item => (
        <button
          key={item.key}
          type="button"
          role="menuitem"
          onClick={item.onSelect}
          className={`w-full flex items-center gap-3 px-4 h-10 text-left text-[15px] font-semibold transition-colors cursor-pointer outline-none hover:bg-[#f7f9f9] focus-visible:bg-[#f7f9f9] dark:hover:bg-[#16181c] dark:focus-visible:bg-[#16181c] ${item.danger ? "text-[#f4212e]" : "text-[#0f1419] dark:text-[#e7e9ea]"}`}
        >
          <span className={`w-[18px] h-[18px] grid place-items-center shrink-0 ${item.danger ? "" : "text-[#536471] dark:text-[#71767b]"}`}>{item.icon}</span>
          <span className="truncate">{item.label}</span>
        </button>
      ))}
    </div>
  )
}
