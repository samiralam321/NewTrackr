/**
 * High-performance, user-isolated client-side memory cache with Stale-While-Revalidate (SWR) support.
 * Zero external dependencies.
 */

interface CacheRecord<T> {
  data: T
  timestamp: number
  userId?: string | null
  /** Loaded from localStorage on this page load: not visible to render-time reads until first used in an effect */
  restored?: boolean
}

const memoryStore = new Map<string, CacheRecord<any>>()
const inFlightPromises = new Map<string, Promise<any>>()

/*
 * Persistence: the cache is also kept in localStorage, so after Android closes the app, on a cold start
 * or with no internet, feeds, profiles and notifications appear at once from the last copy and refresh
 * in the background. Entries keep their original timestamp, so they are still seen as stale and refetched.
 */
const STORE_KEY = 'trackr_cache_v1'
const MAX_ENTRY_CHARS = 350_000
const MAX_TOTAL_CHARS = 2_500_000
let persistTimer: ReturnType<typeof setTimeout> | null = null

function hydrate() {
  if (typeof window === 'undefined') return
  try {
    const raw = localStorage.getItem(STORE_KEY)
    if (!raw) return
    const entries = JSON.parse(raw) as [string, CacheRecord<any>][]
    for (const [k, v] of entries) if (!memoryStore.has(k)) memoryStore.set(k, { ...v, restored: true })
  } catch {
    try { localStorage.removeItem(STORE_KEY) } catch {}
  }
}

function persistNow() {
  persistTimer = null
  if (typeof window === 'undefined') return
  try {
    // Newest first, within the size budget
    const sorted = [...memoryStore.entries()].sort((a, b) => b[1].timestamp - a[1].timestamp)
    const keep: [string, CacheRecord<any>][] = []
    let total = 0
    for (const entry of sorted) {
      const size = JSON.stringify(entry[1].data ?? null).length
      if (size > MAX_ENTRY_CHARS || total + size > MAX_TOTAL_CHARS) continue
      total += size
      keep.push([entry[0], { data: entry[1].data, timestamp: entry[1].timestamp, userId: entry[1].userId }])
    }
    localStorage.setItem(STORE_KEY, JSON.stringify(keep))
  } catch {
    // Storage full or blocked: the in-memory cache still works
  }
}

function schedulePersist() {
  if (typeof window === 'undefined' || persistTimer) return
  persistTimer = setTimeout(persistNow, 800)
}

if (typeof window !== 'undefined') {
  hydrate()
  // Write right away when the app goes to the background, Android may close it after that
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') persistNow() })
  window.addEventListener('pagehide', persistNow)
}

/**
 * Retrieves cached data with stale status check.
 * Strictly verifies userId matching to prevent data leakage between different accounts.
 */
export function getCacheEntry<T>(
  key: string,
  maxAgeMs: number = 60_000,
  currentUserId?: string | null,
  /**
   * Pass false when reading during render (a useState initialiser): the server has no saved copy, so using
   * it there would not match the server HTML. Effects read it with the default and show it right after.
   */
  allowRestored = true
): { data: T; isStale: boolean } | null {
  const record = memoryStore.get(key)
  if (!record) return null
  if (record.restored) {
    if (!allowRestored) return null
    record.restored = false
  }

  // Ensure cache isolation by user ID when a userId is expected
  if (record.userId !== undefined && currentUserId !== undefined && record.userId !== currentUserId) {
    return null
  }

  const age = Date.now() - record.timestamp
  const isStale = age > maxAgeMs

  return {
    data: record.data as T,
    isStale
  }
}

/**
 * Stores data in the client-side memory cache.
 */
export function setCacheEntry<T>(
  key: string,
  data: T,
  currentUserId?: string | null
): void {
  memoryStore.set(key, {
    data,
    timestamp: Date.now(),
    userId: currentUserId ?? null
  })

  // Prevent memory leaks by capping store size
  if (memoryStore.size > 300) {
    const oldest = memoryStore.keys().next().value
    if (oldest) memoryStore.delete(oldest)
  }
  schedulePersist()
}

/**
 * Mutates a specific cache entry (e.g. For optimistic updates)
 */
export function mutateCacheEntry<T>(key: string, mutator: (current: T) => T): void {
  const existing = memoryStore.get(key)
  if (!existing) return
  memoryStore.set(key, {
    ...existing,
    data: mutator(existing.data)
  })
  schedulePersist()
}

/**
 * Mutates all cached feeds (for instance when a like, bookmark or repost is toggled)
 */
export function mutateAllFeedCaches(mutator: (posts: any[]) => any[]): void {
  for (const [key, record] of memoryStore.entries()) {
    if (key.startsWith('feed_') && Array.isArray(record.data)) {
      memoryStore.set(key, {
        ...record,
        data: mutator(record.data)
      })
    }
  }
  schedulePersist()
}

/** Keeps the saved copy (so it still shows at once) but marks it old, so it is loaded again when next used. */
export function expireCache(prefix: string): void {
  for (const [key, record] of memoryStore.entries()) {
    if (key.startsWith(prefix)) memoryStore.set(key, { ...record, timestamp: 0 })
  }
}

/**
 * Request deduplicator: ensures concurrent identical network requests
 * reuse the single in-flight Promise instead of dispatching duplicate calls.
 */
export async function dedupeFetch<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
  const existing = inFlightPromises.get(key)
  if (existing) {
    return existing as Promise<T>
  }

  const promise = fetcher().finally(() => {
    inFlightPromises.delete(key)
  })

  inFlightPromises.set(key, promise)
  return promise
}

/**
 * Invalidate matching keys by prefix.
 */
export function invalidateCache(prefix: string): void {
  for (const key of memoryStore.keys()) {
    if (key.startsWith(prefix)) {
      memoryStore.delete(key)
    }
  }
  schedulePersist()
}

/**
 * Completely clears all client-side cached data on user logout or session switch.
 */
export function clearTrackrClientCaches(): void {
  memoryStore.clear()
  inFlightPromises.clear()
  if (typeof window !== 'undefined') {
    try {
      sessionStorage.clear()
      localStorage.removeItem(STORE_KEY)
      localStorage.removeItem('trackr_last_path')
      document.cookie = 'trackr_last=; Max-Age=0; Path=/'
      if ('caches' in window) caches.delete('trackr-pages').catch(() => {})
      const keysToRemove: string[] = []
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i)
        // Chats, drafts and account details must not stay behind on a shared phone or computer
        if (k && /^user_notifications_cache|^profile_meta_|^trackr[_:-](chat_cache|chat_people|chat_keys|chat_pin|recent_convos|latest_msgs|notifications|current_user|last_user|read_timestamps|opp_bookmarks|user_reposts|.*draft)/.test(k)) {
          keysToRemove.push(k)
        }
      }
      keysToRemove.forEach(k => localStorage.removeItem(k))
    } catch {}
  }
}
