'use client'

/**
 * App-wide behaviour that makes Trackr feel like an installed Android app:
 *  - the phone Back button closes open sheets, menus and dialogs first (lib/overlay-history)
 *  - coming back to the app returns you to where you were: if Android unloaded the tab while you were in
 *    another app, the scroll position of the page is put back once it has loaded again
 */

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { installOverlayHistory } from "@/lib/overlay-history"

const KEY = (path: string) => `trackr_scroll:${path}`

function scrollers() {
  return Array.from(document.querySelectorAll<HTMLElement>("main")).filter(el => el.scrollHeight > el.clientHeight)
}

export function AppShellEffects() {
  const router = useRouter()

  useEffect(() => installOverlayHistory(href => router.push(href)), [router])

  useEffect(() => {
    const path = () => window.location.pathname + window.location.search

    const save = () => {
      try {
        const tops = Array.from(document.querySelectorAll<HTMLElement>("main")).map(el => Math.round(el.scrollTop))
        sessionStorage.setItem(KEY(path()), JSON.stringify({ tops, y: Math.round(window.scrollY) }))
      } catch {}
    }
    const onVisibility = () => { if (document.visibilityState === "hidden") save() }
    document.addEventListener("visibilitychange", onVisibility)
    window.addEventListener("pagehide", save)

    // Restore only when this load replaced a page the user was on (tab discarded by Android, or a reload)
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined
    const wasDiscarded = (document as Document & { wasDiscarded?: boolean }).wasDiscarded
    let timer = 0
    if (wasDiscarded || nav?.type === "reload" || nav?.type === "back_forward") {
      try {
        const raw = sessionStorage.getItem(KEY(path()))
        const saved = raw ? (JSON.parse(raw) as { tops: number[]; y: number }) : null
        if (saved && (saved.tops.some(t => t > 0) || saved.y > 0)) {
          const started = Date.now()
          // The feed loads in after the first paint, so keep trying until it is tall enough (max 5s)
          const attempt = () => {
            const mains = Array.from(document.querySelectorAll<HTMLElement>("main"))
            let done = true
            saved.tops.forEach((top, i) => {
              const el = mains[i]
              if (!el || top <= 0) return
              if (el.scrollHeight - el.clientHeight >= top) el.scrollTop = top
              else done = false
            })
            if (saved.y > 0) window.scrollTo(0, saved.y)
            if (!done && Date.now() - started < 5000) timer = window.setTimeout(attempt, 150)
          }
          attempt()
          // Stop fighting the user if they start scrolling themselves
          const stop = () => { clearTimeout(timer); scrollers().forEach(el => el.removeEventListener("touchstart", stop)) }
          scrollers().forEach(el => el.addEventListener("touchstart", stop, { once: true, passive: true }))
        }
      } catch {}
    }

    return () => {
      clearTimeout(timer)
      document.removeEventListener("visibilitychange", onVisibility)
      window.removeEventListener("pagehide", save)
    }
  }, [])

  return null
}
