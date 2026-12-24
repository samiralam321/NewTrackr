import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { z } from "zod"

export const dynamic = 'force-dynamic'

const BookmarkRequestSchema = z.object({
  opportunityId: z.string().min(1).max(120),
  action: z.enum(['add', 'remove']).default('add')
})

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    let user = null
    try {
      const { data } = await supabase.auth.getUser()
      user = data?.user || null
    } catch {
      user = null
    }

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await request.json().catch(() => null)
    const parsed = BookmarkRequestSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request payload" }, { status: 400 })
    }

    const { opportunityId, action } = parsed.data

    const table = supabase.from('opportunity_bookmarks')
    const { error } = action === 'remove'
      ? await table.delete().eq('user_id', user.id).eq('opportunity_id', opportunityId)
      : await table.insert({ user_id: user.id, opportunity_id: opportunityId })

    // 23505: it was saved already. Anything else was not stored: the device keeps its own copy
    if (error && error.code !== '23505') {
      return NextResponse.json({ error: "Not stored in the account" }, { status: 503 })
    }

    return NextResponse.json({ success: true, opportunityId, action })
  } catch (err: any) {
    console.error("Bookmark API error:", err)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

export async function GET() {
  try {
    const supabase = await createClient()
    let user = null
    try {
      const { data } = await supabase.auth.getUser()
      user = data?.user || null
    } catch {
      user = null
    }

    if (!user) {
      return NextResponse.json({ bookmarkedIds: [] })
    }

    try {
      const { data, error } = await supabase
        .from('opportunity_bookmarks')
        .select('opportunity_id')
        .eq('user_id', user.id)
        .limit(200)

      // No answer is not the same as nothing saved: the app then keeps what the device has
      if (error) return NextResponse.json({ bookmarkedIds: null })
      const ids = data?.map((b: any) => b.opportunity_id) || []
      return NextResponse.json({ bookmarkedIds: ids })
    } catch {
      return NextResponse.json({ bookmarkedIds: null })
    }
  } catch {
    return NextResponse.json({ bookmarkedIds: null })
  }
}
