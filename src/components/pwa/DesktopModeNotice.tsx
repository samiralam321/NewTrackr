'use client'

import { useState, useSyncExternalStore } from "react"

const DISMISS_KEY = "trackr-desktop-mode-notice"

const noopSubscribe = () => () => {}

function readDetected(): boolean {
  try {
    return document.documentElement.classList.contains("phone-desktop-mode") && !sessionStorage.getItem(DISMISS_KEY)
  } catch {
    return false
  }
}

/**
 * Chrome on Android ignores the page's viewport tag when "Desktop site" is on and lays the
 * page out 980px wide, so a phone gets the desktop layout shrunk down. The page cannot undo
 * that setting, so when it happens we say how to switch it off. The notice is sized in vw so
 * it stays readable inside the zoomed-out page.
 */
export function DesktopModeNotice() {
  const [dismissed, setDismissed] = useState(false)
  // Read once on the client; the server always renders nothing
  const detected = useSyncExternalStore(noopSubscribe, readDetected, () => false)
  const standalone = useSyncExternalStore(noopSubscribe, () => window.matchMedia("(display-mode: standalone)").matches, () => false)
  const show = detected && !dismissed

  if (!show) return null

  const dismiss = () => {
    try { sessionStorage.setItem(DISMISS_KEY, "1") } catch {}
    setDismissed(true)
  }

  return (
    <div
      role="dialog"
      aria-labelledby="desktop-mode-title"
      className="fixed inset-x-0 bottom-0 z-[100] bg-white dark:bg-[#16181c] border-t border-[#eff3f4] dark:border-[#2f3336] shadow-[0_-8px_30px_rgba(0,0,0,0.12)]"
      style={{ padding: "5vw 6vw 6vw", fontSize: "4vw", lineHeight: 1.4 }}
    >
      <p id="desktop-mode-title" style={{ fontSize: "5vw" }} className="font-bold text-[#0f1419] dark:text-[#e7e9ea]">
        You&apos;re seeing the desktop version
      </p>
      <p className="text-[#536471] dark:text-[#71767b]" style={{ marginTop: "2vw" }}>
        Chrome&apos;s <b>Desktop site</b> setting is on for Trackr, so the phone layout can&apos;t load.
        {standalone
          ? <> Open <b>trackr-connect.vercel.app</b> in Chrome, tap <b>⋮</b>, untick <b>Desktop site</b>, then reopen the app.</>
          : <> Tap <b>⋮</b> at the top right and untick <b>Desktop site</b>.</>}
      </p>
      <button
        onClick={dismiss}
        className="w-full rounded-full bg-[#7C3AED] text-white font-semibold cursor-pointer"
        style={{ marginTop: "4vw", height: "11vw", fontSize: "4vw" }}
      >
        Got it
      </button>
    </div>
  )
}
