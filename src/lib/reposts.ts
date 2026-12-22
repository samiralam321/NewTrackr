/**
 * Reposts and quotes, in one place for the feed, the post page and the quote screen.
 *
 * Both are rows in `posts` marked with a tag: "repost:<id>" (no text of its own) or "quote:<id>" (your comment).
 * Everything is counted from those tags, so a number never depends on which posts happen to be loaded, and an
 * undone repost stays undone on every device.
 */
import type { SupabaseClient } from "@supabase/supabase-js"
import type { Post, Profile } from "@/lib/supabase/types"
import { createClient } from "@/lib/supabase/client"
import { expireCache, mutateAllFeedCaches } from "@/lib/cache/client-cache"
import { moderationMessage } from "@/lib/moderation"
import { showToast } from "@/lib/toast"

type Tagged = { tags?: string[] | null; repost_of_id?: string | null; quoted_post_id?: string | null }

const idFromTag = (tags: string[] | null | undefined, kind: "repost" | "quote") =>
  tags?.find(t => typeof t === "string" && t.startsWith(`${kind}:`))?.slice(kind.length + 1) || null

export const repostIdOf = (p: Tagged) => p.repost_of_id || idFromTag(p.tags, "repost")
export const quoteIdOf = (p: Tagged) => p.quoted_post_id || idFromTag(p.tags, "quote")

export type RepostInfo = { reposts: number; quotes: number; mine: boolean }

/** Repost and quote numbers for the given posts, and whether `uid` reposted them */
export async function fetchRepostInfo(supabase: SupabaseClient, ids: string[], uid: string | null): Promise<Map<string, RepostInfo>> {
  const info = new Map<string, RepostInfo>()
  if (!ids.length) return info
  const { data } = await supabase
    .from("posts")
    .select("user_id, tags")
    .overlaps("tags", ids.flatMap(id => [`repost:${id}`, `quote:${id}`]))
    .limit(1000)
  const counted = new Set<string>()
  for (const row of (data || []) as { user_id: string; tags: string[] }[]) {
    const repostOf = idFromTag(row.tags, "repost")
    const id = repostOf || idFromTag(row.tags, "quote")
    if (!id) continue
    const entry = info.get(id) || { reposts: 0, quotes: 0, mine: false }
    info.set(id, entry)
    if (!repostOf) { entry.quotes++; continue }
    if (row.user_id === uid) entry.mine = true
    // One person counts once, even if two of their devices reposted at the same moment
    if (counted.has(id + row.user_id)) continue
    counted.add(id + row.user_id)
    entry.reposts++
  }
  return info
}

/** A post several people reposted appears once, with all their names, like on X */
export function mergeReposts(posts: Post[]): Post[] {
  const kept = new Map<string, Post>()
  for (const p of posts) {
    const first = kept.get(p.id)
    if (!first) {
      kept.set(p.id, p.is_repost && p.reposted_by ? { ...p, reposters: [p.reposted_by] } : p)
    } else if (p.is_repost && p.reposted_by && first.reposters && !first.reposters.some(r => r.id === p.reposted_by!.id)) {
      first.reposters.push(p.reposted_by)
    }
  }
  return [...kept.values()]
}

/** "You reposted", "Priya and Rahul reposted", "Priya and 3 others reposted" */
export function repostLine(reposters: Profile[], uid: string | null): string {
  const names = [...reposters].sort((a, b) => Number(b.id === uid) - Number(a.id === uid)).map(r => (r.id === uid ? "You" : r.full_name || "Someone"))
  if (names.length <= 2) return `${names.join(" and ")} reposted`
  return `${names[0]} and ${names.length - 1} others reposted`
}

// ---- Changes, sent to every list that shows the post ----

export type RepostChange = { postId: string; uid: string; reposted?: boolean; quotes?: number }
const EVENT = "trackr:repost"

export function applyRepostChange(p: Post, ch: RepostChange): Post {
  if (p.id !== ch.postId) return p
  const next = { ...p }
  if (ch.quotes) next.quotes_count = Math.max(0, (p.quotes_count || 0) + ch.quotes)
  if (ch.reposted !== undefined && ch.reposted !== !!p.user_has_reposted) {
    next.user_has_reposted = ch.reposted
    next.reposts_count = Math.max(0, (p.reposts_count || 0) + (ch.reposted ? 1 : -1))
  }
  if (ch.reposted === false && p.reposters?.some(r => r.id === ch.uid)) {
    next.reposters = p.reposters.filter(r => r.id !== ch.uid)
    if (!next.reposters.length) next.is_repost = false
  }
  return next
}

export function announceRepostChange(ch: RepostChange) {
  mutateAllFeedCaches(posts => posts.map(p => applyRepostChange(p, ch)))
  expireCache(`feed_${ch.uid}_`) // your profile lists your reposts: reload it next time it is shown
  window.dispatchEvent(new CustomEvent<RepostChange>(EVENT, { detail: ch }))
}

export function onRepostChange(cb: (ch: RepostChange) => void) {
  const handler = (e: Event) => cb((e as CustomEvent<RepostChange>).detail)
  window.addEventListener(EVENT, handler)
  return () => window.removeEventListener(EVENT, handler)
}

// What you last asked for, per post. Fast repost/undo taps are saved one after another and only the last one counts.
const wanted = new Map<string, boolean>()
const saving = new Map<string, Promise<void>>()

/** Shows the change at once and saves it behind the scenes; puts it back if saving fails. */
export function setRepost(post: Pick<Post, "id" | "user_id">, uid: string, on: boolean, { quiet = false } = {}) {
  if (navigator.onLine === false) {
    showToast({ text: "You're offline. Try again when you're connected.", tone: "error" })
    return
  }
  announceRepostChange({ postId: post.id, uid, reposted: on })
  if (!quiet) {
    showToast(on
      ? { text: "Reposted", tone: "repost", action: { label: "Undo", onClick: () => setRepost(post, uid, false) } }
      : { text: "Repost removed", tone: "plain" })
  }
  wanted.set(post.id, on)
  const run = (saving.get(post.id) || Promise.resolve()).then(async () => {
    if (wanted.get(post.id) !== on) return
    try {
      await save(post, uid, on)
    } catch (err) {
      console.warn("Could not save repost:", err)
      if (wanted.get(post.id) !== on) return
      wanted.set(post.id, !on)
      announceRepostChange({ postId: post.id, uid, reposted: !on })
      showToast({ text: moderationMessage(err) || (on ? "Couldn't repost. Please try again." : "Couldn't undo the repost. Please try again."), tone: "error" })
    }
  })
  saving.set(post.id, run)
}

async function save(post: Pick<Post, "id" | "user_id">, uid: string, on: boolean) {
  const supabase = createClient()
  const tag = `repost:${post.id}`
  if (!on) {
    const { error } = await supabase.from("posts").delete().eq("user_id", uid).contains("tags", [tag])
    if (error) throw error
    if (post.user_id !== uid) {
      await supabase.from("notifications").delete().match({ user_id: post.user_id, actor_id: uid, type: "repost", post_id: post.id })
    }
    return
  }
  const { data: already } = await supabase.from("posts").select("id").eq("user_id", uid).contains("tags", [tag]).limit(1)
  if (already?.length) return
  const { error } = await supabase.from("posts").insert({ user_id: uid, content: "", tags: [tag], type: null })
  if (error) throw error
  if (post.user_id !== uid) {
    await supabase.from("notifications").insert({ user_id: post.user_id, actor_id: uid, type: "repost", post_id: post.id, is_read: false })
  }
}

// ---- Screens that are mounted once in the app layout ----

export function openQuote(post: Post) {
  window.dispatchEvent(new CustomEvent("trackr:quote", { detail: post }))
}

export function openRepostActivity(postId: string, tab: "reposts" | "quotes" = "reposts") {
  window.dispatchEvent(new CustomEvent("trackr:repost-activity", { detail: { postId, tab } }))
}
