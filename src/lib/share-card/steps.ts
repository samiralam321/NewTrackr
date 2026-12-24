/** Lets the screen react between two pieces of work, so nothing freezes while the card is made */
export const breathe = () => {
  const s = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler
  return s?.yield ? s.yield() : new Promise<void>(go => setTimeout(go))
}

/** Waits for a moment in which the phone has nothing better to do */
export const idle = () => new Promise<void>(go => {
  if ("requestIdleCallback" in window) requestIdleCallback(() => go(), { timeout: 1200 })
  else setTimeout(go, 60)
})
