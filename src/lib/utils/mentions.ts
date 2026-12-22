/**
 * @mentions → notifications.
 *
 * A handle is either a username (matched case-insensitively: "@SamCPer" and "@samcper" are the same person)
 * or, for people who never picked a username, the handle the app shows for them, made from their name
 * (see getUserHandle). Both are resolved here so every way of tagging someone reaches them.
 */
import type { SupabaseClient } from "@supabase/supabase-js"
import { getUserHandle } from "@/lib/utils/user"

/** Handles mentioned in a post or comment (HTML or plain text), lowercased and without duplicates */
export function extractMentionHandles(text: string): string[] {
  const plain = text
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/```[\s\S]*?```/g, " ") // never inside code snippets
  const found = new Set<string>()
  // not after a letter/digit/dot, so emails like a@b.com don't count
  for (const m of plain.matchAll(/(^|[^a-zA-Z0-9_.])@([a-zA-Z0-9_]{2,30})/g)) {
    found.add(m[2].toLowerCase())
  }
  return Array.from(found).slice(0, 20)
}

const escapeLike = (s: string) => s.replace(/[\\%_]/g, c => `\\${c}`)

/** Profile ids for the given handles */
export async function resolveMentionIds(supabase: SupabaseClient, handles: string[]): Promise<string[]> {
  if (handles.length === 0) return []
  const ids = new Set<string>()
  const unresolved = new Set(handles)

  // 1. Usernames, ignoring case
  const { data: byUsername } = await supabase
    .from("profiles")
    .select("id, username")
    .or(handles.map(h => `username.ilike.${escapeLike(h)}`).join(","))
    .limit(50)
  for (const p of (byUsername || []) as { id: string; username: string | null }[]) {
    const u = (p.username || "").toLowerCase()
    if (unresolved.has(u)) {
      ids.add(p.id)
      unresolved.delete(u)
    }
  }

  // 2. Name-based handles of people without a username ("@rahul_sharma" → "Rahul Sharma")
  for (const h of unresolved) {
    const words = h.split("_").filter(Boolean)
    if (words.length === 0) continue
    const { data } = await supabase
      .from("profiles")
      .select("id, full_name, username")
      .ilike("full_name", `%${words.map(escapeLike).join("%")}%`)
      .limit(20)
    for (const p of (data || []) as { id: string; full_name: string | null; username: string | null }[]) {
      if (!p.username && getUserHandle(p.full_name).slice(1) === h) ids.add(p.id)
    }
  }

  return Array.from(ids)
}

/**
 * Sends a "mention" notification to everyone tagged in `text` (plus any ids the composer already knows),
 * never to the author themself. Failures are logged, never thrown: posting must not fail because of this.
 */
export async function notifyMentions(
  supabase: SupabaseClient,
  { text, actorId, postId, knownIds = [], commentId, skipIds = [] }: { text: string; actorId: string; postId: string; knownIds?: string[]; commentId?: string; skipIds?: string[] }
): Promise<number> {
  try {
    const ids = new Set<string>(knownIds)
    for (const id of await resolveMentionIds(supabase, extractMentionHandles(text))) ids.add(id)
    ids.delete(actorId)
    skipIds.forEach(id => ids.delete(id))
    if (ids.size === 0) return 0
    const rows = Array.from(ids).map(user_id => ({ user_id, actor_id: actorId, type: "mention", post_id: postId, is_read: false, ...(commentId ? { comment_id: commentId } : {}) }))
    const { error } = await supabase.from("notifications").insert(rows)
    if (error) {
      console.warn("Could not send mention notifications:", error.message)
      return 0
    }
    return rows.length
  } catch (err) {
    console.warn("Mention notifications failed:", err)
    return 0
  }
}
