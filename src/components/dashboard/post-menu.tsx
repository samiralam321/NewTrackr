'use client'

/**
 * The ⋮ menu on a post. Phones get an X-style action sheet from the bottom (big rows, the author on top,
 * Cancel at the bottom); desktop gets a compact popover under the button.
 */

import { useSyncExternalStore } from "react"
import { BottomSheet } from "@/components/ui/smooth-sheet"

export type PostMenuItem = {
  key: string
  label: string
  icon: React.ReactNode
  onSelect: () => void
  danger?: boolean
  /** Shown briefly after a copy action */
  doneLabel?: string | null
  /** Draw a divider above this row */
  separated?: boolean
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

export function PostMenu({
  open,
  onClose,
  items,
  author,
  up = false,
  zIndex,
  label = "Post options",
  cancel = true,
}: {
  open: boolean
  onClose: () => void
  items: PostMenuItem[]
  author: { name: string; handle: string; avatar: string }
  /** Desktop: open above the button, for rows near the bottom of the screen */
  up?: boolean
  zIndex?: number
  label?: string
  cancel?: boolean
}) {
  const isPhone = useIsPhone()

  if (isPhone) {
    return (
      <BottomSheet open={open} onClose={onClose} label={label} zIndex={zIndex} className="post-menu-container">
        <div className="flex items-center gap-3 px-5 pt-1 pb-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={author.avatar} alt="" className="w-9 h-9 rounded-full object-cover" />
          <div className="min-w-0">
            <p className="text-[15px] font-bold text-[#0f1419] dark:text-[#e7e9ea] truncate">{author.name}</p>
            <p className="text-[13px] text-[#536471] dark:text-[#71767b] truncate">@{author.handle}</p>
          </div>
        </div>
        <div className="border-t border-[#eff3f4] dark:border-[#2f3336] py-1">
          {items.map(item => (
            <div key={item.key}>
              {item.separated && <div className="mx-5 my-1 h-px bg-[#eff3f4] dark:bg-[#2f3336]" />}
              <button
                type="button"
                onClick={item.onSelect}
                className={`w-full flex items-center gap-4 px-5 h-[52px] text-left text-[16px] font-bold active:bg-black/[0.04] dark:active:bg-white/[0.06] ${
                  item.danger ? "text-[#f4212e]" : "text-[#0f1419] dark:text-[#e7e9ea]"
                }`}
              >
                <span className={`w-5 h-5 grid place-items-center shrink-0 ${item.danger ? "" : "text-[#536471] dark:text-[#71767b]"}`}>{item.icon}</span>
                <span className={item.doneLabel ? "text-emerald-600 dark:text-emerald-400" : ""}>{item.doneLabel || item.label}</span>
              </button>
            </div>
          ))}
        </div>
        {cancel ? <div className="px-4 pt-1 pb-3">
          <button
            type="button"
            onClick={onClose}
            className="w-full h-12 rounded-full border border-[#cfd9de] dark:border-[#536471] text-[16px] font-bold text-[#0f1419] dark:text-[#e7e9ea] active:bg-black/[0.04] dark:active:bg-white/[0.06]"
          >
            Cancel
          </button>
        </div> : <div className="h-3" />}
      </BottomSheet>
    )
  }

  if (!open) return null
  return (
    <div
      role="menu"
      className={`absolute right-0 ${up ? "bottom-9 origin-bottom-right" : "top-9 origin-top-right"} w-60 bg-white dark:bg-black rounded-2xl shadow-[0_0_15px_rgba(101,119,134,0.2),0_0_3px_1px_rgba(101,119,134,0.15)] dark:shadow-[0_0_15px_rgba(255,255,255,0.12),0_0_3px_1px_rgba(255,255,255,0.08)] py-1.5 z-50 animate-in fade-in zoom-in-95 duration-150 overflow-hidden`}
    >
      {items.map(item => (
        <div key={item.key}>
          {item.separated && <div className="my-1 h-px bg-[#eff3f4] dark:bg-[#2f3336]" />}
          <button
            type="button"
            role="menuitem"
            onClick={item.onSelect}
            className={`w-full flex items-center gap-3 px-4 py-2.5 text-left text-[15px] font-bold transition-colors cursor-pointer hover:bg-[#f7f9f9] dark:hover:bg-[#16181c] ${
              item.danger ? "text-[#f4212e]" : "text-[#0f1419] dark:text-[#e7e9ea]"
            }`}
          >
            <span className={`w-[18px] h-[18px] grid place-items-center shrink-0 ${item.danger ? "" : "text-[#536471] dark:text-[#71767b]"}`}>{item.icon}</span>
            <span className={item.doneLabel ? "text-emerald-600 dark:text-emerald-400" : ""}>{item.doneLabel || item.label}</span>
          </button>
        </div>
      ))}
    </div>
  )
}
