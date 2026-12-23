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

export function layoutWidth(): number {
  if (typeof window === "undefined") return 1280
  return window.innerWidth / pageZoom()
}

/** Is the phone layout showing? Use this, not a media query: those see the 980 of "Desktop site" */
export const isPhoneLayout = () => layoutWidth() < 768

/** For useSyncExternalStore: re-check on resize/rotation */
export function subscribeLayoutWidth(cb: () => void) {
  window.addEventListener("resize", cb)
  return () => window.removeEventListener("resize", cb)
}
