/**
 * Moving pictures (a profile's banner, the Arena berry) make a phone draw a new picture all the time. They hold still
 * for a moment after a tap, while something scrolls and for as long as a sheet is open, so that has the phone to itself.
 *
 * Marked on the picture itself: a mark on the whole page would make the browser look at every element again.
 */

const AFTER_TAP = 900
const AFTER_SCROLL = 300
let sheets = 0
let until = 0
let still = false
let timer: ReturnType<typeof setTimeout> | undefined
let installed = false

const mark = (next: boolean) => {
  still = next
  document.querySelectorAll(".bn-root, .am").forEach(el => el.toggleAttribute("data-calm", next))
}

/** Lets them go once nothing holds them any more. One timer at a time: this is asked on every step of a scroll. */
function settle() {
  timer = undefined
  if (sheets > 0) return
  const left = until - performance.now()
  if (left > 0) timer = setTimeout(settle, left)
  else mark(false)
}

function hold(ms: number) {
  until = Math.max(until, performance.now() + ms)
  if (!still) mark(true)
  timer ??= setTimeout(settle, ms)
}

/** Mounted once with the app */
export function installCalm() {
  if (installed) return
  installed = true
  window.addEventListener("click", () => hold(AFTER_TAP), { capture: true, passive: true })
  window.addEventListener("scroll", () => hold(AFTER_SCROLL), { capture: true, passive: true })
  window.addEventListener("popstate", () => hold(AFTER_TAP))
}

/** While a sheet is open. Returns what ends it. */
export function holdStill() {
  sheets++
  mark(true)
  return () => {
    sheets--
    hold(400) // it still has to slide away
  }
}
