// Trackr PWA Service Worker
// Version: 3.2
const CACHE_NAME = 'trackr-v3.1'
// The app's own code. Each update brings new files, so the oldest are dropped.
const BUILD_CACHE = 'trackr-build'
// Pages and images the user has seen, kept so the app still opens offline. Not wiped on update.
const PAGES_CACHE = 'trackr-pages'
const IMG_CACHE = 'trackr-img'
const KEEP = [CACHE_NAME, BUILD_CACHE, PAGES_CACHE, IMG_CACHE]
const OFFLINE_URL = '/offline'

// Precache essential offline fallback and critical hero assets
const PRECACHE_ASSETS = [
  OFFLINE_URL,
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
        if (res && res.ok) event.waitUntil(put(rscKey(url), res.clone()))
        return res
      }).catch(async () => (await take(rscKey(url), await account())) || Response.error())
    )
    return
  }

  if (request.mode === 'navigate') {
    event.respondWith(openPage(event, url))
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
          // Pictures: from the saved copy, and looked at again once a day. (It used to be every time they were shown.)
          const saved = Date.parse(cachedResponse.headers.get('date') || '')
          if (Date.now() - saved < 24 * 60 * 60 * 1000) return cachedResponse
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
            const built = url.pathname.startsWith('/_next/static/')
            caches.open(built ? BUILD_CACHE : CACHE_NAME).then((cache) => cache.put(request, copy)).then(() => { if (built) trimSoon() })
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
  // The app goes to the background here: have the page ready for when it is opened again
  if (event.data && event.data.type === 'KEEP') event.waitUntil(keepPage(event.data.path).catch(() => {}))
  // The page on the screen came from the saved copy
  if (event.data && event.data.type === 'FRESHEN') event.waitUntil(freshen(event.data.path).then((news) => { if (news) event.ports[0].postMessage(news) }).catch(() => {}))
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting()
  }
})

// ---- Pages of the app, kept on this phone (src/lib/resume.ts) ----
// Each copy carries the account it was made for and is never shown to anybody else.

const APP_PAGE = /^\/(dashboard|profile|post|notifications|messages|explore|challenges|leaderboard|saved)([/?]|$)/
// The Arena always asks the server: whether today's quiz is still open can't come from a copy
const AT_ONCE = /^\/(?!challenges)/
const DAY = 24 * 60 * 60 * 1000

/** Who is signed in, from the session cookie. null: nobody. undefined: this browser doesn't tell. */
async function account() {
  if (!self.cookieStore) return undefined
  try {
    const parts = (await self.cookieStore.getAll())
      .map((c) => ({ value: c.value, part: /^sb-.+-auth-token(?:\.(\d+))?$/.exec(c.name) }))
      .filter((c) => c.part && c.value)
      .sort((a, b) => (a.part[1] || 0) - (b.part[1] || 0))
    if (!parts.length) return null
    const plain = (s) => atob(s.replace(/-/g, '+').replace(/_/g, '/'))
    let session = decodeURIComponent(parts.map((c) => c.value).join(''))
    if (session.startsWith('base64-')) session = plain(session.slice(7))
    return JSON.parse(plain(/"access_token":"[^".]+\.([^".]+)/.exec(session)[1])).sub || null
  } catch (e) { return undefined }
}

async function put(key, response) {
  const me = await account()
  if (me === null) return
  const headers = new Headers(response.headers)
  headers.delete('content-encoding')
  headers.delete('content-length')
  headers.set('x-trackr-for', me || '')
  headers.set('x-trackr-at', String(Date.now()))
  const body = await response.text()
  await (await caches.open(PAGES_CACHE)).put(key, new Response(body, { headers }))
  trimCache(PAGES_CACHE, 120)
}

async function take(key, me) {
  if (me === null) return undefined
  const hit = await (await caches.open(PAGES_CACHE)).match(key)
  return hit && (hit.headers.get('x-trackr-for') || '') === (me || '') ? hit : undefined
}

const filesOf = (html) => [...new Set(html.match(/\/_next\/static\/[^"'\\\s)<]+/g) || [])]
const versionOf = (html) => (/\\?"b\\?":\\?"([\w-]+)/.exec(html) || [])[1] + filesOf(html).sort().join()

/** Keeps a page together with all its code files, or not at all */
async function store(path, response) {
  const html = await response.clone().text()
  if (!response.ok || response.redirected || !html.includes('data-app-shell')) return null
  const files = await caches.open(BUILD_CACHE)
  const have = new Set((await files.keys()).map((r) => r.url))
  await Promise.all(filesOf(html).filter((f) => !have.has(new URL(f, self.location.origin).href)).map(async (f) => {
    const res = await fetch(f)
    if (!res.ok) throw new Error('gone')
    await files.put(f, res)
  }))
  await put(path, new Response(html.replace('<html', '<html data-saved=""'), { headers: response.headers }))
  return html
}

/** The saved copy, if it is this person's, not too old, and all its code is still here */
async function savedCopy(path, me) {
  const copy = me && (await take(path, me))
  if (!copy || Date.now() - copy.headers.get('x-trackr-at') > DAY) return undefined
  const have = new Set((await (await caches.open(BUILD_CACHE)).keys()).map((r) => r.url))
  const complete = filesOf(await copy.clone().text()).every((f) => have.has(new URL(f, self.location.origin).href))
  return complete ? copy : undefined
}

const ask = (path) => fetch(path, { credentials: 'same-origin', cache: 'no-store' })

async function keepPage(path) {
  const me = await account()
  if (!me || !APP_PAGE.test(path) || !AT_ONCE.test(path)) return
  const old = await savedCopy(path, me)
  if (old && Date.now() - old.headers.get('x-trackr-at') < 10 * 60 * 1000) return
  await store(path, await ask(path))
}

async function freshen(path) {
  const old = await take(path, await account())
  const res = await ask(path)
  if (!res.ok) return null
  const now = await account()
  const landed = new URL(res.url).pathname
  if (now === null || (res.redirected && (landed === '/' || landed.startsWith('/auth')))) return { out: true }
  const before = old ? await old.text() : ''
  const html = await store(path, res)
  return html ? { same: versionOf(before) === versionOf(html) } : null
}

/** A page visit. The app coming back to where it was gets the saved copy at once, everything else asks the server first. */
async function openPage(event, url) {
  const request = event.request
  const here = url.pathname + url.search
  const start = url.pathname === '/' && url.searchParams.get('source') === 'pwa'
  const me = await account()
  // Nobody is signed in on this phone (any more)
  if (me === null) event.waitUntil(caches.delete(PAGES_CACHE))
  if (me) try {
    const cookie = async (name) => ((await self.cookieStore.get(name)) || {}).value
    const last = decodeURIComponent((await cookie('trackr_last')) || '') // gone six hours after the app was left
    const back = start || (here === last && (request.isHistoryNavigation || (await cookie('trackr_resume')) === '1'))
    if (back && APP_PAGE.test(last) && AT_ONCE.test(last) && !last.includes('//')) {
      const copy = await savedCopy(last, me)
      if (copy && !start) return copy
      if (copy) {
        await self.cookieStore.set({ name: 'trackr_resume', value: '1', path: '/', expires: Date.now() + 30000, sameSite: 'lax' })
        return Response.redirect(new URL(last, self.location.origin).href, 302)
      }
    }
  } catch (e) {}

  try {
    const response = await fetch(request)
    // Keep the pages of the app the user has opened, so they still load offline
    if (response && response.ok && !response.redirected && APP_PAGE.test(url.pathname)) event.waitUntil(store(here, response.clone()).catch(() => {}))
    return response
  } catch (e) {
    const page = (await take(here, me)) || (await take(url.pathname, me))
    if (page) return page
    if (url.pathname === '/' && (await take('/dashboard', me))) return Response.redirect('/dashboard', 302)
    return (await caches.match(OFFLINE_URL)) || new Response(
      '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline - Trackr</title><style>body{font-family:sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;margin:0;background:#0B0A10;color:#fff;text-align:center;padding:20px}button{background:#7C3AED;color:#fff;border:none;padding:12px 24px;border-radius:12px;font-weight:bold;cursor:pointer;margin-top:16px}</style></head><body><h1>You are offline</h1><p>Please check your internet connection and try again.</p><button onclick="window.location.reload()">Retry</button></body></html>',
      { headers: { 'Content-Type': 'text/html' } }
    )
  }
}

// RSC responses differ by the _rsc cache-buster only: key them by page path
function rscKey(url) {
  const u = new URL(url.href)
  u.searchParams.delete('_rsc')
  return u.origin + '/__rsc' + u.pathname + u.search
}

let trimming
function trimSoon() {
  clearTimeout(trimming)
  trimming = setTimeout(() => trimCache(BUILD_CACHE, 300), 4000)
}

async function trimCache(name, max) {
  try {
    const cache = await caches.open(name)
    const keys = await cache.keys()
    for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i])
  } catch (e) {}
}

// 5. Phone notifications (src/lib/push). The words come ready from the server.
self.addEventListener('push', (event) => {
  let note = {}
  try { note = event.data.json() } catch (e) {}
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    // Trackr is on the screen: it shows new things by itself. Apple takes the permission away from apps that stay silent.
    const apple = /iPhone|iPad|iPod/.test(self.navigator.userAgent) || (/Safari/.test(self.navigator.userAgent) && !/Chrom/.test(self.navigator.userAgent))
    if (!apple && windows.some((w) => w.visibilityState === 'visible' && w.focused)) return
    await self.registration.showNotification(note.title || 'Trackr', {
      body: note.body || '',
      icon: note.icon || '/icon-192x192.png',
      badge: '/icon-badge.png',
      tag: note.tag || 'trackr',
      renotify: true,
      data: { url: note.url || '/notifications' },
    })
  })())
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL((event.notification.data && event.notification.data.url) || '/notifications', self.location.origin)
  if (url.origin !== self.location.origin) return
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window' })
    const open = windows.find((w) => w.focused) || windows[0]
    if (!open) return self.clients.openWindow(url.href)
    // Trackr is open already: it goes there without loading again (components/pwa/open-from-notification.tsx)
    const taken = new Promise((done) => {
      const line = new MessageChannel()
      line.port1.onmessage = () => done(true)
      open.postMessage({ type: 'OPEN', url: url.pathname + url.search }, [line.port2])
      setTimeout(() => done(false), 1200)
    })
    await open.focus().catch(() => {})
    if (!(await taken)) await open.navigate(url.href).catch(() => self.clients.openWindow(url.href))
  })())
})

// The browser gave this phone a new address
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil((async () => {
    const old = event.oldSubscription
    const sub = event.newSubscription || (old && await self.registration.pushManager.subscribe(old.options))
    if (!sub) return
    const { endpoint, keys } = sub.toJSON()
    await fetch('/api/push/device', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint, keys }) })
  })().catch(() => {}))
})
