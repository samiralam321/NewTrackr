'use client'

/**
 * App-wide behaviour that makes Trackr feel like an installed Android app:
 *  - the phone Back button closes open sheets, menus and dialogs first (lib/overlay-history)
 *  - coming back to the app returns you to where you were: if Android unloaded the tab while you were in
 *    another app, the scroll position of the page is put back once it has loaded again
 */

import { visibleMains } from "@/lib/utils/scroll"
import { originalImage } from "@/lib/small-image"
import { useEffect } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { installOverlayHistory } from "@/lib/overlay-history"
import { keepSignedIn } from "@/lib/live"
import { readyTopLogos } from "@/lib/opportunities/logos"

const KEY = (path: string) => `trackr_scroll:${path}`

function scrollers() {
  return visibleMains().filter(el => el.scrollHeight > el.clientHeight)
}

// Where the app was, so a cold start after Android closed it opens the same screen (read by the proxy)
const LAST_COOKIE = "trackr_last"
const LAST_MAX_AGE = 60 * 60 * 6 // 6 hours: after that the app opens on Home again

function rememberPath(path: string) {
  try {
    if (!path.startsWith("/") || path.startsWith("/auth")) return
    document.cookie = `${LAST_COOKIE}=${encodeURIComponent(path)}; Max-Age=${LAST_MAX_AGE}; Path=/; SameSite=Lax`
  } catch {}
}

/** A small copy of a photo that can't be loaded is replaced by the photo itself */
function useImageFallback() {
  useEffect(() => {
    const swap = (img: HTMLImageElement) => {
      const original = originalImage(img.getAttribute("src") || "")
      if (original) img.src = original
      return !!original
    }
    // Before the picture's own error handler, which would call the photo broken
    const onError = (e: Event) => { if (e.target instanceof HTMLImageElement && swap(e.target)) e.stopPropagation() }
    document.addEventListener("error", onError, true)
    // Pictures in the page from the server may have failed before this ran
    document.querySelectorAll<HTMLImageElement>('img[src^="/_next/image"]').forEach(img => { if (img.complete && !img.naturalWidth) swap(img) })
    return () => document.removeEventListener("error", onError, true)
  }, [])
}

export function AppShellEffects() {
  useImageFallback()
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  useEffect(() => {
    const qs = searchParams.toString()
    rememberPath(pathname + (qs ? `?${qs}` : ""))
  }, [pathname, searchParams])

  useEffect(() => keepSignedIn(), [])

  // Once the page you opened is there
  useEffect(() => { const t = setTimeout(readyTopLogos, 1200); return () => clearTimeout(t) }, [])

  useEffect(() => installOverlayHistory((href, replace) => (replace ? router.replace(href) : router.push(href))), [router])

  useEffect(() => {
    const path = () => window.location.pathname + window.location.search

    const save = () => {
      try {
        const tops = visibleMains().map(el => Math.round(el.scrollTop))
        const value = JSON.stringify({ tops, y: Math.round(window.scrollY) })
        sessionStorage.setItem(KEY(path()), value)
        // Survives Android closing the app completely (sessionStorage does not)
        localStorage.setItem(KEY(path()), value)
        rememberPath(path())
      } catch {}
    }
    const onVisibility = () => { if (document.visibilityState === "hidden") save() }
    document.addEventListener("visibilitychange", onVisibility)
    window.addEventListener("pagehide", save)

    // Restore only when this load replaced a page the user was on (tab discarded by Android, or a reload)
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined
    const wasDiscarded = (document as Document & { wasDiscarded?: boolean }).wasDiscarded
    let timer = 0
    // Set by the proxy when a cold start was sent back to the screen the user left
    const resumed = document.cookie.includes("trackr_resume=1")
    if (resumed) document.cookie = "trackr_resume=; Max-Age=0; Path=/"
    if (resumed || wasDiscarded || nav?.type === "reload" || nav?.type === "back_forward") {
      try {
        const raw = sessionStorage.getItem(KEY(path())) || localStorage.getItem(KEY(path()))
        const saved = raw ? (JSON.parse(raw) as { tops: number[]; y: number }) : null
        if (saved && (saved.tops.some(t => t > 0) || saved.y > 0)) {
          const started = Date.now()
          // The feed loads in after the first paint, so keep trying until it is tall enough (max 5s)
          const attempt = () => {
            const mains = visibleMains()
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
