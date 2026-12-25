import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { getOpportunitiesByIds } from "@/lib/opportunities/queries"

export const dynamic = "force-dynamic"

const Body = z.object({ ids: z.array(z.string().min(1).max(120)).max(500) })

/** The listings behind saved ids. They come from the server's own copy of the public list: no database is asked. */
export async function POST(request: NextRequest) {
  const parsed = Body.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Invalid request payload" }, { status: 400 })
  try {
    return NextResponse.json(await getOpportunitiesByIds(parsed.data.ids), { headers: { "Cache-Control": "no-store" } })
  } catch (err) {
    console.error("Saved opportunities error:", err)
    return NextResponse.json({ error: "Failed to fetch opportunities" }, { status: 500 })
  }
}
