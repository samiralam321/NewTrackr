import crypto from "crypto"
import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { z } from "zod"

export const dynamic = "force-dynamic"

const StartSchema = z.object({
  challengeDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
})

function getSigningSecret(): string | null {
  return (
    process.env.ADMIN_SECRET_KEY ||
    process.env.CRON_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    null
  )
}

function isMissingFunction(err: { code?: string } | null): boolean {
  return !!err && (err.code === "PGRST202" || err.code === "42883")
}

function signArenaStartPayload(payload: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(payload).digest("hex")
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await req.json().catch(() => null)
    const parsed = StartSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid challengeDate" }, { status: 400 })
    }

    // Preferred: the database records the start time (cannot be forged by the client)
    const { error: rpcError } = await supabase.rpc("start_arena_attempt", {
      p_date: parsed.data.challengeDate,
    })
    if (!rpcError) {
      return NextResponse.json({ success: true })
    }
    if (!isMissingFunction(rpcError)) {
      return NextResponse.json({ error: "Challenge is not open" }, { status: 400 })
    }

    // Legacy fallback: signed cookie timer
    const response = NextResponse.json({ success: true })
    const secret = getSigningSecret()

    if (secret) {
      const payload = JSON.stringify({
        uid: user.id,
        date: parsed.data.challengeDate,
        startedAt: Date.now(),
      })
      const encoded = Buffer.from(payload, "utf8").toString("base64url")
      const sig = signArenaStartPayload(encoded, secret)

      response.cookies.set("trackr_arena_start", `${encoded}.${sig}`, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 30, // 30 minutes
      })
    }

    return response
  } catch (err) {
    console.error("Error starting arena challenge:", err)
    return NextResponse.json({ error: "Failed to start challenge" }, { status: 500 })
  }
}
