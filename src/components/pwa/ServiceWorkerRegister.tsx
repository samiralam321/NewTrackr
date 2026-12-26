'use client'

import { useEffect, useRef, useState } from 'react'
import { RefreshCw, X } from 'lucide-react'
import { openPage } from '@/lib/overlay-history'

type LaunchQueue = { setConsumer: (run: (launch: { targetURL?: string }) => void) => void }
/** The app's own start addresses, now and in earlier versions */
const STARTS = ['/', '/?source=pwa', '/dashboard']
const PAGES = /^\/(dashboard|profile|post|notifications|messages|explore|challenges|leaderboard|saved|moderation)(\/|$)/

const APP_BUILD_ID = 'trackr_v2.5_zero_blink_hero'

export function ServiceWorkerRegister() {
  const [updateAvailable, setUpdateAvailable] = useState(false)
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null)

  // The app was opened again while it is running: the icon only brings it to the front, a link opens inside it
  useEffect(() => {
    const queue = (window as Window & { launchQueue?: LaunchQueue }).launchQueue
    const began = performance.now()
    queue?.setConsumer(({ targetURL }) => {
      if (!targetURL) return
      // The link this window was opened with, and the server has sent it on to the sign-in page
      if (performance.now() - began < 1000 && !document.querySelector('[data-app-shell]')) return
      const { origin, pathname, search, hash } = new URL(targetURL)
      if (origin !== window.location.origin || STARTS.includes(pathname + search) || pathname + search === window.location.pathname + window.location.search) return
      if (PAGES.test(pathname)) openPage(pathname + search + hash)
      else window.location.assign(targetURL)
    })
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return
    }

    // In development the worker would cache un-hashed dev chunks and serve the
    // offline page whenever the dev server restarts. Remove any leftover worker.
    if (process.env.NODE_ENV !== 'production') {
      navigator.serviceWorker.getRegistrations()
        .then((regs) => regs.forEach((r) => r.unregister()))
        .catch(() => {})
      if ('caches' in window) {
        caches.keys().then((keys) => keys.filter((k) => k.startsWith('trackr-')).forEach((k) => caches.delete(k))).catch(() => {})
      }
      return
    }

    // 1. Invalidate legacy CacheStorage on mobile devices if old build is detected
    try {
      const storedBuild = localStorage.getItem('trackr_last_build_id')
      if (storedBuild !== APP_BUILD_ID) {
        localStorage.setItem('trackr_last_build_id', APP_BUILD_ID)
        if ('caches' in window) {
          caches.keys().then((keys) => {
            keys.forEach((k) => {
              if (k !== 'trackr-v2.5') {
                caches.delete(k)
              }
            })
          })
        }
      }
    } catch (e) {
      // Ignore storage errors in restricted webviews
    }

    // 2. Auto-reload when new service worker takes control
    // Only reload when an *existing* worker is replaced. On a first visit the new
    // worker calls clients.claim(), which also fires controllerchange; reloading
    // then would flash the page for every new visitor.
    // Never reload by itself: that threw people back to the top every time they returned to the app after a
    // deploy. The new version is used on the next fresh open, or right away if they tap Update on the banner.
    const onControllerChange = () => {}
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange)

    const registerSW = async () => {
      try {
        const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' })
        registrationRef.current = reg

        // Force an immediate check for a new service worker from the server
        reg.update().catch(() => {})

        // Listen for new service worker installation
        reg.addEventListener('updatefound', () => {
          const installingWorker = reg.installing
          if (installingWorker) {
            installingWorker.addEventListener('statechange', () => {
              if (installingWorker.state === 'installed') {
                if (navigator.serviceWorker.controller) {
                  // Prompt user or automatically activate
                  setUpdateAvailable(true)
                  // Tell new worker to skip waiting and activate
                  installingWorker.postMessage({ type: 'SKIP_WAITING' })
                }
              }
            })
          }
        })
      } catch (err) {
        console.debug('PWA Service Worker registration skipped:', err)
      }
    }

    registerSW()

    // 3. Re-check for updates whenever user switches back into the app on Android
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && registrationRef.current) {
        registrationRef.current.update().catch(() => {})
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [])

  const handleUpdate = () => {
    const reg = registrationRef.current
    if (reg && reg.waiting) {
      reg.waiting.postMessage({ type: 'SKIP_WAITING' })
    }
    window.location.reload()
  }

  if (!updateAvailable) {
    return null
  }

  return (
    <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[100] w-[92%] max-w-sm bg-white dark:bg-[#1A1A24] border border-violet-300 dark:border-violet-700/60 rounded-2xl p-3 shadow-2xl flex items-center justify-between gap-3 animate-in fade-in slide-in-from-top-4 duration-300">
      <div className="flex flex-col min-w-0">
        <span className="text-xs font-bold text-gray-900 dark:text-white truncate">
          New Version Available ✨
        </span>
        <span className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
          Tap to load the latest features.
        </span>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          onClick={handleUpdate}
          className="px-3 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold transition-all active:scale-95 flex items-center gap-1 shadow-sm cursor-pointer"
        >
          <RefreshCw className="w-3 h-3" />
          Update
        </button>
        <button
          onClick={() => setUpdateAvailable(false)}
          className="p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-lg transition-colors cursor-pointer"
          aria-label="Dismiss banner"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  )
}
