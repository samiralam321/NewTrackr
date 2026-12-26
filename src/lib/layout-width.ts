/**
 * Layout width in CSS pixels as the page is laid out. On a phone with Chrome's "Desktop site" turned on,
 * the page is zoomed back to phone size (see layout.tsx), so window.innerWidth (about 980) is not the width
 * the layout uses: divide by the zoom.
 */
export function pageZoom(): number {
  if (typeof document === "undefined") return 1
  const z = parseFloat(document.documentElement.style.getPropertyValue("--pdm-zoom"))
  return document.documentElement.classList.contains("phone-desktop-mode") && z > 0 ? z : 1
}

/**
 * Asking the browser for its width makes it work out the whole page first when something on it has just changed. Every
 * post asks, so with a long list open one tap cost a second on a slow phone. It is asked once, and again on a resize.
 */
let width: number | null = null
if (typeof window !== "undefined") window.addEventListener("resize", () => { width = null }, { capture: true })

export function layoutWidth(): number {
  if (typeof window === "undefined") return 1280
  return (width ??= window.innerWidth) / pageZoom()
}

/** Is the phone layout showing? Use this, not a media query: those see the 980 of "Desktop site" */
export const isPhoneLayout = () => layoutWidth() < 768

/** For useSyncExternalStore: re-check on resize/rotation */
export function subscribeLayoutWidth(cb: () => void) {
  window.addEventListener("resize", cb)
  return () => window.removeEventListener("resize", cb)
}
