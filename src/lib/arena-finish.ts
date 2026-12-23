/** Set for the one page load that follows finishing the Arena: the result celebrates then, and never again. */
export const ARENA_DONE = "trackr_arena_done"

export function markArenaDone() {
  document.cookie = `${ARENA_DONE}=1; Max-Age=120; Path=/; SameSite=Lax`
}

/** True once, right after finishing */
export function takeArenaDone() {
  if (!document.cookie.includes(`${ARENA_DONE}=1`)) return false
  document.cookie = `${ARENA_DONE}=; Max-Age=0; Path=/; SameSite=Lax`
  return true
}
