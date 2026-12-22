'use client'

import { createClient } from "@/lib/supabase/client"

/**
 * One live connection shared by every feed on the page. Swipeable tabs keep several feeds ready at once; without
 * this each of them would listen to the database on its own.
 */

type Row = Record<string, unknown>
export type FeedListener = {
  post: (change: { eventType: string; new: Row; old: Row }) => void
  comment: (row: Row) => void
}

const listeners = new Set<FeedListener>()
let stop: (() => void) | null = null

export function onFeedLive(l: FeedListener) {
  listeners.add(l)
  if (!stop) {
    const supabase = createClient()
    const channel = supabase
      .channel(`trackr-feed-${Math.random().toString(36).substring(7)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'posts' }, p => listeners.forEach(x => x.post(p as unknown as Parameters<FeedListener['post']>[0])))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'comments' }, p => listeners.forEach(x => x.comment(p.new as Row)))
      .subscribe()
    stop = () => { void supabase.removeChannel(channel) }
  }
  return () => {
    listeners.delete(l)
    if (!listeners.size) { stop?.(); stop = null }
  }
}
