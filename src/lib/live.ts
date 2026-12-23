'use client'

/**
 * Live connections that stay alive. The database closes one when the sign-in it was opened with runs out, and the
 * library never opens a closed one again: messages then stopped coming in, without an error, until the page was
 * loaded again. It happens on computers with a slow clock, which renew the sign-in after it has already run out, and
 * after a laptop has been asleep.
 */

import type { RealtimeChannel, RealtimeChannelOptions } from "@supabase/supabase-js"
import { createClient } from "@/lib/supabase/client"

const AGAIN_AFTER = [400, 1500, 4000, 10_000, 30_000]

export type Live = { stop: () => void; on: () => boolean }

/**
 * Opens the channel `topic`; `build` adds what to listen to (again for every new connection). `onLive` hears each
 * time it starts or stops working, and once more when the database is listening too.
 */
export function liveChannel(topic: string, build: (c: RealtimeChannel) => RealtimeChannel, onLive?: (live: boolean) => void, options?: RealtimeChannelOptions): Live {
  const supabase = createClient()
  let channel: RealtimeChannel | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let stopped = false
  let live = false
  let tries = 0

  const join = () => {
    if (stopped) return
    // One that was just left keeps its name until the server has answered
    if (supabase.getChannels().some(c => c.topic === `realtime:${topic}`)) { timer = setTimeout(join, 150); return }
    const mine = build(options ? supabase.channel(topic, options) : supabase.channel(topic))
    channel = mine
    // The database starts listening a moment after the channel is open: what came in between has to be asked for
    mine.on("system", {}, (p: { extension?: string; status?: string }) => {
      if (!stopped && channel === mine && p.extension === "postgres_changes" && p.status === "ok") onLive?.(true)
    })
    mine.subscribe(status => {
      if (stopped || channel !== mine) return
      live = status === "SUBSCRIBED"
      if (live) tries = 0
      onLive?.(live)
      if (live) return
      void renewSignIn(true)
      // After an error the library tries again by itself, after a close it does not
      if (status !== "CLOSED") return
      channel = null
      timer = setTimeout(join, AGAIN_AFTER[Math.min(tries++, AGAIN_AFTER.length - 1)])
    })
  }
  join()

  return {
    on: () => live,
    stop: () => {
      stopped = true
      live = false
      clearTimeout(timer)
      if (channel) void supabase.removeChannel(channel)
      channel = null
    },
  }
}

const EARLY = 6 * 60_000
let renewedAt = 0

/**
 * Renews the sign-in well before it runs out, so a clock that is a few minutes slow does no harm. `refused`: a live
 * connection was closed, which can mean that it has run out already, whatever this device's clock says.
 */
async function renewSignIn(refused = false) {
  if (!navigator.onLine || Date.now() - renewedAt < 120_000) return
  const { auth } = createClient()
  const { data: { session } } = await auth.getSession()
  if (!session?.expires_at) return
  const left = session.expires_at * 1000 - Date.now()
  // Closed soon after it was renewed: something else is wrong
  if (left > (refused ? 55 * 60_000 : EARLY) || Date.now() - renewedAt < 120_000) return
  renewedAt = Date.now()
  await auth.refreshSession()
}

/** Runs while the app is open */
export function keepSignedIn() {
  const check = () => { if (document.visibilityState === "visible") void renewSignIn() }
  const first = setTimeout(check, 5000)
  const every = setInterval(check, 60_000)
  document.addEventListener("visibilitychange", check)
  return () => { clearTimeout(first); clearInterval(every); document.removeEventListener("visibilitychange", check) }
}
