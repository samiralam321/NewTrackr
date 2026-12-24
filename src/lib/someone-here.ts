/**
 * Whether somebody is using this screen, or it was only left open. Numbers that are read again now and then don't have
 * to be read for an empty chair: a computer with Trackr open all night asked the database thousands of times.
 */
let last = Date.now()
let listening = false

export function someoneHere(within = 2 * 60_000) {
  if (!listening && typeof window !== "undefined") {
    listening = true
    const seen = () => { last = Date.now() }
    for (const e of ["pointerdown", "pointermove", "wheel", "touchmove", "keydown", "focus"]) window.addEventListener(e, seen, { passive: true, capture: true })
    document.addEventListener("visibilitychange", seen)
  }
  return Date.now() - last < within
}
