/**
 * The main timeline, for the browser (feed.tsx) and for the server, which sends the first posts together with the page.
 */
import type { SupabaseClient } from "@supabase/supabase-js"
import type { Post } from "@/lib/supabase/types"
import { NOBODY, POST_SELECT, postNumbers } from "@/lib/post-query"
import { fetchRepostInfo, mergeReposts, quoteIdOf, repostIdOf } from "@/lib/reposts"

/** The posts that came with the page, who is muted or blocked, and when that was (the server's clock) */
export type FirstPosts = { posts: Post[]; hidden: string[]; at: number }

/* eslint-disable @typescript-eslint/no-explicit-any -- rows as the database returns them */
/** Rows as the database returns them, made into what a list shows: originals of reposts, quoted posts and all numbers */
export async function shapePosts(supabase: SupabaseClient, data: any[], uid: string | null): Promise<Post[]> {
  // Build raw post map to resolve quotes and reposts
  const rawPostMap = new Map<string, any>()
  data.forEach((p: any) => rawPostMap.set(p.id, p))

  // Collect any missing referenced IDs (for quotes or pure reposts)
  const missingIds = new Set<string>()
  data.forEach((p: any) => {
    const quotedId = quoteIdOf(p)
    if (quotedId && !rawPostMap.has(quotedId)) {
      missingIds.add(quotedId)
    }

    const repostId = repostIdOf(p)
    if (repostId && !rawPostMap.has(repostId)) {
      missingIds.add(repostId)
    }
  })

  // Quoted/reposted originals and the repost numbers are independent: fetch them together
  const onScreenIds = [...data.map((p: any) => p.id), ...Array.from(missingIds)]

  const [missingResult, repostInfo] = await Promise.all([
    missingIds.size > 0
      ? supabase
          .from('posts')
          .select(POST_SELECT)
          .eq('mine.user_id', uid || NOBODY)
          .in('id', Array.from(missingIds))
          .then((r: any) => r, () => ({ data: null }))
      : Promise.resolve({ data: null }),
    fetchRepostInfo(supabase, onScreenIds, uid),
  ])

  if (missingResult?.data) {
    missingResult.data.forEach((mp: any) => rawPostMap.set(mp.id, mp))
  }
  const shares = (id: string) => {
    const i = repostInfo.get(id)
    return { reposts_count: i?.reposts || 0, quotes_count: i?.quotes || 0, user_has_reposted: !!i?.mine }
  }
  const quoted = (p: any) => {
    const id = quoteIdOf(p)
    return { quoted_post_id: id, quoted_post: id ? rawPostMap.get(id) || null : null }
  }

  const formattedPosts: Post[] = []

  for (const p of data) {
    const repostId = repostIdOf(p)

    // If pure repost timeline entry:
    if (repostId) {
      const original = rawPostMap.get(repostId)
      if (original) {
        formattedPosts.push({
          ...original,
          feed_item_id: `repost-${p.id}`,
          is_repost: true,
          reposted_by: p.profiles,
          reposted_at: p.created_at,
          ...postNumbers(original, uid),
          ...quoted(original),
          ...shares(original.id)
        })
      }
      continue
    }

    // Normal post or quote:
    formattedPosts.push({
      ...p,
      feed_item_id: p.id,
      ...quoted(p),
      ...postNumbers(p, uid),
      ...shares(p.id)
    })
  }

  // Deduplicate any accidental duplicate items in formattedPosts
  const seenItemKeys = new Set<string>()
  return formattedPosts.filter(p => {
    const key = p.feed_item_id || (p.is_repost ? `repost-${p.id}-${p.reposted_by?.id || ''}` : p.id)
    if (seenItemKeys.has(key)) return false
    seenItemKeys.add(key)
    return true
  })
}
/* eslint-enable @typescript-eslint/no-explicit-any */

const when = (p: Post) => Date.parse(p.reposted_at || p.created_at)

/** The newest posts of everyone, as "For You" shows them. Null when the database is slow or fails: the browser asks then. */
export async function firstPosts(supabase: SupabaseClient, uid: string, patience = 700): Promise<FirstPosts | null> {
  const load = async () => {
    const [{ data, error }, { data: hides }] = await Promise.all([
      supabase.from("posts").select(POST_SELECT).eq("mine.user_id", uid || NOBODY).order("created_at", { ascending: false }).limit(30),
      supabase.from("user_hides").select("hidden_id").eq("user_id", uid),
    ])
    if (error || !data?.length) return null
    const posts = (await shapePosts(supabase, data, uid)).sort((a, b) => when(b) - when(a))
    return { posts: mergeReposts(posts), hidden: (hides || []).map(h => h.hidden_id as string), at: Date.now() }
  }
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<null>(done => { timer = setTimeout(done, patience, null) })
  return Promise.race([load().catch(() => null), late]).finally(() => clearTimeout(timer))
}
