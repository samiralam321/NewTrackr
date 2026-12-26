'use client'

/**
 * App-wide behaviour that makes Trackr feel like an installed Android app:
 *  - the phone Back button closes open sheets, menus and dialogs first (lib/overlay-history)
 *  - coming back to the app returns you to where you were, also when Android closed it meanwhile (lib/resume.ts)
 */

import { originalImage } from "@/lib/small-image"
import { useEffect, useRef } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { installOverlayHistory } from "@/lib/overlay-history"
import { installCalm } from "@/lib/calm"
import { wantTab } from "@/lib/nav/tabs"
import { useViewer } from "@/components/layout/viewer-context"
import { clearTrackrClientCaches } from "@/lib/cache/client-cache"
import { signedOut } from "@/lib/person"
import { cameBack, comeBack, isInstalled, rememberPlace, reopen, spotOnScreen } from "@/lib/resume"
import { keepSignedIn } from "@/lib/live"
import { readyTopLogos } from "@/lib/opportunities/logos"

const KEY = (path: string) => `trackr_scroll:${path}`

// Where the app was, so a cold start after Android closed it opens the same screen (read by the proxy)
const LAST_COOKIE = "trackr_last"
const LAST_MAX_AGE = 60 * 60 * 6 // 6 hours: after that the app opens on Home again

function rememberPath(path: string) {
  try {
    if (signedOut() || !path.startsWith("/") || path.startsWith("/auth")) return
    document.cookie = `${LAST_COOKIE}=${encodeURIComponent(path)}; Max-Age=${LAST_MAX_AGE}; Path=/; SameSite=Lax`
  } catch {}
}

/** Pages whose content the server puts in: a saved copy of them is brought up to date quietly */
const FROM_SERVER = /^\/(profile|post|leaderboard|explore)(\/|$)/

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
  useEffect(installCalm, [])

  // Once the page you opened is there
  useEffect(() => { const t = setTimeout(readyTopLogos, 1200); return () => clearTimeout(t) }, [])

  useEffect(() => installOverlayHistory((href, replace) => (replace ? router.replace(href) : router.push(href))), [router])

  const uid = useViewer()?.id
  const person = useRef(uid)
  useEffect(() => { person.current = uid }, [uid])

  useEffect(() => {
    const path = () => window.location.pathname + window.location.search

    const save = () => {
      if (signedOut()) return
      try {
        rememberPath(path())
        sessionStorage.setItem(KEY(path()), JSON.stringify(spotOnScreen()))
      } catch {}
      rememberPlace(person.current)
    }
    const onVisibility = () => {
      if (document.visibilityState !== "hidden") return
      save()
      // The page itself, so that it opens without waiting for the server (public/sw.js)
      if (person.current && !signedOut() && isInstalled() && navigator.onLine) navigator.serviceWorker?.controller?.postMessage({ type: "KEEP", path: path() })
    }
    document.addEventListener("visibilitychange", onVisibility)
    window.addEventListener("pagehide", save)

    let stop = () => {}
    const back = cameBack()
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined
    if (back) {
      stop = comeBack(back.spot, back)
      // After the screens that open on top have started to listen
      if (back.comments || back.compose || back.thread) setTimeout(() => reopen(back), 0)
    } else if (nav?.type === "reload" || nav?.type === "back_forward") {
      // A browser tab that was loaded again
      try {
        const spot = JSON.parse(sessionStorage.getItem(KEY(path())) || "null")
        if (spot && (spot.id || spot.top > 0)) stop = comeBack(spot, null)
      } catch {}
    }

    return () => {
      stop()
      document.removeEventListener("visibilitychange", onVisibility)
      window.removeEventListener("pagehide", save)
    }
  }, [])

  // Home was put behind the page that was brought back (lib/resume-script.ts)
  useEffect(() => {
    const w = window as Window & { __trackrHome?: () => void }
    w.__trackrHome = () => { wantTab("/dashboard"); router.replace("/dashboard") }
    return () => { delete w.__trackrHome }
  }, [router])

  // The page came from the saved copy: have the service worker fetch it again, quietly
  useEffect(() => {
    if (document.documentElement.dataset.saved === undefined) return
    const freshen = () => {
      const worker = navigator.serviceWorker?.controller
      if (!worker || !navigator.onLine) return
      const path = window.location.pathname
      const line = new MessageChannel()
      line.port1.onmessage = ({ data }: MessageEvent<{ out?: boolean; same?: boolean }>) => {
        if (data.out) { // the account's session has ended
          clearTrackrClientCaches()
          window.location.replace("/")
        } else if (data.same) {
          delete document.documentElement.dataset.saved
          if (window.location.pathname === path && FROM_SERVER.test(path)) router.refresh()
        }
        // Another version of Trackr: refreshing would load the whole app again. It comes with the next page or start.
      }
      worker.postMessage({ type: "FRESHEN", path: path + window.location.search }, [line.port2])
    }
    const t = setTimeout(freshen, 1500)
    window.addEventListener("trackr:freshen", freshen)
    return () => { clearTimeout(t); window.removeEventListener("trackr:freshen", freshen) }
  }, [router])

  return null
}
