import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { z } from "zod"

export const dynamic = 'force-dynamic'

const Id = z.string().min(1).max(120)
const BookmarkRequestSchema = z.object({
  add: z.array(Id).max(200).default([]),
  remove: z.array(Id).max(200).default([]),
  // What the app sent before lists; pages that are still open use it
  opportunityId: Id.optional(),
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

    const { add, remove, opportunityId, action } = parsed.data
    if (opportunityId) (action === 'add' ? add : remove).push(opportunityId)

    const userId = user.id
    const [removed, added] = await Promise.all([
      remove.length
        ? supabase.from('opportunity_bookmarks').delete().eq('user_id', userId).in('opportunity_id', remove)
        : null,
      add.length
        ? supabase.from('opportunity_bookmarks').upsert(
            [...new Set(add)].map(id => ({ user_id: userId, opportunity_id: id })),
            { onConflict: 'user_id,opportunity_id', ignoreDuplicates: true }
          )
        : null,
    ])

    // Not stored: the device keeps its own copy and sends it again later
    if (removed?.error || added?.error) {
      return NextResponse.json({ error: "Not stored in the account" }, { status: 503 })
    }

    return NextResponse.json({ success: true })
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
      return NextResponse.json({ bookmarkedIds: null })
    }

    try {
      const { data, error } = await supabase
        .from('opportunity_bookmarks')
        .select('opportunity_id')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(500)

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
