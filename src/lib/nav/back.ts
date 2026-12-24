'use client'

/**
 * The arrow at the top of a page. A page opened from a notification or a shared link has nothing of Trackr behind it:
 * Back would do nothing, or leave the app, so it goes to `otherwise` (Home).
 */
export function goBack(router: { back: () => void; replace: (href: string) => void }, otherwise = "/dashboard") {
  // Only counts pages of this site. Older browsers don't have it and count everything
  const nav = (window as Window & { navigation?: { canGoBack?: boolean } }).navigation
  if (nav?.canGoBack ?? window.history.length > 1) router.back()
  else router.replace(otherwise)
}
