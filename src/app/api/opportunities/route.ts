import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { getOpportunities } from "@/lib/opportunities/queries"

export const dynamic = "force-dynamic"

// Values must match OpportunityCategory / OpportunityMode and the feed's filters
const QuerySchema = z.object({
  search: z.string().max(100).default(""),
  category: z
    .enum(["All", "Hackathons", "Internships", "Scholarships", "Coding Competitions", "Fellowships", "Research", "Open Source", "Student Programs", "Jobs"])
    .default("All"),
  mode: z.enum(["All", "Online", "Offline", "Hybrid"]).default("All"),
  location: z.enum(["All", "India", "International", "Remote"]).default("All"),
  isPaidOnly: z.boolean().default(false),
  closingSoonOnly: z.boolean().default(false),
  sort: z.enum(["latest", "closing-soon", "most-relevant"]).default("most-relevant"),
  page: z.number().int().min(1).max(200).default(1),
  limit: z.number().int().min(1).max(50).default(20),
})

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams
  const parsed = QuerySchema.safeParse({
    search: (sp.get("q") || sp.get("search") || "").trim(),
    category: sp.get("category") || undefined,
    mode: sp.get("mode") || undefined,
    location: sp.get("location") || undefined,
    isPaidOnly: sp.get("paid") === "true",
    closingSoonOnly: sp.get("closingSoon") === "true",
    sort: sp.get("sort") || undefined,
    page: Number(sp.get("page") || 1),
    limit: Number(sp.get("limit") || 20),
  })
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid filters", issues: parsed.error.issues.map(i => i.path.join(".")) }, { status: 400 })
  }

  try {
    const result = await getOpportunities(parsed.data)
    return NextResponse.json(result, {
      headers: { "Cache-Control": "public, max-age=0, s-maxage=600, stale-while-revalidate=1800" },
    })
  } catch (err) {
    console.error("Opportunities API error:", err)
    return NextResponse.json({ error: "Failed to fetch opportunities" }, { status: 500 })
  }
}
