import { cleanUsername, getUserHandle } from "@/lib/utils/user"

/** What the card is made of. Everything comes from the person's own profile. */
export type CardProfile = {
  id: string
  full_name?: string | null
  username?: string | null
  avatar_url?: string | null
  bio?: string | null
  college?: string | null
  banner?: string | null
  consistency_score?: number | null
  last_post_date?: string | null
}
export type CardNumbers = { posts: number; followers: number; streak: number }

export const SHARE_TEXT = "Check out my profile on Trackr!"
export const LINK_CARD = { width: 1200, height: 630 }

export const profilePath = (p: Pick<CardProfile, "id" | "username">) => `/profile/${cleanUsername(p.username || "") || p.id}`
export const cardName = (p: Pick<CardProfile, "full_name">) => p.full_name?.trim() || "Student"
export const cardFileName = (p: CardProfile, extension: "png" | "jpg") =>
  `${getUserHandle(p.full_name, p.username).slice(1).toLowerCase()}-trackr-profile.${extension}`

/** Where the link's preview picture is kept: one small file per person, replaced when their profile changes */
export const linkCardFile = (id: string) => `${id}-share.jpg`

/** Changes when something the preview picture shows has changed. Raise the number when the design changes. */
export const linkCardKey = (p: CardProfile, tick: number) =>
  JSON.stringify([1, p.full_name, p.username, p.avatar_url, p.bio, p.college, p.banner, tick])
