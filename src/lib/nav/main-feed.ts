'use client'

/**
 * "Home" always means the main feed (For You), whichever tab was left open there. The home screen can be hidden in
 * the background when Home is tapped, so the wish is kept until that screen is back, just before it is painted.
 */

let wanted = false
let screen: (() => boolean) | null = null

/** Asks for the main feed. True when the home screen was in view and had to change tab. */
export function openMainFeed(): boolean {
  if (!screen) { wanted = true; return false }
  return screen()
}

/** Called by the home screen while it is in view. `show` returns true if it had to change tab. */
export function onOpenMainFeed(show: () => boolean) {
  screen = show
  if (wanted) { wanted = false; show() }
  return () => { if (screen === show) screen = null }
}

export const isPlainClick = (e: React.MouseEvent) =>
  !e.defaultPrevented && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey
