'use client'

/**
 * How many messages are waiting for you, for the dot on the Messages icon. One counter shared by the bottom bar and
 * the desktop menu. A new message shows up at once through the live connection; asking again now and then (and when
 * the app comes back to the front) covers a phone that lost its connection for a while.
 */

import { useCallback, useSyncExternalStore } from "react"
import { createClient } from "@/lib/supabase/client"
import { liveChannel } from "@/lib/live"
import { blockedUsers, onHiddenUsers } from "@/lib/post-actions"

const READ_AT = "trackr_read_timestamps"
const CHANGED = "trackr:messages-read"
const LOOK = 5_000
/** Without it. The connection fails when many people are online at once, so this must not add much load then */
const ASK_AGAIN = 20_000
/** While the live connection works, asking again is only a safety net */
const ASK_AGAIN_LIVE = 60_000

type Waiting = { id: string; sender_id: string; created_at: string }

let owner: string | null = null
let rows: Waiting[] = []
let count = 0
let stop: (() => void) | null = null
const listeners = new Set<() => void>()

/** Until when each chat was read on this device (a message read a moment ago may still be unread in the database) */
function readAt(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(READ_AT) || "{}") } catch { return {} }
}

/** The same rule as the numbers in the conversation list, so the dot never points at a chat that looks read */
function recount() {
  const read = readAt()
  const blocked = owner ? blockedUsers(owner) : []
  const next = rows.filter(m => !blocked.includes(m.sender_id) && Date.parse(m.created_at) > Date.parse(read[m.sender_id] || "1970-01-01")).length
  if (next === count) return
  count = next
  listeners.forEach(l => l())
}

/**
 * A chat was opened: its messages are read. Called again (`saved`) once the database knows too. `until`: the newest
 * message in it, in the database's own time. This device's clock can be fast, and what came in during the next
 * minutes would then count as read.
 */
export function chatRead(otherId: string, saved = false, until?: string) {
  if (!saved) {
    const read = readAt()
    read[otherId] = [until, ...rows.filter(m => m.sender_id === otherId).map(m => m.created_at)].filter(t => !!t).map(t => new Date(t!).toISOString()).sort().at(-1) ?? new Date().toISOString()
    try { localStorage.setItem(READ_AT, JSON.stringify(read)) } catch {}
    rows = rows.filter(m => m.sender_id !== otherId)
    recount()
  }
  window.dispatchEvent(new CustomEvent(CHANGED, { detail: saved }))
}

function start(uid: string) {
  owner = uid
  const supabase = createClient()
  let gone = false
  let turn = 0
  let askedAt = 0
  let soon: ReturnType<typeof setTimeout> | undefined

  const load = async () => {
    if (document.visibilityState !== "visible" || !navigator.onLine) return
    const mine = ++turn
    askedAt = Date.now()
    const { data, error } = await supabase
      .from("messages")
      .select("id, sender_id, created_at")
      .eq("receiver_id", uid)
      .eq("is_read", false)
      .order("created_at", { ascending: false })
      .limit(100)
    if (gone || mine !== turn || error || !data) return
    rows = data as Waiting[]
    recount()
  }
  const loadSoon = () => { clearTimeout(soon); soon = setTimeout(load, 250) }
  // It reports twice, when it is open and when the database is listening: one question for both
  const nowLive = () => { clearTimeout(soon); soon = setTimeout(load, 1200) }
  // Reading a chat makes answers that are still on their way out of date
  const onRead = (e: Event) => { turn++; if ((e as CustomEvent<boolean>).detail) loadSoon() }

  void load()
  const channel = liveChannel(`unread-messages:${uid}`, c => c
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `receiver_id=eq.${uid}` }, ({ new: row }) => {
      const m = row as Waiting
      // The open chat gets the message too and marks it as read first
      setTimeout(() => {
        if (gone || rows.some(r => r.id === m.id)) return
        rows = [m, ...rows]
        recount()
      }, 60)
    })
    // Read on another device
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages", filter: `receiver_id=eq.${uid}` }, loadSoon)
    // Deleted before you read it
    .on("postgres_changes", { event: "DELETE", schema: "public", table: "messages" }, ({ old }) => {
      if (!rows.some(r => r.id === (old as Partial<Waiting>).id)) return
      rows = rows.filter(r => r.id !== (old as Partial<Waiting>).id)
      recount()
    }), on => { if (on) nowLive() })

  const every = setInterval(() => { if (Date.now() - askedAt >= (channel.on() ? ASK_AGAIN_LIVE : ASK_AGAIN)) void load() }, LOOK)
  document.addEventListener("visibilitychange", loadSoon) // together with "focus": one question, not two
  window.addEventListener("online", loadSoon)
  window.addEventListener("focus", loadSoon)
  window.addEventListener(CHANGED, onRead)
  const offBlocked = onHiddenUsers(recount)

  stop = () => {
    gone = true
    clearTimeout(soon)
    clearInterval(every)
    document.removeEventListener("visibilitychange", loadSoon)
    window.removeEventListener("online", loadSoon)
    window.removeEventListener("focus", loadSoon)
    window.removeEventListener(CHANGED, onRead)
    offBlocked()
    channel.stop()
    rows = []
    count = 0
    owner = null
    stop = null
  }
}

export function useUnreadMessages(uid?: string | null) {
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
