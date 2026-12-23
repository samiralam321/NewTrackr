/**
 * Runs `start` while the app is on screen and stops it again once it has been in the background for a minute. A
 * phone in a pocket or a forgotten tab then costs nobody anything: every live update is sent to each open app.
 */
const LEAVE_AFTER = 60_000

export function whileActive(start: () => () => void) {
  let stop: (() => void) | null = null
  let leaving: ReturnType<typeof setTimeout> | undefined
  const check = () => {
    clearTimeout(leaving)
    if (document.visibilityState === "visible") stop ??= start()
    else if (stop) leaving = setTimeout(() => { stop?.(); stop = null }, LEAVE_AFTER)
  }
  check()
  document.addEventListener("visibilitychange", check)
  return () => {
    clearTimeout(leaving)
    document.removeEventListener("visibilitychange", check)
    stop?.()
    stop = null
  }
}
