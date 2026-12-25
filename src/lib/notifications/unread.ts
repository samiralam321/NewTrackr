'use client'

/**
 * How many notifications are new, for the dot on the bell. One counter for the bottom bar, the desktop menu and the
 * search bar. Opening the Notifications screen counts as reading: everything up to that moment is marked in the
 * database, and this device remembers the moment as well, so the dot stays away even when saving fails (it is sent
 * again later).
 */

import { useCallback, useSyncExternalStore } from "react"
import { createClient } from "@/lib/supabase/client"
import { liveChannel } from "@/lib/live"

const seenKey = (uid: string) => `trackr_notifs_seen_${uid}`
const unsentKey = (uid: string) => `trackr_notifs_unsent_${uid}`
const ASK_AGAIN = 20_000
/** While the live connection works, asking again is only a safety net */
const ASK_AGAIN_LIVE = 2 * 60_000

let owner: string | null = null
let count = 0
let viewing = false
let turn = 0
let load: () => void = () => {}
let stop: (() => void) | null = null
const listeners = new Set<() => void>()

const read = (key: string) => { try { return localStorage.getItem(key) } catch { return null } }
function set(n: number) {
  if (viewing) n = 0
  if (n === count) return
  count = n
  listeners.forEach(l => l())
}

/** Tells the database. A refused request is a failure too, not only a lost connection. */
async function send(uid: string, until: string) {
  try { localStorage.setItem(unsentKey(uid), until) } catch {}
  let saved = false
  try {
    const res = await fetch("/api/notifications/read", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ until }),
    })
    saved = res.ok
  } catch {}
  if (!saved) {
    const { error } = await createClient()
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", uid)
      .eq("is_read", false)
      .lte("created_at", until)
    saved = !error
  }
  // Something newer may have been read meanwhile
  if (saved && read(unsentKey(uid)) === until) { try { localStorage.removeItem(unsentKey(uid)) } catch {} }
}

/** The list was shown: everything up to `until` (the server's clock) has been seen. */
export function notificationsSeen(uid: string, until: string) {
  const before = read(seenKey(uid))
  const later = !before || Date.parse(until) >= Date.parse(before)
  if (later) { try { localStorage.setItem(seenKey(uid), until) } catch {} }
  turn++ // an answer that is still on its way is out of date
  set(0)
  void send(uid, until)
}

/** The Notifications screen is open: what arrives now is seen as it arrives. */
export function viewingNotifications(open: boolean) {
  viewing = open
  if (open) set(0)
  else load()
}

function start(uid: string) {
  owner = uid
  const supabase = createClient()
  let gone = false
  let askedAt = 0
  let soon: ReturnType<typeof setTimeout> | undefined

  load = async () => {
    if (gone || viewing || document.visibilityState !== "visible" || !navigator.onLine) return
    const mine = ++turn
    askedAt = Date.now()
    const seen = read(seenKey(uid))
    // The same rule as the list: your own actions are not shown there, so they must not light the dot
    let query = supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", uid)
      .eq("is_read", false)
      .neq("actor_id", uid)
    if (seen) query = query.gt("created_at", seen)
    const { count: n, error } = await query
    if (!gone && mine === turn && !error) set(n ?? 0)
  }
  const loadSoon = () => { clearTimeout(soon); soon = setTimeout(load, 250) }
  // It reports twice, when it is open and when the database is listening: one question for both
  const nowLive = () => { clearTimeout(soon); soon = setTimeout(load, 1200) }
  const resend = () => {
    const until = read(unsentKey(uid))
    if (until && navigator.onLine) void send(uid, until)
  }

  load()
  resend()
  const mine = { schema: "public", table: "notifications", filter: `user_id=eq.${uid}` }
  const channel = liveChannel(`unread-notifications:${uid}`, c => c
    .on("postgres_changes", { event: "INSERT", ...mine }, loadSoon)
    .on("postgres_changes", { event: "UPDATE", ...mine }, loadSoon), // read on another device
    on => { if (on) nowLive() })
  const online = () => { resend(); loadSoon() }
  const every = setInterval(() => { if (!channel.on() || Date.now() - askedAt >= ASK_AGAIN_LIVE) load() }, ASK_AGAIN)
  document.addEventListener("visibilitychange", load)
  window.addEventListener("online", online)

  stop = () => {
    gone = true
    clearTimeout(soon)
    clearInterval(every)
    document.removeEventListener("visibilitychange", load)
    window.removeEventListener("online", online)
    channel.stop()
    count = 0
    owner = null
    stop = null
  }
}

export function useUnreadNotifications(uid?: string | null) {
  const subscribe = useCallback((l: () => void) => {
    listeners.add(l)
    if (uid && uid !== owner) { stop?.(); start(uid) }
    return () => {
      listeners.delete(l)
      if (!listeners.size) stop?.()
    }
  }, [uid])
  return useSyncExternalStore(subscribe, () => count, () => 0)
}
