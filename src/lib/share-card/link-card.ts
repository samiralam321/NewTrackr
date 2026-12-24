import { createClient } from "@/lib/supabase/client"
import { getBadgeLevel } from "@/lib/utils/streak"
import type { CardView } from "./scene"
import { linkCardFile, linkCardKey, type CardProfile } from "./profile"

/**
 * The picture chats show under a pasted profile link. Chat apps fetch it from the web, so it can't be drawn at that
 * moment on somebody's phone: the owner's device draws it here and stores one small file, only when their profile
 * looks different from last time. The server never draws anything.
 */
const NOTE = "trackr-link-card:"

export const toBlob = (canvas: HTMLCanvasElement, type: "image/png" | "image/jpeg", quality?: number) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error("no picture"))), type, quality))

const read = (id: string) => { try { return localStorage.getItem(NOTE + id) } catch { return null } }

/** This person shared before, and has changed their profile since */
export const linkCardIsOld = (p: CardProfile) => {
  const kept = read(p.id)
  return !!kept && kept !== linkCardKey(p, getBadgeLevel(p.consistency_score, p))
}

export async function saveLinkCard(profile: CardProfile, view: Pick<CardView, "linkPicture">) {
  const key = linkCardKey(profile, getBadgeLevel(profile.consistency_score, profile))
  if (read(profile.id) === key) return
  const file = await toBlob(await view.linkPicture(profile), "image/jpeg", 0.86)
  const { error } = await createClient().storage.from("avatars")
    .upload(linkCardFile(profile.id), file, { contentType: "image/jpeg", cacheControl: "3600", upsert: true })
  if (error) throw error
  const res = await fetch("/api/share-card", { method: "POST" })
  if (!res.ok) throw new Error("not refreshed")
  try { localStorage.setItem(NOTE + profile.id, key) } catch {}
}
