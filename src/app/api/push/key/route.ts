import { NextResponse } from "next/server"
import { pushKey } from "@/lib/push/server"

export const dynamic = "force-dynamic"

/** The public key phones subscribe with. Null while notifications are not set up on this server. */
export function GET() {
  const key = pushKey()
  return NextResponse.json({ key }, { headers: { "Cache-Control": key ? "public, max-age=3600, s-maxage=3600" : "no-store" } })
}
