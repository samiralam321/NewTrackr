import { NextRequest, NextResponse } from "next/server"
import { searchColleges } from "@/lib/colleges/search"

export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") || "").slice(0, 80)
  try {
    const results = await searchColleges(q)
    return NextResponse.json({ results }, { headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" } })
  } catch (err) {
    console.error("College search failed:", err)
    return NextResponse.json({ results: [] }, { status: 500 })
  }
}
