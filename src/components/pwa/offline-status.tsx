'use client'

/**
 * Offline mode, like X:
 *  - a small "You're offline" pill while there is no connection
 *  - saved feeds, profiles and pictures stay readable (client cache + service worker)
 *  - actions that need the server (post, like, reply, follow, send...) are stopped with a short note
 *    instead of failing halfway
 *  - when the connection comes back the feed and page data refresh by themselves
 */

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { CloudOff, Wifi } from "lucide-react"

// Buttons whose label says they change something on the server
const SERVER_ACTION =
  /\b(post|reply|replies|comment|like|unlike|repost|quote|follow|unfollow|send|save|bookmark|delete|remove|submit|apply|update|upload|enter the arena|start|vote|share to feed|block|report|mark all|edit)\b/i

export function OfflineStatus() {
  const router = useRouter()
  const [online, setOnline] = useState(true)
  const [backOnline, setBackOnline] = useState(false)
  const [note, setNote] = useState(false)
  const noteTimer = useRef(0)

  useEffect(() => {
    const root = document.documentElement
    const apply = (isOnline: boolean) => {
      setOnline(isOnline)
      root.classList.toggle("is-offline", !isOnline)
    }
    apply(navigator.onLine)

    let backTimer = 0
    const goOffline = () => { apply(false); setBackOnline(false) }
    const goOnline = () => {
      apply(true)
      setBackOnline(true)
      clearTimeout(backTimer)
      backTimer = window.setTimeout(() => setBackOnline(false), 2200)
      // Sync: fresh feed and fresh server data for the page on screen
      window.dispatchEvent(new CustomEvent("trackr:feed-refresh", { detail: { done: () => {}, quiet: true } }))
      // A saved copy of the page can be from an older version of Trackr: that is looked at first (app-shell-effects.tsx)
      if (root.dataset.saved !== undefined) window.dispatchEvent(new Event("trackr:freshen"))
      else router.refresh()
    }
    window.addEventListener("offline", goOffline)
    window.addEventListener("online", goOnline)

    // Stop server actions while offline (capture phase, before the button's own handler)
    const block = (e: Event) => {
      if (navigator.onLine) return
      const el = (e.target as HTMLElement | null)?.closest?.("button, [role=button], input[type=submit]") as HTMLElement | null
      if (!el || el.closest("[data-offline-ok]")) return
      const label = `${el.getAttribute("aria-label") || ""} ${el.getAttribute("title") || ""} ${el.textContent || ""}`.trim()
      if (!SERVER_ACTION.test(label)) return
      e.preventDefault()
      e.stopPropagation()
      setNote(true)
      clearTimeout(noteTimer.current)
      noteTimer.current = window.setTimeout(() => setNote(false), 2400)
    }
    document.addEventListener("click", block, true)
    document.addEventListener("submit", block, true)

    return () => {
      clearTimeout(backTimer)
      window.removeEventListener("offline", goOffline)
      window.removeEventListener("online", goOnline)
      document.removeEventListener("click", block, true)
      document.removeEventListener("submit", block, true)
    }
  }, [router])

  const show = !online || backOnline
  return (
    <div
      role="status"
      aria-live="polite"
      aria-hidden={!show}
      className={`pointer-events-none fixed left-1/2 z-[95] -translate-x-1/2 transition-all duration-300 ease-out top-[calc(env(safe-area-inset-top)+10px)] md:top-auto md:bottom-6 ${
        show ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-3 md:translate-y-3"
      }`}
    >
      <div
        className={`flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[13px] font-semibold shadow-[0_6px_24px_rgba(0,0,0,0.18)] ring-1 ${
          online
            ? "bg-emerald-600 text-white ring-emerald-500/40"
            : "bg-[#0f1419] text-white ring-white/10 dark:bg-[#e7e9ea] dark:text-[#0f1419] dark:ring-black/10"
        }`}
      >
        {online ? <Wifi className="h-3.5 w-3.5" aria-hidden="true" /> : <CloudOff className="h-3.5 w-3.5" aria-hidden="true" />}
        <span>{online ? "Back online" : note ? "Needs internet. You're offline" : "You're offline"}</span>
      </div>
    </div>
  )
}
