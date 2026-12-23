// Trackr PWA Service Worker
// Version: 2.6.0 - Zero-Blink Hero & Cache-First Static Engine
const CACHE_NAME = 'trackr-v3.0'
// Pages and images the user has seen, kept so the app still opens offline. Not wiped on update.
const PAGES_CACHE = 'trackr-pages'
const IMG_CACHE = 'trackr-img'
const KEEP = [CACHE_NAME, PAGES_CACHE, IMG_CACHE]
const OFFLINE_URL = '/offline'

// Precache essential offline fallback and critical hero assets
const PRECACHE_ASSETS = [
  OFFLINE_URL,
  '/hero-bg.webp',
  '/logo-160.webp',
  '/icon-192x192.png',
  '/apple-touch-icon.png',
  '/manifest.json'
]

// 1. Install Event: Skip waiting immediately to activate latest build
self.addEventListener('install', (event) => {
  self.skipWaiting()
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(PRECACHE_ASSETS)
    })
  )
})

// 2. Activate Event: Purge all stale caches and claim clients immediately
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (!KEEP.includes(key)) {
            console.log('[SW] Wiping obsolete cache:', key)
            return caches.delete(key)
          }
        })
      )
    }).then(() => {
      return self.clients.claim()
    })
  )
})

// 3. Fetch Event: Network-First strategy to ensure mobile devices always get latest UI
self.addEventListener('fetch', (event) => {
  const request = event.request
  const url = new URL(request.url)

  // RULE 1: Never intercept non-GET requests (mutations, uploads, posts)
  if (request.method !== 'GET') {
    return
  }

  // Profile photos and post images: every upload has its own name and never changes, so the saved copy is enough
  const isUpload = /\.supabase\.(co|in)$/.test(url.hostname) && url.pathname.includes('/storage/')
  const isSmallCopy = url.origin === self.location.origin && url.pathname === '/_next/image'
  if (request.destination === 'image' && (isUpload || isSmallCopy)) {
    event.respondWith(
      caches.open(IMG_CACHE).then((cache) =>
        cache.match(request).then((cached) => {
          if (cached) return cached
          return fetch(request).then((res) => {
            if (res && (res.ok || res.type === 'opaque')) {
              cache.put(request, res.clone())
              trimCache(IMG_CACHE, 300)
            }
            return res
          }).catch(() => Response.error())
        })
      )
    )
    return
  }

  // RULE 1b: Leave other origins to the browser. A worker fetch is bound by
  // the page's connect-src, so proxying external images (organiser logos,
  // avatars) through here makes them fail to load.
  if (url.origin !== self.location.origin) {
    return
  }

  // RULE 2: STRICT BYPASS for API, Auth, and Supabase database requests
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/auth/') ||
    url.hostname.includes('supabase.co') ||
    url.hostname.includes('supabase.in')
  ) {
    return
  }

  // RULE 3: Navigation requests (HTML page visits) -> Network-first with offline fallback
  // Next.js page data for in-app navigation (RSC): network first, last copy when offline
  if (request.headers.get('RSC') === '1' || url.searchParams.has('_rsc')) {
    event.respondWith(
      fetch(request).then((res) => {
        if (res && res.ok) {
          const copy = res.clone()
          caches.open(PAGES_CACHE).then((c) => { c.put(rscKey(url), copy); trimCache(PAGES_CACHE, 120) })
        }
        return res
      }).catch(() => caches.open(PAGES_CACHE).then((c) => c.match(rscKey(url))).then((hit) => hit || Response.error()))
    )
    return
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          // Keep the pages of the app the user has opened, so they still load offline
          if (response && response.ok && !response.redirected && /^\/(dashboard|profile|post|notifications|messages|explore|challenges|leaderboard|saved)/.test(url.pathname)) {
            const copy = response.clone()
            caches.open(PAGES_CACHE).then((c) => { c.put(url.pathname + url.search, copy); trimCache(PAGES_CACHE, 120) })
          }
          return response
        })
        .catch(async () => {
          const pages = await caches.open(PAGES_CACHE)
          const page = (await pages.match(url.pathname + url.search)) || (await pages.match(url.pathname)) ||
            (url.pathname === '/' ? await pages.match('/dashboard') : undefined)
          if (page) return page
          return caches.match(OFFLINE_URL).then((cachedOffline) => {
            if (cachedOffline) return cachedOffline
            return new Response(
              '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline - Trackr</title><style>body{font-family:sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;margin:0;background:#0B0A10;color:#fff;text-align:center;padding:20px}button{background:#7C3AED;color:#fff;border:none;padding:12px 24px;border-radius:12px;font-weight:bold;cursor:pointer;margin-top:16px}</style></head><body><h1>You are offline</h1><p>Please check your internet connection and try again.</p><button onclick="window.location.reload()">Retry</button></body></html>',
              { headers: { 'Content-Type': 'text/html' } }
            )
          })
        })
    )
    return
  }

  // RULE 4: Next.js Static Assets, Hero Media & Fonts -> Cache-First with Background Revalidation
  // Delivers instant (0ms) zero-blink local rendering from CacheStorage on every refresh
  const isStaticAsset =
    url.pathname.startsWith('/_next/static/') ||
    url.pathname === '/hero-bg.webp' ||
    url.pathname.startsWith('/icon-') ||
    url.pathname === '/logo-160.webp' ||
    url.pathname === '/apple-touch-icon.png' ||
    url.pathname === '/favicon.ico' ||
    url.pathname.endsWith('.svg') ||
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.webp') ||
    url.pathname.endsWith('.jpg') ||
    url.pathname.endsWith('.woff2')

  if (isStaticAsset) {
    event.respondWith(
      caches.match(request).then((cachedResponse) => {
        if (cachedResponse) {
          // Built files carry a hash of their content in the name: nothing to refresh
          if (url.pathname.startsWith('/_next/static/')) return cachedResponse
          // Serve instantly from cache without waiting for network
          fetch(request).then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              caches.open(CACHE_NAME).then((cache) => cache.put(request, networkResponse))
            }
          }).catch(() => {})
          return cachedResponse
        }
        return fetch(request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const copy = networkResponse.clone()
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy))
          }
          return networkResponse
        })
      })
    )
    return
  }
})

// 4. Message Event: Instant trigger to force update
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting()
  }
})

// RSC responses differ by the _rsc cache-buster only: key them by page path
function rscKey(url) {
  const u = new URL(url.href)
  u.searchParams.delete('_rsc')
  return u.origin + '/__rsc' + u.pathname + u.search
}

async function trimCache(name, max) {
  try {
    const cache = await caches.open(name)
    const keys = await cache.keys()
    for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i])
  } catch (e) {}
}
