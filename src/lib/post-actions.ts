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
import { announceRepostChange, quoteIdOf } from "@/lib/reposts"
import { createClient } from "@/lib/supabase/client"
import { showToast } from "@/lib/toast"
import { extractMentionHandles, notifyMentions } from "@/lib/utils/mentions"
import { extractCleanPlainText } from "@/lib/utils/text"

// ---- Telling every list ----

export type PostChange = { id: string; patch?: Partial<Post>; deleted?: boolean }
const EVENT = "trackr:post-change"

export function applyPostChange(posts: Post[], ch: PostChange): Post[] {
  if (ch.deleted) return posts.filter(p => p.id !== ch.id)
  return posts.map(p => {
    const next = p.id === ch.id ? { ...p, ...ch.patch } : p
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

// ---- Edit ----

export type PostEdit = { content: string; image_url: string | null }
export type EditRequest = { post: Post; draft?: PostEdit }

/** Opens the edit screen (components/dashboard/edit-screen.tsx), optionally with text that was not saved yet */
export function openEditPost(post: Post, draft?: PostEdit) {
  window.dispatchEvent(new CustomEvent<EditRequest>("trackr:edit-post", { detail: { post, draft } }))
}

export async function savePostEdit(post: Post, next: PostEdit) {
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
    failed("Couldn't save your edit.", () => openEditPost(post, next))
    return
  }
  showToast({ text: "Post updated" })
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
  const quoted = quoteIdOf(post)
  if (quoted) announceRepostChange({ postId: quoted, uid: post.user_id, quotes: -1 })
  showToast({ text: "Post deleted" })
}

// ---- Report ----

export async function reportPost(post: Post, uid: string, reason: string) {
  const { error } = await createClient().from("reports").insert({ reporter_id: uid, post_id: post.id, reported_user_id: post.user_id, reason })
  if (error && error.code !== "23505") return failed("Couldn't send your report.", () => void reportPost(post, uid, reason)) // 23505: already reported
  showToast({ text: "Report sent. Thanks for helping." })
}

// ---- Mute and block: kept in this browser ----

type Hide = "muted" | "blocked"
const HIDDEN_EVENT = "trackr:hidden-users"
const read = (kind: Hide, uid: string): string[] => {
  try {
    const list = JSON.parse(localStorage.getItem(`${kind}_users_${uid}`) || "[]")
    return Array.isArray(list) ? list : []
  } catch { return [] }
}
export const hiddenUsers = (uid: string) => [...new Set([...read("muted", uid), ...read("blocked", uid)])]

function setHidden(kind: Hide, uid: string, userId: string, on: boolean) {
  const rest = read(kind, uid).filter(id => id !== userId)
  try { localStorage.setItem(`${kind}_users_${uid}`, JSON.stringify(on ? [...rest, userId] : rest)) } catch {}
  window.dispatchEvent(new Event(HIDDEN_EVENT))
}
export function hideUser(kind: Hide, uid: string, userId: string, handle: string) {
  setHidden(kind, uid, userId, true)
  showToast({ text: `${kind === "muted" ? "Muted" : "Blocked"} ${handle}`, action: { label: "Undo", onClick: () => setHidden(kind, uid, userId, false) } })
}
export function onHiddenUsers(cb: () => void) {
  window.addEventListener(HIDDEN_EVENT, cb)
  return () => window.removeEventListener(HIDDEN_EVENT, cb)
}
