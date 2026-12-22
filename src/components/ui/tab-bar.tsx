'use client'

import { useEffect } from "react"

/**
 * The X-style tab bar used above every SwipePager. Give both the same `barRef`: the pager moves the underline in
 * step with the finger. Tabs that don't fit scroll sideways, and the open one is kept in the middle.
 */
export function TabBar<T extends string>({
  tabs,
  value,
  onChange,
  onReselect,
  label,
  barRef,
  className = "",
}: {
  tabs: readonly { id: T; label: string }[]
  value: T
  onChange: (id: T) => void
  /** The open tab was tapped again */
  onReselect?: () => void
  label: string
  barRef: React.RefObject<HTMLDivElement | null>
  className?: string
}) {
  useEffect(() => {
    const bar = barRef.current
    const tab = bar?.querySelector<HTMLElement>('[aria-selected="true"]')
    if (!bar || !tab || bar.scrollWidth <= bar.clientWidth) return
    // Only the bar moves: scrollIntoView would also stop the list's own scrolling
    bar.scrollTo({ left: tab.offsetLeft + tab.offsetWidth / 2 - bar.clientWidth / 2, behavior: "smooth" })
  }, [value, barRef])

  return (
    <div ref={barRef} role="tablist" aria-label={label} className={`group/bar relative flex shrink-0 overflow-x-auto overflow-y-hidden overscroll-x-contain no-scrollbar ${className}`}>
      {tabs.map(t => {
        const on = t.id === value
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => (on ? onReselect?.() : onChange(t.id))}
            className="relative flex-1 min-w-fit h-[53px] px-4 text-[15px] whitespace-nowrap hover:bg-black/[0.03] dark:hover:bg-white/[0.04] cursor-pointer select-none"
          >
            {/* The hidden bold copy keeps the width the same, so nothing shifts when a tab opens */}
            <span className="inline-grid justify-items-center">
              <span className={`[grid-area:1/1] ${on ? "font-bold text-[#0f1419] dark:text-[#e7e9ea]" : "font-medium text-[#536471] dark:text-[#71767b]"}`}>{t.label}</span>
              <span aria-hidden="true" className="[grid-area:1/1] invisible font-bold">{t.label}</span>
            </span>
            {/* Shown until the pager takes over the moving underline */}
            {on && <span className="group-data-[live]/bar:hidden absolute bottom-0 left-1/2 -translate-x-1/2 h-1 w-14 rounded-full bg-violet-600" />}
          </button>
        )
      })}
      <span data-underline="" aria-hidden="true" className="hidden group-data-[live]/bar:block pointer-events-none absolute bottom-0 left-0 h-1 w-14 rounded-full bg-violet-600 will-change-transform" />
    </div>
  )
}
