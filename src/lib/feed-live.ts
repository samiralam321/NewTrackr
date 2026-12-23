'use client'

import { createClient } from "@/lib/supabase/client"
import { whileActive } from "@/lib/while-active"

/**
 * One live connection shared by every feed on the page. Swipeable tabs keep several feeds ready at once; without
 * this each of them would listen to the database on its own.
 *
 * Posts only. Every live row is sent to everyone who has a feed open, and with a hundred of them the comments alone
 * would use up most of what a small Supabase plan delivers: their numbers are read again now and then (feed.tsx).
 */

type Row = Record<string, unknown>
export type FeedListener = {
  post: (change: { eventType: string; new: Row; old: Row }) => void
}

const listeners = new Set<FeedListener>()
let stop: (() => void) | null = null

export function onFeedLive(l: FeedListener) {
  listeners.add(l)
  if (!stop) {
    stop = whileActive(() => {
      const supabase = createClient()
      const channel = supabase
        .channel(`trackr-feed-${Math.random().toString(36).substring(7)}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'posts' }, p => listeners.forEach(x => x.post(p as unknown as Parameters<FeedListener['post']>[0])))
        .subscribe()
      return () => { void supabase.removeChannel(channel) }
    })
  }
  return () => {
    listeners.delete(l)
    if (!listeners.size) { stop?.(); stop = null }
  }
}
