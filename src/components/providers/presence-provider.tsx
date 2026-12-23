"use client"

/**
 * The green "online" dot. Every student has a small channel of their own and says "I'm here" on it; the app listens
 * only to the people on the screen (an open profile, the newest chats).
 *
 * Before this everyone shared one channel, and the database told all of them about each person who came or went: 100
 * students opening the app together made 10,000 messages, far more than Supabase sends in a second.
 */

import { useEffect, useMemo, useRef, useSyncExternalStore } from "react"
import { createClient } from "@/lib/supabase/client"
import { whileActive } from "@/lib/while-active"

const channelOf = (id: string) => `online:${id}`
/** Saying "I'm here" can wait until the page has loaded */
const SAY_AFTER = 4_000
const LISTEN_AFTER = 800

/** A channel that was just left keeps its name until the server has answered: wait for that before joining again */
function joinWhenFree(id: string, after: number, join: (supabase: ReturnType<typeof createClient>) => ReturnType<ReturnType<typeof createClient>["channel"]>) {
  const supabase = createClient()
  let channel: ReturnType<typeof join> | null = null
  let t: ReturnType<typeof setTimeout>
  const attempt = () => {
    if (supabase.getChannels().some(c => c.topic === `realtime:${channelOf(id)}`)) t = setTimeout(attempt, 1000)
    else channel = join(supabase)
  }
  t = setTimeout(attempt, after)
  return () => {
    clearTimeout(t)
    if (channel) void supabase.removeChannel(channel)
  }
}

let me: string | null = null
let online: ReadonlySet<string> = new Set()
const listeners = new Set<() => void>()
const watched = new Map<string, { users: number; stop: () => void }>()

function set(id: string, here: boolean) {
  if (online.has(id) === here) return
  const next = new Set(online)
  if (here) next.add(id)
  else next.delete(id)
  online = next
  listeners.forEach(l => l())
}

function watch(id: string) {
  const known = watched.get(id)
  if (known) known.users++
  else watched.set(id, {
    users: 1,
    // The wait: not for a profile or a list that is only passed by
    stop: whileActive(() => joinWhenFree(id, LISTEN_AFTER, supabase => {
      const c = supabase.channel(channelOf(id))
      return c.on("presence", { event: "sync" }, () => set(id, Object.keys(c.presenceState()).length > 0)).subscribe()
    })),
  })
  return () => {
    const w = watched.get(id)
    if (!w || --w.users > 0) return
    w.stop()
    watched.delete(id)
    set(id, false)
  }
}

export function PresenceProvider({ children, userId }: { children: React.ReactNode; userId?: string }) {
  useEffect(() => {
    if (!userId) return
    me = userId
    set(userId, true)
    const stop = whileActive(() => joinWhenFree(userId, SAY_AFTER, supabase => {
      const c = supabase.channel(channelOf(userId), { config: { presence: { key: userId, enabled: true } } })
      return c.subscribe(status => { if (status === "SUBSCRIBED") void c.track({}) })
    }))
    return () => { stop(); set(userId, false); me = null }
  }, [userId])

  return children
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
const NOBODY: ReadonlySet<string> = new Set()

/** Who of these people is online. Pass only the ones on the screen: each of them is listened to. */
export function usePresence(ids: (string | null | undefined)[]): ReadonlySet<string> {
  const key = useMemo(() => [...new Set(ids.filter(Boolean))].sort().join(","), [ids])
  const held = useRef(new Map<string, () => void>())
  // Someone joining or leaving the list leaves the others' channels alone
  useEffect(() => {
    const next = new Set(key ? key.split(",") : [])
    held.current.forEach((stop, id) => { if (!next.has(id)) { stop(); held.current.delete(id) } })
    next.forEach(id => { if (id !== me && !held.current.has(id)) held.current.set(id, watch(id)) })
  }, [key])
  useEffect(() => {
    const all = held.current
    return () => { all.forEach(stop => stop()); all.clear() }
  }, [])
  return useSyncExternalStore(subscribe, () => online, () => NOBODY)
}
