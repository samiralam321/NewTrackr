/** What this phone keeps about the person who is signed in, and taking it away */

import { PERSONAL } from "@/lib/resume-script"

type Out = Window & { __trackrOut?: boolean }

/** Takes everything personal off this phone (someone signs out, or another account signs in) */
export function forgetPerson() {
  try {
    sessionStorage.clear()
    const mine = new RegExp(PERSONAL)
    Object.keys(localStorage).filter(k => mine.test(k)).forEach(k => localStorage.removeItem(k))
    document.cookie = "trackr_last=; Max-Age=0; Path=/"
    if ("caches" in window) caches.delete("trackr-pages").catch(() => {})
  } catch {}
}

/** From now on nothing is written down any more: leaving the page would put back what was just cleared */
export const stopRemembering = () => { (window as Out).__trackrOut = true }
export const signedOut = () => typeof window !== "undefined" && !!(window as Out).__trackrOut
