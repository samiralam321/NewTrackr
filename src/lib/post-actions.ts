'use client'

/**
 * What the ⋮ menu on a post does: edit, pin, copy, delete, report, mute and block.
 *
 * Changes appear at once in every list that shows the post, are saved behind the scenes, and are put back with a
 * message if saving fails.
 */

import type { Post } from "@/lib/supabase/types"
import { expireCache, mutateAllFeedCaches } from "@/lib/cache/client-cache"
import { extractHashtags } from "@/lib/explore/trending"
import { checkWords, moderationMessage } from "@/lib/moderation"
import { announceRepostChange, quoteIdOf } from "@/lib/reposts"
import { tell, untell } from "@/lib/push/client"
import { createClient } from "@/lib/supabase/client"
import { showToast } from "@/lib/toast"
import { extractMentionHandles, notifyMentions } from "@/lib/utils/mentions"
import { extractCleanPlainText } from "@/lib/utils/text"

// ---- Telling every list ----

/** Your own like and save of a post */
export type Marks = { liked?: boolean; saved?: boolean }
type Counted = Post & { likes_count?: number; bookmarks_count?: number }
export type PostChange = { id: string; patch?: Partial<Post>; marks?: Marks; deleted?: boolean }
const EVENT = "trackr:post-change"

/** Only a mark that differs from what the post shows moves its number */
function applyMarks(p: Post, { liked, saved }: Marks): Post {
  const next: Counted = { ...p }
  if (liked !== undefined && liked !== !!next.user_has_liked) {
    next.user_has_liked = liked
    next.likes_count = Math.max(0, (next.likes_count || 0) + (liked ? 1 : -1))
  }
  if (saved !== undefined && saved !== !!next.user_has_bookmarked) {
    next.user_has_bookmarked = saved
    next.bookmarks_count = Math.max(0, (next.bookmarks_count || 0) + (saved ? 1 : -1))
  }
  return next
}

export function applyPostChange(posts: Post[], ch: PostChange): Post[] {
  if (ch.deleted) return posts.filter(p => p.id !== ch.id)
  return posts.map(p => {
    const next = p.id === ch.id ? applyMarks({ ...p, ...ch.patch }, ch.marks || {}) : p
    return next.quoted_post?.id === ch.id ? { ...next, quoted_post: { ...next.quoted_post, ...ch.patch } } : next
  })
}

function announce(ch: PostChange) {
  mutateAllFeedCaches(posts => applyPostChange(posts, ch))
  window.dispatchEvent(new CustomEvent<PostChange>(EVENT, { detail: ch }))
}

export function onPostChange(cb: (ch: PostChange) => void) {
  const handler = (e: Event) => cb((e as CustomEvent<PostChange>).detail)
  window.addEventListener(EVENT, handler)
  return () => window.removeEventListener(EVENT, handler)
}

const offline = () => typeof navigator !== "undefined" && navigator.onLine === false
const failed = (text: string, retry?: () => void) =>
  showToast({ text: offline() ? "You're offline. Try again when you're connected." : text, tone: "error", action: retry ? { label: "Try again", onClick: retry } : undefined })

/** The picture file of a post or message that no longer uses it; its link would keep working otherwise */
export async function removePicture(url: string | null | undefined) {
  const [, bucket, name] = url?.match(/\/storage\/v1\/object\/public\/(post_images|chat_files)\/([^#?]+)/) ?? []
  if (!name) return
  const { error } = await createClient().storage.from(bucket).remove([decodeURIComponent(name)])
  if (error) console.warn("Could not remove the picture file:", error.message)
}

// ---- Like and save ----

// A page that was open before is shown again from a copy up to 5 minutes old (staleTimes in next.config.ts)
const COPY_AGE = 300_000
const recent = new Map<string, Marks & { at: number }>()

function mark(id: string, marks: Marks) {
  recent.set(id, { ...recent.get(id), ...marks, at: Date.now() })
  announce({ id, marks })
}
/** The post as it is after your own latest like and save */
export function withMarks(post: Post): Post {
  const m = recent.get(post.id)
  return m && Date.now() - m.at < COPY_AGE ? applyMarks(post, m) : post
}

const wanted = new Map<string, boolean>()
const saving = new Set<string>()

/**
 * Every tap counts at once on every screen; saves run one at a time towards the latest choice, so a quick
 * like-then-unlike never leaves a like behind.
 */
async function setMark(kind: "liked" | "saved", post: Post, uid: string, on: boolean) {
  const key = `${kind}:${post.id}`
  mark(post.id, { [kind]: on })
  wanted.set(key, on)
  if (saving.has(key)) return
  saving.add(key)
  const supabase = createClient()
  const row = { post_id: post.id, user_id: uid }
  let kept = !on
  try {
    while (wanted.get(key) !== kept) {
      const want = wanted.get(key) as boolean
      const table = supabase.from(kind === "liked" ? "likes" : "bookmarks")
      const { error } = want ? await table.insert(row) : await table.delete().match(row)
      if (error && error.code !== "23505") throw error // 23505: it was there already
      kept = want
      if (kind === "liked") await noteLike(post, uid, want)
    }
  } catch (err) {
    console.warn("Could not save:", err)
    mark(post.id, { [kind]: kept })
    failed("That didn't save.")
  } finally {
    saving.delete(key)
    wanted.delete(key)
  }
}
export const setLiked = (post: Post, uid: string, on: boolean) => setMark("liked", post, uid, on)
export const setSaved = (post: Post, uid: string, on: boolean) => setMark("saved", post, uid, on)

/** The line in the author's notifications. The like itself is saved already, so a problem here changes nothing. */
async function noteLike(post: Post, uid: string, on: boolean) {
  if (!on) untell("like", post.id)
  if (post.user_id === uid) return
  if (on) tell("like", post.id)
  const table = createClient().from("notifications")
  const line = { user_id: post.user_id, actor_id: uid, type: "like", post_id: post.id }
  try { await (on ? table.insert({ ...line, is_read: false }) : table.delete().match(line)) } catch {}
}

// ---- Edit ----

export type PostEdit = { content: string; image_url: string | null }
export type EditRequest = { post: Post; draft?: PostEdit }

/** Opens the edit screen (components/dashboard/edit-screen.tsx), optionally with text that was not saved yet */
export function openEditPost(post: Post, draft?: PostEdit) {
  window.dispatchEvent(new CustomEvent<EditRequest>("trackr:edit-post", { detail: { post, draft } }))
}

export async function savePostEdit(post: Post, next: PostEdit) {
  try { await checkWords(next.content) } catch (err) { return failed(moderationMessage(err)!, () => openEditPost(post, next)) }
  const before = extractHashtags(post.content)
  // Only the hashtags follow the text; quote, pin and other labels stay
  const tags = [...new Set([...(post.tags || []).filter(t => !before.includes(t)), ...extractHashtags(next.content)])]
  const old: Partial<Post> = { content: post.content, image_url: post.image_url, tags: post.tags }
  announce({ id: post.id, patch: { ...next, tags } })
  const supabase = createClient()
  const { data, error } = await supabase.from("posts").update({ ...next, tags }).eq("id", post.id).eq("user_id", post.user_id).select("id")
  if (error || !data?.length) {
    console.warn("Could not save the edit:", error?.message)
    announce({ id: post.id, patch: old })
    failed(moderationMessage(error) || "Couldn't save your edit.", () => openEditPost(post, next))
    return
  }
  showToast({ text: "Post updated" })
  if (post.image_url && !next.image_url) void removePicture(post.image_url)
  // Only people who were not tagged before
  const known = new Set(extractMentionHandles(extractCleanPlainText(post.content)))
  const added = extractMentionHandles(extractCleanPlainText(next.content)).filter(h => !known.has(h))
  if (added.length) void notifyMentions(supabase, { text: added.map(h => `@${h}`).join(" "), actorId: post.user_id, postId: post.id })
}

// ---- Pin ----

// Kept as a label on the post itself, so everyone who opens the profile sees it, on every device
export const PIN_TAG = "pinned:profile"
export const isPinned = (p: { tags?: string[] | null }) => !!p.tags?.includes(PIN_TAG)

export async function setPinned(post: Post, on: boolean, quiet = false) {
  const supabase = createClient()
  const without = (tags?: string[] | null) => (tags || []).filter(t => t !== PIN_TAG)
  const wanted = on ? [...without(post.tags), PIN_TAG] : without(post.tags)
  announce({ id: post.id, patch: { tags: wanted } })
  try {
    if (on) {
      // One pinned post per person: the new one takes its place
      const { data, error } = await supabase.from("posts").select("id, tags").eq("user_id", post.user_id).contains("tags", [PIN_TAG]).neq("id", post.id)
      if (error) throw error
      for (const other of (data || []) as { id: string; tags: string[] }[]) {
        const { error: refused } = await supabase.from("posts").update({ tags: without(other.tags) }).eq("id", other.id)
        if (refused) throw refused
        announce({ id: other.id, patch: { tags: without(other.tags) } })
      }
    }
    const { data, error } = await supabase.from("posts").update({ tags: wanted }).eq("id", post.id).eq("user_id", post.user_id).select("id")
    if (error || !data?.length) throw error || new Error("Nothing was changed")
    expireCache(`feed_${post.user_id}_`)
    if (!quiet) showToast({ text: on ? "Pinned to your profile" : "Unpinned from your profile", action: on ? { label: "View", href: `/profile/${post.user_id}` } : undefined })
  } catch (err) {
    console.warn("Could not change the pin:", err)
    announce({ id: post.id, patch: { tags: post.tags } })
    if (!quiet) failed(on ? "Couldn't pin the post." : "Couldn't unpin the post.", () => void setPinned(post, on))
  }
}

// ---- Copy ----

async function copy(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text)
    showToast({ text: done })
  } catch {
    showToast({ text: "Your browser didn't allow copying.", tone: "error" })
  }
}
export const copyPostText = (post: Post) => copy(extractCleanPlainText(post.content), "Text copied")
export const copyPostLink = (post: Post) => copy(`${window.location.origin}/post/${post.id}`, "Link copied")

// ---- Delete ----

export async function deletePost(post: Post) {
  announce({ id: post.id, patch: { removing: true } })
  const { data, error } = await createClient().from("posts").delete().eq("id", post.id).eq("user_id", post.user_id).select("id")
  if (error || !data?.length) {
    console.warn("Could not delete the post:", error?.message)
    announce({ id: post.id, patch: { removing: false } })
    failed("Couldn't delete the post.", () => void deletePost(post))
    return
  }
  announce({ id: post.id, deleted: true })
  void removePicture(post.image_url)
  const quoted = quoteIdOf(post)
  if (quoted) announceRepostChange({ postId: quoted, uid: post.user_id, quotes: -1 })
  showToast({ text: "Post deleted" })
}

// ---- Report ----

export async function reportPost(post: Post, uid: string, reason: string) {
  const { error } = await createClient().from("reports").insert({ reporter_id: uid, post_id: post.id, reported_user_id: post.user_id, reason })
  if (error && error.code !== "23505") return failed(moderationMessage(error) || "Couldn't send your report.", () => void reportPost(post, uid, reason)) // 23505: already reported
  showToast({ text: "Report sent. Thanks for helping." })
}

// ---- Mute and block: kept with the account, with a copy in this browser so lists can hide people at once ----

type Hide = "muted" | "blocked"
const HIDDEN_EVENT = "trackr:hidden-users"
const NO_TABLE = ["42P01", "PGRST205"] // migrations/20261224_moderation.sql has not been run: this browser only
let withAccount = false

const read = (kind: Hide, uid: string): string[] => {
  try {
    const list = JSON.parse(localStorage.getItem(`${kind}_users_${uid}`) || "[]")
    return Array.isArray(list) ? list : []
  } catch { return [] }
}
const keep = (kind: Hide, uid: string, ids: string[]) => { try { localStorage.setItem(`${kind}_users_${uid}`, JSON.stringify(ids)) } catch {} }

export const hiddenList = (uid: string) => (["blocked", "muted"] as const).flatMap(kind => read(kind, uid).map(id => ({ id, kind })))
export const hiddenUsers = (uid: string) => [...new Set(hiddenList(uid).map(h => h.id))]
export const blockedUsers = (uid: string) => read("blocked", uid)
export const openHiddenPeople = () => window.dispatchEvent(new Event("trackr:hidden-people"))
export const blockExplained = () => withAccount
  ? "They can't message you, follow you or comment on your posts, and you won't see theirs."
  : "You won't see their posts or comments on this device anymore."

function setHidden(uid: string, userId: string, kind: Hide | null) {
  for (const k of ["muted", "blocked"] as const) {
    const rest = read(k, uid).filter(id => id !== userId)
    keep(k, uid, k === kind ? [...rest, userId] : rest)
  }
  window.dispatchEvent(new Event(HIDDEN_EVENT))
}

/** Same people on every device. What was only in this browser goes to the account the first time. */
export async function syncHiddenUsers(uid: string) {
  const table = () => createClient().from("user_hides")
  const { data, error } = await table().select("hidden_id, kind").eq("user_id", uid)
  if (error) return
  withAccount = true
  const rows = data as { hidden_id: string; kind: Hide }[]
  const moved = `hides_moved_${uid}`
  let first = false
  try { first = !localStorage.getItem(moved) } catch {}
  if (first) {
    for (const h of hiddenList(uid).filter(h => !rows.some(r => r.hidden_id === h.id))) {
      const { error: refused } = await table().insert({ user_id: uid, hidden_id: h.id, kind: h.kind })
      if (!refused) rows.push({ hidden_id: h.id, kind: h.kind })
      else if (refused.code !== "23503") return // 23503: that account is gone. Anything else: try again next time
    }
    try { localStorage.setItem(moved, "1") } catch {}
  }
  const before = JSON.stringify(hiddenList(uid))
  keep("muted", uid, rows.filter(r => r.kind === "muted").map(r => r.hidden_id))
  keep("blocked", uid, rows.filter(r => r.kind === "blocked").map(r => r.hidden_id))
  if (JSON.stringify(hiddenList(uid)) !== before) window.dispatchEvent(new Event(HIDDEN_EVENT))
}

async function saveHidden(uid: string, userId: string, kind: Hide | null): Promise<boolean> {
  const was = hiddenList(uid).find(h => h.id === userId)?.kind ?? null
  setHidden(uid, userId, kind)
  const table = createClient().from("user_hides")
  const { error } = kind
    ? await table.upsert({ user_id: uid, hidden_id: userId, kind }, { onConflict: "user_id,hidden_id" })
    : await table.delete().eq("user_id", uid).eq("hidden_id", userId)
  if (!error || NO_TABLE.includes(error.code)) return true
  console.warn("Could not save mute or block:", error.message)
  setHidden(uid, userId, was)
  return false
}

export async function showUser(uid: string, userId: string) {
  if (!(await saveHidden(uid, userId, null))) failed("That didn't save.", () => void showUser(uid, userId))
}
export async function hideUser(kind: Hide, uid: string, userId: string, handle: string, over = false) {
  if (!(await saveHidden(uid, userId, kind))) return failed(`Couldn't ${kind === "muted" ? "mute" : "block"} ${handle}.`, () => void hideUser(kind, uid, userId, handle, over))
  showToast({ text: `${kind === "muted" ? "Muted" : "Blocked"} ${handle}`, over, action: { label: "Undo", onClick: () => void showUser(uid, userId) } })
}
export function onHiddenUsers(cb: () => void) {
  window.addEventListener(HIDDEN_EVENT, cb)
  return () => window.removeEventListener(HIDDEN_EVENT, cb)
}
