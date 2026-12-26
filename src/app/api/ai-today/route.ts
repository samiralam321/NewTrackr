import { NextResponse } from "next/server"
import { getAiToday } from "@/lib/ai-today"

export const dynamic = "force-dynamic"
export const maxDuration = 60

/** The day's AI stories. The same for everyone, so nearly every request is answered by the CDN. */
export async function GET() {
  const news = await getAiToday()
  return NextResponse.json(news, {
    headers: { "Cache-Control": news.today ? "public, max-age=0, s-maxage=300, stale-while-revalidate=3600" : "public, max-age=0, s-maxage=20" },
  })
}
