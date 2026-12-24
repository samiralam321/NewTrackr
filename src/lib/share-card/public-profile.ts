import { cache } from "react"
import { createClient } from "@supabase/supabase-js"
import { escapeLike } from "@/lib/utils/search"
import { linkCardFile, LINK_CARD } from "./profile"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** What anyone may see of a person without an account. Asked for at most once an hour per person (app/u/[username]). */
export const getPublicProfile = cache(async (param: string) => {
  const who = decodeURIComponent(param).trim().replace(/^@/, "")
  if (!UUID.test(who) && !/^\w{1,40}$/.test(who)) return null
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } })
  const find = supabase.from("profiles").select("id, full_name, username, avatar_url, bio, college, website, banner, consistency_score, last_post_date")
  const { data: profile, error } = await (UUID.test(who) ? find.eq("id", who) : find.ilike("username", escapeLike(who))).limit(1).maybeSingle()
  // Not "nobody has this name": the page made last time stays
  if (error) throw new Error(`Profile could not be loaded: ${error.message}`)
  if (!profile) return null
  const count = (table: "posts" | "follows", column: string) =>
    supabase.from(table).select("*", { count: "exact", head: true }).eq(column, profile.id).then(r => r.count || 0)
  const [posts, followers, following, image] = await Promise.all([
    count("posts", "user_id"), count("follows", "following_id"), count("follows", "follower_id"), previewImage(profile),
  ])
  return { profile, posts, followers, following, image }
})

type Image = { url: string; width?: number; height?: number; type?: string }

/** The card the owner's device drew, or, before they shared for the first time, their photo */
async function previewImage(p: { id: string; avatar_url: string | null }): Promise<Image> {
  const card = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/avatars/${linkCardFile(p.id)}`
  try {
    const res = await fetch(`${card}?now=${Date.now()}`, { method: "HEAD", next: { revalidate: 3600 }, signal: AbortSignal.timeout(4000) })
    // Chats keep a picture under its address: a new card gets a new one
    if (res.ok) return { url: `${card}?v=${Date.parse(res.headers.get("last-modified") || "") || 1}`, ...LINK_CARD, type: "image/jpeg" }
  } catch {}
  const photo = p.avatar_url
  const drawn = photo?.match(/^\/avatars\/(?:still\/)?([a-z]+)\.svg/)
  if (drawn) return { url: `/avatars/link/${drawn[1]}.jpg`, ...LINK_CARD, type: "image/jpeg" }
  if (photo?.includes("/storage/v1/object/public/") && !/\.(gif|svg)$/i.test(photo)) return { url: `/_next/image?url=${encodeURIComponent(photo)}&w=1080&q=75` }
  if (photo?.startsWith("https://api.dicebear.com/")) return { url: photo.replace("/svg?", "/png?") }
  if (photo?.startsWith("https://")) return { url: photo.replace(/=s\d+-c$/, "=s512-c") }
  return { url: "/avatars/link/grape.jpg", ...LINK_CARD, type: "image/jpeg" }
}
