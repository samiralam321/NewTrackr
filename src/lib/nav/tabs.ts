'use client'

/**
 * Which tab the person just tapped. The router only changes the address once the next page is ready, so the
 * bars and TabKeeper follow this value instead: the tap shows its result on the very next frame.
 */

import { useSyncExternalStore } from "react"
import { usePathname } from "next/navigation"

/** Screens that stay alive in the background once opened, like the tabs of a native app. */
export const KEPT_TABS = ["/dashboard", "/challenges", "/notifications", "/messages", "/profile", "/explore"]

let intent: string | null = null
let superseded: string | null = null
let timer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()

function set(next: string | null) {
  clearTimeout(timer)
  if (next !== null) timer = setTimeout(() => set(null), 8000) // navigation failed: go back to the real page
  if (next === intent) return
  superseded = next === null ? null : intent
  intent = next
  listeners.forEach(l => l())
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => { listeners.delete(l) }
}

/** Call from a tab link's onClick. Ignores new-tab clicks and clicks something else already handled. */
export function tapTab(e: React.MouseEvent, href: string) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  set(href)
}

/** The same for a page that is opened from code. Pages that are not kept show their own loading state. */
export function wantTab(href: string) {
  if (KEPT_TABS.includes(href) && window.location.pathname !== href) set(href)
}

export const clearTabIntent = () => set(null)
export const pendingTab = () => intent

/** The router has arrived at `pathname`. */
export function settleTab(pathname: string) {
  // Arriving at a tab that was tapped just before the current one: the newer tap is still on its way
  if (intent !== null && pathname === superseded && pathname !== intent) return
  set(null)
}

export function useTabIntent() {
  return useSyncExternalStore(subscribe, () => intent, () => null)
}

/** The path the person is looking at (the tapped tab while its page is still on its way). */
export function useShownPath() {
  const pathname = usePathname()
  return useTabIntent() ?? pathname
}
