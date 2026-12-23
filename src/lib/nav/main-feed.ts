'use client'

/**
 * "Home" always means the main feed (For You), whichever tab was left open there. The home screen can be hidden in
 * the background when Home is tapped, so the wish is kept until that screen is back, just before it is painted.
 */

let wanted = false
let screen: ((returning: boolean) => boolean) | null = null
let onMain = true

/** Called by the home screen: whether the main feed is the tab that is open there */
export const noteMainFeed = (open: boolean) => { onMain = open }
/** Home was asked for while it is in the background with another tab open */
export const mainFeedWaiting = () => wanted && !onMain

/** Asks for the main feed. True when the home screen was in view and had to change tab. */
export function openMainFeed(): boolean {
  if (!screen) { wanted = true; return false }
  return screen(false)
}

/** Called by the home screen while it is in view. `show` returns true if it had to change tab; `returning` means the screen is only just coming back. */
export function onOpenMainFeed(show: (returning: boolean) => boolean) {
  screen = show
  if (wanted) { wanted = false; show(true) }
  return () => { if (screen === show) screen = null }
}

export const isPlainClick = (e: React.MouseEvent) =>
  !e.defaultPrevented && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey
