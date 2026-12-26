'use client'

/**
 * Conversations under posts, in one place for the comments screen and the post page.
 *
 * Each post's thread lives in a small store, so both screens show the same thing and reopening one is instant.
 * Changes appear at once, are saved behind the scenes, and are put back if saving fails. The rules (who may edit
 * or delete, spam limits, counters, notifications) are enforced by the database: migrations/20261223_comments.sql.
 * Until that file has been run, comments work without replies, likes and editing ("basic").
 */

import { moderationMessage } from "@/lib/moderation"
import { hasBlockedWords } from "@/lib/word-check"
import { useSyncExternalStore } from "react"
import { checkImageFile } from "@/lib/image-size"
import { removePicture } from "@/lib/post-actions"
import { tell } from "@/lib/push/client"
import type { Comment, Post, Profile } from "@/lib/supabase/types"
import { createClient } from "@/lib/supabase/client"
import { expireCache, mutateAllFeedCaches } from "@/lib/cache/client-cache"
import { isFirstPost, markGreeted } from "@/lib/first-post"
import { extractMentionHandles, notifyMentions } from "@/lib/utils/mentions"
import { getUserHandle } from "@/lib/utils/user"

export const COMMENT_LIMIT = 500
const PAGE = 20
const REPLY_PAGE = 30
const AUTHOR = "profiles!comments_user_id_fkey(id, full_name, username, avatar_url, college, consistency_score, last_post_date, streak)"
const FULL = `id, post_id, user_id, parent_id, root_id, content, created_at, edited_at, likes_count, replies_count, ${AUTHOR}`
/** Photos came with migrations/20261231_photos_private_chats_push.sql. Without it they are not asked for. */
let photos = true
const full = () => (photos ? `image_url, ${FULL}` : FULL)
const BASIC = `id, post_id, user_id, content, created_at, ${AUTHOR}`

export type ThreadComment = Comment & {
  parent_id: string | null
  root_id: string | null
  edited_at: string | null
  likes_count: number
  /** Everything under a top comment, however deep */
  replies_count: number
  liked: boolean
  sending?: boolean
  image_url?: string | null
  /** Your own photo as it is on this device, so it shows at once and is not downloaded again */
  photo?: CommentPhoto
}

export type CommentPhoto = { file: File; url: string; width: number; height: number }

export type Thread = {
  status: "loading" | "ready" | "error"
  top: ThreadComment[]
  /** Loaded replies per top comment, oldest first */
  replies: Record<string, ThreadComment[]>
  /** Top comments whose replies are all shown, not just the first two */
  expanded: Record<string, boolean>
  /** Top comments whose next replies are loading */
  fetching: Record<string, boolean>
  more: boolean
  loadingMore: boolean
  count: number
}

const EMPTY: Thread = { status: "loading", top: [], replies: {}, expanded: {}, fetching: {}, more: false, loadingMore: false, count: 0 }
const threads = new Map<string, Thread>()
const listeners = new Set<() => void>()
let basic = false

const read = (postId: string) => threads.get(postId) ?? EMPTY
function write(postId: string, change: (t: Thread) => Partial<Thread>) {
  const t = read(postId)
  threads.set(postId, { ...t, ...change(t) })
  listeners.forEach(l => l())
}
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }

export const useThread = (postId: string | null) =>
  useSyncExternalStore(subscribe, () => (postId ? read(postId) : EMPTY), () => EMPTY)
/** Whether a photo can be attached */
export const useCommentPhotos = () => useSyncExternalStore(subscribe, () => photos && !basic, () => false)
/** False until the database file for comments has been run */
export const useRichComments = () => useSyncExternalStore(subscribe, () => !basic, () => true)

// ---- The number under each post ----

export type CommentCount = { postId: string; delta?: number; count?: number }
const EVENT = "trackr:comment-count"

export const applyCommentCount = (p: Post, ch: CommentCount): Post => {
  if (p.id !== ch.postId) return p
  const now = (p as Post & { comments_count?: number }).comments_count || 0
  return { ...p, comments_count: Math.max(0, ch.count ?? now + (ch.delta || 0)) } as Post
}

function announce(ch: CommentCount) {
  write(ch.postId, t => ({ count: Math.max(0, ch.count ?? t.count + (ch.delta || 0)) }))
  mutateAllFeedCaches(posts => posts.map(p => applyCommentCount(p, ch)))
  window.dispatchEvent(new CustomEvent<CommentCount>(EVENT, { detail: ch }))
}

export function onCommentCount(cb: (ch: CommentCount) => void) {
  const handler = (e: Event) => cb((e as CustomEvent<CommentCount>).detail)
  window.addEventListener(EVENT, handler)
  return () => window.removeEventListener(EVENT, handler)
}

/** The number the post was shown with, until the thread itself knows better */
export const seedCount = (postId: string, count: number) => { if (read(postId).count !== count) write(postId, () => ({ count })) }

export type KeptThread = Pick<Thread, "top" | "replies" | "expanded" | "more" | "count">
/** A conversation as it is on the screen, to write down (lib/resume.ts) */
export function keptThread(postId: string): KeptThread | null {
  const t = threads.get(postId)
  if (t?.status !== "ready") return null
  const plain = (list: ThreadComment[]) => list.filter(c => !c.sending).map(c => ({ ...c, photo: undefined }))
  const top = plain(t.top).slice(0, 60)
  return { top, replies: Object.fromEntries(top.map(c => [c.id, plain(t.replies[c.id] || [])])), expanded: t.expanded, more: t.more, count: t.count }
}
/** Shows it again after a restart, until the conversation has been loaded */
export const seedThread = (postId: string, kept: KeptThread) => { if (read(postId).status !== "ready") write(postId, () => ({ ...kept, status: "ready" })) }

// ---- Loading ----

type Row = Omit<ThreadComment, "liked">
const complete = (r: Partial<Row>, liked = false): ThreadComment =>
  ({ parent_id: null, root_id: null, edited_at: null, likes_count: 0, replies_count: 0, ...r, liked }) as ThreadComment

const notMigrated = (error: { code?: string } | null) => !!error && ["42703", "42P01", "PGRST200", "PGRST204", "PGRST205"].includes(error.code || "")

async function withLikes(rows: Row[], uid: string): Promise<ThreadComment[]> {
  const mine = new Set<string>()
  if (rows.length && !basic) {
    const { data } = await createClient().from("comment_likes").select("comment_id").eq("user_id", uid).in("comment_id", rows.map(r => r.id))
    for (const l of (data || []) as { comment_id: string }[]) mine.add(l.comment_id)
  }
  // A like that is still being saved wins over what the server says
  return rows.map(r => {
    const pending = wantedLikes.get(r.id)
    const liked = pending ?? mine.has(r.id)
    return complete({ ...r, likes_count: Math.max(0, (r.likes_count || 0) + (pending === undefined ? 0 : Number(liked) - Number(mine.has(r.id)))) }, liked)
  })
}

async function fetchTop(postId: string, before?: string): Promise<Row[]> {
  const supabase = createClient()
  if (!basic) {
    const ask = () => {
      // The type of the answer is known: without this TypeScript works it out for every mix of columns
      let q = supabase.from("comments").select<string, Row>(full()).eq("post_id", postId).is("parent_id", null)
      if (before) q = q.lt("created_at", before)
      return q.order("created_at", { ascending: false }).limit(PAGE)
    }
    let { data, error } = await ask()
    if (error && photos && notMigrated(error)) {
      photos = false
      ;({ data, error } = await ask())
    }
    if (!error) return data as unknown as Row[]
    if (!notMigrated(error)) throw error
    basic = true
  }
  let q = supabase.from("comments").select(BASIC).eq("post_id", postId)
  if (before) q = q.lt("created_at", before)
  const { data, error } = await q.order("created_at", { ascending: false }).limit(PAGE)
  if (error) throw error
  return data as unknown as Row[]
}

/** The first replies of several top comments in one request. Ordered by time, so each list is complete up to its end. */
async function fetchReplies(rootIds: string[], limit: number, after?: string): Promise<Row[]> {
  if (basic || !rootIds.length) return []
  let q = createClient().from("comments").select<string, Row>(full()).in("root_id", rootIds)
  if (after) q = q.gt("created_at", after)
  const { data, error } = await q.order("created_at", { ascending: true }).limit(limit)
  if (error) throw error
  return data as unknown as Row[]
}

async function fetchPage(postId: string, uid: string, before?: string) {
  const top = await fetchTop(postId, before)
  const replies = await fetchReplies(top.filter(c => c.replies_count > 0).map(c => c.id), 80)
  const all = await withLikes([...top, ...replies], uid)
  const byRoot: Record<string, ThreadComment[]> = {}
  for (const c of all.slice(top.length)) (byRoot[c.root_id!] ??= []).push(c)
  return { top: all.slice(0, top.length), byRoot }
}

const loads = new Map<string, number>()

/** Opens a conversation. What was loaded before stays on screen while it is refreshed. */
export async function loadThread(postId: string, uid: string) {
  const turn = (loads.get(postId) || 0) + 1
  loads.set(postId, turn)
  if (read(postId).status === "error") write(postId, () => ({ status: "loading" }))
  try {
    const { top, byRoot } = await fetchPage(postId, uid)
    if (loads.get(postId) !== turn) return
    write(postId, t => {
      const fresh = new Set(top.map(c => c.id))
      const last = top[top.length - 1]?.created_at
      const full = top.length === PAGE
      const mine = t.top.filter(c => c.sending && !fresh.has(c.id))
      const older = full ? t.top.filter(c => !c.sending && !fresh.has(c.id) && c.created_at < last) : []
      const replies = { ...t.replies }
      for (const c of top) {
        const got = byRoot[c.id] || []
        const had = t.replies[c.id] || []
        const ids = new Set(got.map(r => r.id))
        const end = got[got.length - 1]?.created_at
        // Keep what was loaded further down, and what is still being sent
        replies[c.id] = [...got, ...had.filter(r => !ids.has(r.id) && (r.sending || (got.length < c.replies_count && end && r.created_at > end)))]
      }
      return { status: "ready", top: [...mine, ...top, ...older], replies, more: older.length ? t.more : full }
    })
    // Everything is here: the number under the post can be exact
    const now = read(postId)
    const count = now.top.reduce((n, c) => n + 1 + c.replies_count, 0)
    if (!now.more && count !== now.count) announce({ postId, count })
  } catch (err) {
    console.warn("Could not load comments:", err)
    if (loads.get(postId) === turn) write(postId, t => ({ status: t.top.length ? "ready" : "error" }))
  }
}

export async function loadMoreComments(postId: string, uid: string) {
  const t = read(postId)
  const last = t.top.filter(c => !c.sending).at(-1)
  if (!t.more || t.loadingMore || !last) return
  write(postId, () => ({ loadingMore: true }))
  try {
    const { top, byRoot } = await fetchPage(postId, uid, last.created_at)
    write(postId, now => {
      const have = new Set(now.top.map(c => c.id))
      return { top: [...now.top, ...top.filter(c => !have.has(c.id))], replies: { ...byRoot, ...now.replies }, more: top.length === PAGE, loadingMore: false }
    })
  } catch {
    write(postId, () => ({ loadingMore: false, more: false }))
  }
}

/** Shows every loaded reply, and fetches the next ones */
export async function showReplies(postId: string, rootId: string, uid: string) {
  const t = read(postId)
  const had = (t.replies[rootId] || []).filter(r => !r.sending)
  const root = t.top.find(c => c.id === rootId)
  const wasOpen = t.expanded[rootId]
  write(postId, now => ({ expanded: { ...now.expanded, [rootId]: true } }))
  if (!root || had.length >= root.replies_count || t.fetching[rootId] || (!wasOpen && had.length > 2 + REPLY_PAGE)) return
  write(postId, now => ({ fetching: { ...now.fetching, [rootId]: true } }))
  try {
    const rows = await withLikes(await fetchReplies([rootId], REPLY_PAGE, had.at(-1)?.created_at), uid)
    write(postId, now => {
      const cur = now.replies[rootId] || []
      const ids = new Set(cur.map(r => r.id))
      const merged = [...cur, ...rows.filter(r => !ids.has(r.id))].sort((a, b) => a.created_at.localeCompare(b.created_at))
      return {
        replies: { ...now.replies, [rootId]: merged },
        // Nothing more came back: the counter was ahead of us
        top: rows.length < REPLY_PAGE ? now.top.map(c => (c.id === rootId ? { ...c, replies_count: merged.length } : c)) : now.top,
      }
    })
  } catch (err) {
    console.warn("Could not load replies:", err)
  } finally {
    write(postId, now => ({ fetching: { ...now.fetching, [rootId]: false } }))
  }
}

// ---- Changes to the list on screen ----

const find = (t: Thread, id: string) => t.top.find(c => c.id === id) || Object.values(t.replies).flat().find(c => c.id === id)

function patch(postId: string, id: string, change: (c: ThreadComment) => ThreadComment) {
  const t = read(postId)
  const c = find(t, id)
  if (!c) return
  if (c.root_id) write(postId, now => ({ replies: { ...now.replies, [c.root_id!]: now.replies[c.root_id!].map(r => (r.id === id ? change(r) : r)) } }))
  else write(postId, now => ({ top: now.top.map(r => (r.id === id ? change(r) : r)) }))
}

function place(postId: string, c: ThreadComment) {
  if (find(read(postId), c.id)) return false
  write(postId, t => c.root_id
    ? {
        replies: { ...t.replies, [c.root_id]: [...(t.replies[c.root_id] || []), c] },
        top: t.top.map(r => (r.id === c.root_id ? { ...r, replies_count: r.replies_count + 1 } : r)),
      }
    : { top: [c, ...t.top] })
  return true
}

/** Takes a comment and everything under it off the screen. Returns how many went. */
function take(postId: string, id: string): number {
  const t = read(postId)
  const c = find(t, id)
  if (!c) return 0
  if (!c.root_id) {
    const { [id]: gone, ...replies } = t.replies
    write(postId, now => ({ top: now.top.filter(r => r.id !== id), replies }))
    return 1 + Math.max(c.replies_count, gone?.length || 0)
  }
  const list = t.replies[c.root_id]
  const gone = new Set([id])
  for (const r of list) if (r.parent_id && gone.has(r.parent_id)) gone.add(r.id) // oldest first, so parents come before children
  write(postId, now => ({
    replies: { ...now.replies, [c.root_id!]: list.filter(r => !gone.has(r.id)) },
    top: now.top.map(r => (r.id === c.root_id ? { ...r, replies_count: Math.max(0, r.replies_count - gone.size) } : r)),
  }))
  return gone.size
}

// ---- Writing ----

// Comments are shown as rich text: typed "<" and "&" have to stay what they are
const toContent = (text: string) => text.replace(/&(?=[a-z#])/gi, "&amp;").replace(/</g, "&lt;")
export const toPlainText = (content: string) =>
  content.replace(/<br\s*\/?>/gi, "\n").replace(/<\/?[a-z][^>]*>/gi, "").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")

const REASONS: Record<string, string> = {
  comment_rate_limit: "You're commenting very fast. Wait a minute and try again.",
  comment_duplicate: "You already posted this comment.",
  comment_links: "Too many links in one comment. Use 3 or fewer.",
  comment_too_long: "This comment is too long.",
  comment_empty: "Write something first.",
  comment_parent_missing: "The comment you're replying to was deleted.",
  comment_parent_mismatch: "That reply belongs to another post.",
}

function explain(err: unknown, fallback: string): Error {
  const e = (err || {}) as { message?: string; code?: string }
  const refused = moderationMessage(err)
  if (refused) return new Error(refused)
  const known = Object.keys(REASONS).find(k => e.message?.includes(k))
  if (known) return new Error(REASONS[known])
  if (typeof navigator !== "undefined" && navigator.onLine === false) return new Error("You're offline. Your text is kept, try again when you're connected.")
  if (e.code === "23503") return new Error("This post was deleted.")
  if (e.code === "42501") return new Error("You can't do that. Try signing in again.")
  return new Error(fallback)
}

// Sent but never confirmed: trying the same text again uses the same id, so it can't be posted twice
const unconfirmed = new Map<string, string>()

/** The longest side of a photo in a comment: sharp on every phone, and about a tenth of what the camera made */
const PHOTO_SIDE = 1280
const uploaded = new WeakMap<File, string>() // trying again does not send the same photo twice

/** Everything heavy happens on this device: the check, making it small, dropping where it was taken. Then one upload. */
async function uploadPhoto(photo: CommentPhoto, uid: string): Promise<string> {
  const known = uploaded.get(photo.file)
  if (known) return known
  const [{ checkPhoto }, { shrinkImage }, { uploadFile }] = await Promise.all([import("@/lib/photo-check"), import("@/lib/shrink-image"), import("@/lib/upload")])
  await checkPhoto(photo.file)
  const small = await shrinkImage(photo.file, PHOTO_SIDE)
  const { width, height } = await checkImageFile(small)
  const url = await uploadFile(createClient(), "post_images", uid, small, false, `${width}x${height}`)
  uploaded.set(photo.file, url)
  return url
}

/** The size of a comment's photo, so its place is there before it loads */
export function photoSize(c: ThreadComment): { width: number; height: number } | null {
  if (c.photo) return c.photo
  const m = c.image_url?.match(/-(\d{1,5})x(\d{1,5})\.\w+$/)
  return m && +m[1] && +m[2] ? { width: +m[1], height: +m[2] } : null
}

/** Shows the comment at once. Rejects with a message for the person when it could not be saved. */
export async function addComment(post: Pick<Post, "id" | "user_id">, me: Pick<Profile, "id" | "full_name" | "avatar_url">, text: string, parent: ThreadComment | null, photo?: CommentPhoto): Promise<void> {
  if (hasBlockedWords(text)) throw explain({ message: "blocked_words" }, "")
  const supabase = createClient()
  const key = `${post.id}:${parent?.id || ""}:${text}:${photo?.url || ""}`
  const id = unconfirmed.get(key) || crypto.randomUUID()
  unconfirmed.set(key, id)
  // Without reply support in the database a reply is a normal comment that names the person
  const body = toContent(basic && parent ? `${getUserHandle(parent.profiles)} ${text}` : text)
  const root = basic || !parent ? null : parent.root_id || parent.id
  place(post.id, complete({
    id, post_id: post.id, user_id: me.id, content: body, created_at: new Date().toISOString(),
    parent_id: root ? parent!.id : null, root_id: root, profiles: me as Profile, sending: true, photo,
  }))
  if (root) write(post.id, t => ({ expanded: { ...t.expanded, [root]: true } }))
  if (isFirstPost(post as Post)) markGreeted(post.id)
  announce({ postId: post.id, delta: 1 })

  let image_url: string | undefined
  if (photo) {
    try { image_url = await uploadPhoto(photo, me.id) } catch (err) {
      announce({ postId: post.id, delta: -take(post.id, id) })
      unconfirmed.delete(key)
      throw explain(err, "Couldn't send your photo. Check your connection and try again.")
    }
  }
  const row = { id, post_id: post.id, user_id: me.id, content: body, ...(root ? { parent_id: parent!.id } : {}), ...(image_url ? { image_url } : {}) }
  const { error } = await supabase.from("comments").insert(row)
  if (error && error.code !== "23505") {
    announce({ postId: post.id, delta: -take(post.id, id) })
    // The server answered, so nothing was saved: next time starts fresh
    if (error.code) unconfirmed.delete(key)
    throw explain(error, "Couldn't send your comment. Your text is kept, please try again.")
  }
  unconfirmed.delete(key)
  if (!basic) tell("comment", id)
  patch(post.id, id, c => ({ ...c, sending: false, image_url: image_url ?? null }))
  expireCache(`feed_${me.id}_`) // the Replies tab of your profile
  // People who already hear about this comment are not told a second time
  if (extractMentionHandles(body).length) {
    void notifyMentions(supabase, { text: body, actorId: me.id, postId: post.id, commentId: basic ? undefined : id, skipIds: [post.user_id, ...(parent && root ? [parent.user_id] : [])] })
  }
}

export async function editComment(c: ThreadComment, text: string): Promise<void> {
  const content = toContent(text)
  if (content === c.content) return
  if (hasBlockedWords(text)) throw explain({ message: "blocked_words" }, "")
  patch(c.post_id, c.id, x => ({ ...x, content, edited_at: new Date().toISOString() }))
  const { data, error } = await createClient().from("comments").update({ content }).eq("id", c.id).select("id")
  if (!error && data?.length) return
  patch(c.post_id, c.id, x => ({ ...x, content: c.content, edited_at: c.edited_at }))
  throw explain(error, "Couldn't save your edit. Please try again.")
}

export async function deleteComment(c: ThreadComment): Promise<void> {
  const before = read(c.post_id)
  // Files of yours that nobody can see any more: this comment's photo and those of your answers under it
  const under = Object.values(before.replies).flat()
  const lost = new Set([c.id])
  for (const r of under) if ((r.parent_id && lost.has(r.parent_id)) || r.root_id === c.id) lost.add(r.id)
  const files = [c, ...under.filter(r => lost.has(r.id) && r.id !== c.id)].filter(r => r.user_id === c.user_id && r.image_url).map(r => r.image_url)
  const gone = take(c.post_id, c.id)
  announce({ postId: c.post_id, delta: -gone })
  const supabase = createClient()
  const { data, error } = await supabase.from("comments").delete().eq("id", c.id).select("id")
  if (error || !data?.length) {
    // Someone may have deleted it a moment ago: then there is nothing to put back
    const { data: still, error: failed } = await supabase.from("comments").select("id").eq("id", c.id)
    if (failed || still?.length) {
      write(c.post_id, () => ({ top: before.top, replies: before.replies }))
      announce({ postId: c.post_id, delta: gone })
      throw explain(error, "Couldn't delete the comment. Please try again.")
    }
  }
  files.forEach(url => void removePicture(url))
  // Replies that were never loaded went with it: ask for the real number
  const { count } = await supabase.from("comments").select("id", { count: "exact", head: true }).eq("post_id", c.post_id)
  if (typeof count === "number" && count !== read(c.post_id).count) announce({ postId: c.post_id, count })
}

// Fast like/unlike taps are saved one after another and only the last one counts
const wantedLikes = new Map<string, boolean>()
const savingLikes = new Map<string, Promise<void>>()

export function setCommentLike(c: ThreadComment, uid: string, on: boolean, onError: (message: string) => void) {
  const show = (liked: boolean) => patch(c.post_id, c.id, x => (x.liked === liked ? x : { ...x, liked, likes_count: Math.max(0, x.likes_count + (liked ? 1 : -1)) }))
  show(on)
  wantedLikes.set(c.id, on)
  const run = (savingLikes.get(c.id) || Promise.resolve()).then(async () => {
    if (wantedLikes.get(c.id) !== on) return
    const table = createClient().from("comment_likes")
    const { error } = on
      ? await table.insert({ comment_id: c.id, user_id: uid })
      : await table.delete().match({ comment_id: c.id, user_id: uid })
    if (wantedLikes.get(c.id) !== on) return
    wantedLikes.delete(c.id)
    if (error && error.code !== "23505") {
      show(!on)
      onError(explain(error, "Couldn't save your like. Please try again.").message)
    }
  })
  savingLikes.set(c.id, run)
}

export async function reportComment(c: ThreadComment, uid: string, reason: string): Promise<void> {
  const row = basic ? { reason: `Comment ${c.id}: ${reason}` } : { comment_id: c.id, reason }
  const { error } = await createClient().from("reports").insert({ reporter_id: uid, reported_user_id: c.user_id, ...row })
  if (error && error.code !== "23505") throw explain(error, "Couldn't send your report. Please try again.") // 23505: already reported
}

// ---- Live updates from other people ----

const watched = new Map<string, { users: number; stop: () => void }>()

/** Keeps an open conversation up to date. Returns the function that stops it. */
export function watchThread(postId: string, uid: string) {
  const now = watched.get(postId)
  if (now) now.users++
  else {
    const supabase = createClient()
    const own = (c: { id?: string }) => !!c.id && !!find(read(postId), c.id)
    const channel = supabase
      .channel(`comments-${postId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "comments", filter: `post_id=eq.${postId}` }, async payload => {
        const row = payload.new as Row
        if (own(row) || row.user_id === uid) return
        const { data } = await supabase.from("comments").select(basic ? BASIC : full()).eq("id", row.id).maybeSingle()
        if (!data || read(postId).status !== "ready") return
        const c = complete(data as unknown as Row)
        // A reply far down a list that is not loaded yet only moves the numbers
        const root = c.root_id && read(postId).top.find(r => r.id === c.root_id)
        if (root && (read(postId).replies[root.id]?.length || 0) < root.replies_count) patch(postId, root.id, r => ({ ...r, replies_count: r.replies_count + 1 }))
        else if (c.root_id && !root) { /* its conversation is further down */ }
        else place(postId, c)
        // The feed listens to the same event and moves its own number
        write(postId, t => ({ count: t.count + 1 }))
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "comments", filter: `post_id=eq.${postId}` }, payload => {
        const row = payload.new as Row
        patch(postId, row.id, c => (c.sending ? c : {
          ...c, content: row.content, edited_at: row.edited_at ?? null,
          likes_count: wantedLikes.has(row.id) ? c.likes_count : row.likes_count ?? c.likes_count,
        }))
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "comments" }, payload => {
        const gone = take(postId, (payload.old as Row).id)
        if (gone) announce({ postId, delta: -gone })
      })
      .subscribe()
    watched.set(postId, { users: 1, stop: () => { void supabase.removeChannel(channel) } })
  }
  return () => {
    const w = watched.get(postId)
    if (!w || --w.users > 0) return
    watched.delete(postId)
    w.stop()
  }
}

// ---- Keeping the right comment in view ----

/** Brings the comment you are answering, or the one you just sent, into view if it is out of it */
export function reveal(root: ParentNode | null, commentId?: string) {
  root?.querySelector(commentId ? `[data-comment="${commentId}"]` : "[data-sending]")?.scrollIntoView({ block: "nearest", behavior: "smooth" })
}

// ---- The comments screen, mounted once in the app layout ----

export type OpenComments = { post: Post | string; replyTo?: ThreadComment; edit?: ThreadComment; write?: boolean; /** Words to start with, unless something was typed before */ say?: string; /** Coming back after a restart (lib/resume.ts): no keyboard */ back?: boolean }

/** Opens the conversation of a post (or of a post id) over whatever is on screen */
export function openComments(post: Post | string, options: Omit<OpenComments, "post"> = {}) {
  window.dispatchEvent(new CustomEvent<OpenComments>("trackr:comments", { detail: { post, ...options } }))
}
