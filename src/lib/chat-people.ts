'use client'

/**
 * Who the "New message" screen shows: ten people at most, never a list of everyone on Trackr. First the ones you talk
 * to and follow, then active students of your own college, then the most active ones. Anyone else is found by typing
 * their name. The answer is kept on this device for a few hours, so opening the screen again asks the database nothing.
 */

import { blockedUsers } from "@/lib/post-actions"
import { createClient } from "@/lib/supabase/client"

export type ChatPerson = {
  id: string
  full_name: string
  avatar_url: string
  username?: string | null
  college?: string
  consistency_score?: number
  last_post_date?: string | null
  badge_level?: number
}
export type PeopleGroup = { title: string; people: ChatPerson[] }

/** The most people on the screen before you type */
export const MOST = 10
/** Of those, how many can be chats you already have */
const RECENT = 4
const KEEP = 6 * 60 * 60_000
const FIELDS = "id, full_name, username, avatar_url, college, consistency_score, last_post_date"

type Suggested = { at: number; college: string; following: ChatPerson[]; nearby: ChatPerson[]; active: ChatPerson[] }
const NOBODY: Suggested = { at: 0, college: "", following: [], nearby: [], active: [] }
const key = (viewer: string) => `trackr_chat_people_${viewer}`

export function keptPeople(viewer?: string): Suggested {
  if (!viewer) return NOBODY
  try { return { ...NOBODY, ...JSON.parse(localStorage.getItem(key(viewer)) || "{}") } } catch { return NOBODY }
}

let asking: Promise<Suggested> | null = null

/** Up to three small questions, each for ten people at most, and only when the kept answer is old */
export function loadPeople(viewer: string, college = ""): Promise<Suggested> {
  const kept = keptPeople(viewer)
  if (kept.at && Date.now() - kept.at < KEEP && kept.college === college) return Promise.resolve(kept)
  asking ??= (async () => {
    const supabase = createClient()
    const students = () => supabase.from("profiles").select(FIELDS).neq("id", viewer).not("last_post_date", "is", null)
      .order("last_post_date", { ascending: false }).order("consistency_score", { ascending: false }).limit(MOST)
    const [follows, near] = await Promise.all([
      supabase.from("follows").select(`person:profiles!following_id(${FIELDS})`).eq("follower_id", viewer).order("created_at", { ascending: false }).limit(MOST),
      college ? students().eq("college", college) : null,
    ])
    if (follows.error) return kept
    const following = (follows.data as unknown as { person: ChatPerson | null }[]).flatMap(r => (r.person ? [r.person] : []))
    const nearby = (near?.data ?? []) as ChatPerson[]
    const enough = new Set([...following, ...nearby].map(p => p.id)).size >= MOST
    const active = enough ? [] : ((await students()).data ?? []) as ChatPerson[]
    const fresh = { at: Date.now(), college, following, nearby, active }
    try { localStorage.setItem(key(viewer), JSON.stringify(fresh)) } catch {}
    return fresh
  })().finally(() => { asking = null })
  return asking
}

/** The ten, in groups. `recent`: people with a chat, latest first. */
export function pickPeople(viewer: string | undefined, recent: ChatPerson[], from: Suggested): PeopleGroup[] {
  const seen = new Set<string>([viewer ?? "", ...blockedUsers(viewer ?? "")])
  let left = MOST
  const take = (people: ChatPerson[], most = left) => {
    const some = people.filter(p => p.full_name && !seen.has(p.id)).slice(0, Math.min(most, left))
    some.forEach(p => seen.add(p.id))
    left -= some.length
    return some
  }
  const chats = take(recent, RECENT)
  const following = take(from.following)
  const nearby = take(from.nearby)
  const active = take(from.active)
  chats.push(...take(recent))
  return [
    { title: "Recent chats", people: chats },
    { title: "People you follow", people: following },
    { title: "Active at your college", people: nearby },
    { title: "Active on Trackr", people: active },
  ].filter(g => g.people.length)
}

/** Letters, digits and what names are written with; anything else would be read as part of the request */
export const tidyName = (text: string) => text.replace(/^\s*@/, "").replace(/[^\p{L}\p{M}\p{N} ._'-]/gu, " ").replace(/\s+/g, " ").trim().toLowerCase()

/** How well someone fits: the start of the name, of the username, of another word, then anywhere. 9: not at all. */
export function nameRank(p: ChatPerson, q: string): number {
  const name = (p.full_name || "").toLowerCase()
  const user = (p.username || "").toLowerCase()
  if (name.startsWith(q)) return 0
  if (user.startsWith(q)) return 1
  if (name.includes(` ${q}`)) return 2
  return name.includes(q) || user.includes(q) ? 3 : 9
}

const answers = new Map<string, ChatPerson[]>()

/** Students by name or username, ten at most. One letter would match half of Trackr, so it takes two. */
export async function searchPeople(q: string, viewer?: string): Promise<ChatPerson[] | null> {
  if (q.length < 2) return []
  const known = answers.get(q)
  if (known) return known
  const { data, error } = await createClient().from("profiles").select(FIELDS)
    .or(["full_name", "username"].map(f => `${f}.ilike."%${q}%"`).join(","))
    .order("last_post_date", { ascending: false, nullsFirst: false }).limit(MOST)
  if (error) return null
  const people = (data as ChatPerson[]).filter(p => p.id !== viewer && nameRank(p, q) < 9)
  if (answers.size > 60) answers.clear()
  answers.set(q, people)
  return people
}
