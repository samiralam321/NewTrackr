/** Pages with swipeable tabs scroll inside the open tab, not in <main> */
function inner(main?: HTMLElement) {
  return main?.querySelector<HTMLElement>('[data-active-scroller]') ?? main
}

/** On screen, and not in a parked page or one that is just sliding away (tab-keeper.tsx) */
export const inView = (el: HTMLElement) => !el.closest('[data-parked],[data-motion="out"]') && el.getClientRects().length > 0

/** The scrolling column of the page on screen. Tabs kept in the background have one too, so ids are not enough. */
export function visibleScroller(id = 'main-feed-container'): HTMLElement | null {
  const all = Array.from(document.querySelectorAll<HTMLElement>(`#${id}`))
  return inner(all.find(inView)) ?? null
}

/** The scroller of every <main> that is on screen (not in a background tab). */
export function visibleMains(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>('main')).filter(inView).map(el => inner(el)!)
}

/**
 * Smoothly scrolls the main timeline feed (or current active main view / window) to the top,
 * matching the authentic Twitter/X interaction when clicking 'Home' or the active feed tab.
 */
export function scrollToFeedTop() {
  if (typeof window === 'undefined') return

  // 1. Primary: Scroll the central timeline container on dashboard
  const mainFeed = 
    visibleScroller() || visibleMains()[0]

  if (mainFeed) {
    mainFeed.scrollTo({
      top: 0,
      behavior: 'smooth'
    })
  }

  // 2. Also scroll window to top for mobile browsers or fallback layouts
  window.scrollTo({
    top: 0,
    behavior: 'smooth'
  })

  // 3. Dispatch an event in case any feed component wants to hook into top-scroll
  window.dispatchEvent(new CustomEvent('feed:scroll-to-top'))
}
