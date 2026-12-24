import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { createClient } from "@/lib/supabase/server"
import { checkRateLimit } from "@/lib/security/api-security"
import { pushKey, ring, type Device, type Note } from "@/lib/push/server"
import { extractCleanPlainText } from "@/lib/utils/text"

const Body = z.object({ kind: z.enum(["like", "comment", "follow", "message"]), id: z.uuid() })

type Person = { kind: string; post: string | null; text: string; others: number; devices: Device[] }
type Targets = { people: Person[]; actor: { id: string; name: string | null; avatar: string | null } }

const short = (text: string, max = 140) => {
  const t = extractCleanPlainText(text).replace(/\s+/g, " ").trim()
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t
}

/** The words on the phone. Never what a private message says: nobody but the two people can read those. */
function noteFor(p: Person, actor: Targets["actor"], ref: string): Note {
  const name = actor.name?.trim().slice(0, 60) || "Someone"
  const icon = actor.avatar && /^(https:\/\/|\/(?!\/))/.test(actor.avatar) && actor.avatar.length < 600 ? actor.avatar : undefined
  const post = p.post ? `/post/${p.post}` : "/notifications"
  const note = (title: string, body: string, url: string, tag: string): Note => ({ title, body, url, tag, icon })
  switch (p.kind) {
    case "like": return note(p.others > 0 ? `${name} and ${p.others} ${p.others === 1 ? "other" : "others"} liked your post` : `${name} liked your post`, short(p.text), post, `like-${p.post}`)
    case "follow": return note(`${name} followed you`, "Tap to see their profile", `/profile/${actor.id}`, `follow-${actor.id}`)
    case "message": return note(name, "Sent you a message", `/messages?userId=${actor.id}`, `message-${actor.id}`)
    case "reply": return note(`${name} replied to you`, short(p.text), post, `comment-${ref}`)
    case "mention": return note(`${name} mentioned you`, short(p.text), post, `comment-${ref}`)
    default: return note(`${name} commented on your post`, short(p.text), post, `comment-${ref}`)
  }
}

/**
 * "I just liked this / wrote this comment / followed them / sent this message": rings the phones it concerns.
 * One question to the database, which checks that it is true, who has a phone, and that they were not told a moment ago.
 */
export async function POST(request: NextRequest) {
  if (!pushKey()) return NextResponse.json({ off: true })
  const parsed = Body.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 })
  const supabase = await createClient()
  const { data: session } = await supabase.auth.getClaims()
  const uid = session?.claims?.sub
  if (!uid) return NextResponse.json({ error: "signed_out" }, { status: 401 })
  if (!checkRateLimit(`push:${uid}`, 60, 60_000).allowed) return NextResponse.json({ error: "slow_down" }, { status: 429 })

  const { kind, id } = parsed.data
  const { data, error } = await supabase.rpc("push_targets", { p_kind: kind, p_ref: id })
  if (error) {
    if (/^(PGRST202|42883)$/.test(error.code)) return NextResponse.json({ off: true })
    console.error("Who to notify:", error.code, error.message)
    return NextResponse.json({ error: "failed" }, { status: 500 })
  }
  const targets = data as Targets | null
  if (!targets) return NextResponse.json({ ok: true })
  await Promise.all(targets.people.flatMap(p => {
    const note = noteFor(p, targets.actor, id)
    return p.devices.map(async d => {
      const gone = await ring(d, note, kind === "message")
      if (gone) await supabase.rpc("drop_push_device", { p_key: d.key, p_word: gone.gone })
    })
  }))
  return NextResponse.json({ ok: true })
}
