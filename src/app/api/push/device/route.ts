import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { createClient } from "@/lib/supabase/server"
import { isPushService, lockDevice, pushKey } from "@/lib/push/server"

const Body = z.object({
  endpoint: z.string().max(1500).refine(isPushService),
  keys: z.object({ p256dh: z.string().regex(/^[\w-]{80,100}=*$/), auth: z.string().regex(/^[\w-]{16,40}=*$/) }),
})

/** Remembers this phone for the person who is signed in on it */
export async function POST(request: NextRequest) {
  if (!pushKey()) return NextResponse.json({ error: "off" }, { status: 503 })
  const parsed = Body.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 })
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  if (!data?.claims?.sub) return NextResponse.json({ error: "signed_out" }, { status: 401 })
  const { key, target, off } = lockDevice(parsed.data)
  const { error } = await supabase.rpc("save_push_device", { p_key: key, p_target: target, p_off: off })
  if (error) {
    // The database file for notifications has not been run yet
    const missing = /^(PGRST202|42883)$/.test(error.code)
    if (!missing) console.error("Phone not saved:", error.code, error.message)
    return NextResponse.json({ error: missing ? "off" : "failed" }, { status: missing ? 503 : 500 })
  }
  return NextResponse.json({ ok: true })
}
