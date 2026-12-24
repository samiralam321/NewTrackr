import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()
    // From the signed session itself: no extra trip to the sign-in service
    const { data, error: authError } = await supabase.auth.getClaims()
    const user = data?.claims?.sub ? { id: data.claims.sub } : null

    if (authError || !user) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      )
    }

    const body = await req.json().catch(() => ({}))
    const all = body?.all === true
    // The Notifications screen was open: everything up to this moment has been seen
    const until = typeof body?.until === 'string' && !Number.isNaN(Date.parse(body.until)) ? body.until as string : null
    const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    const notificationIds: string[] = Array.isArray(body?.notificationIds)
      ? body.notificationIds.filter((id: unknown) => typeof id === 'string' && uuidRe.test(id)).slice(0, 500)
      : []

    if (until) {
      const { error } = await supabase
        .from('notifications')
        .update({ is_read: true })
        .eq('user_id', user.id)
        .eq('is_read', false)
        .lte('created_at', until)

      if (error) throw error
    } else if (all) {
      const { error } = await supabase
        .from('notifications')
        .update({ is_read: true })
        .eq('user_id', user.id)
        .eq('is_read', false)

      if (error) throw error
    } else if (notificationIds.length > 0) {
      const { error } = await supabase
        .from('notifications')
        .update({ is_read: true })
        .eq('user_id', user.id)
        .in('id', notificationIds)

      if (error) throw error
    }

    return NextResponse.json({ success: true })
  } catch (err: any) {
    console.error('Error marking notifications as read:', err)
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    )
  }
}
