import { NextResponse } from "next/server"
import { getPicksVersion } from "@/lib/opportunities/live"

export const dynamic = "force-dynamic"

/** A few bytes the open page asks for every 20 seconds; it loads the list again only when this changes. */
export async function GET() {
  const version = await getPicksVersion().catch(() => null)
  return NextResponse.json({ version }, {
    headers: { "Cache-Control": version ? "public, max-age=0, s-maxage=15, stale-while-revalidate=15" : "no-store" },
  })
}
