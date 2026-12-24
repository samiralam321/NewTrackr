import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { 
  aggregateNotificationsFromRaw, 
  NotificationActor, 
  PostSnippet 
} from '@/lib/notifications/notifications-service'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    const supabase = await createClient()
    // Verify the session locally from the JWT (no extra round trip to Supabase Auth)
    const { data: claimsData, error: authError } = await supabase.auth.getClaims()
    const user = claimsData?.claims?.sub ? { id: claimsData.claims.sub as string } : null

    if (authError || !user) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      )
    }

    // Taken before reading: whatever arrives later is not part of this answer
    const asOf = new Date().toISOString()

    // 1. Fetch raw notifications for the authenticated user (strictly excluding self-actions)
    const { data: rawNotifs, error: notifsError } = await supabase
      .from('notifications')
      .select(`
        id,
        user_id,
        actor_id,
        type,
        post_id,
        is_read,
        created_at,
        actor:profiles!notifications_actor_id_fkey(id, full_name, username, avatar_url, consistency_score, last_post_date)
      `)
      .eq('user_id', user.id)
      .neq('actor_id', user.id)
      .order('created_at', { ascending: false })
      .limit(100)

    if (notifsError) {
      console.error('Error fetching notifications:', notifsError)
      return NextResponse.json(
        { success: false, error: 'Failed to fetch notifications' },
        { status: 500 }
      )
    }

    if (!rawNotifs || rawNotifs.length === 0) {
      return NextResponse.json({
        success: true,
        data: [],
        unreadCount: 0,
        asOf,
        userId: user.id
      })
    }

    // 2-4. Post previews, current likers and followers, fetched in parallel
    const postIds = Array.from(new Set(rawNotifs.map(n => n.post_id).filter(Boolean))) as string[]
    const likePostIds = Array.from(
      new Set(rawNotifs.filter(n => n.type === 'like' && n.post_id).map(n => n.post_id!))
    )
    const hasFollows = rawNotifs.some(n => n.type === 'follow')

    const [postsRes, likesRes, followsRes] = await Promise.all([
      postIds.length > 0
        ? supabase.from('posts').select('id, content, image_url, user_id').in('id', postIds)
        : Promise.resolve({ data: null }),
      likePostIds.length > 0
        ? supabase
            .from('likes')
            .select(`
              post_id,
              user_id,
              created_at,
              profile:profiles!likes_user_id_fkey(id, full_name, username, avatar_url, consistency_score, last_post_date)
            `)
            .in('post_id', likePostIds)
            .neq('user_id', user.id)
            .order('created_at', { ascending: false })
            .limit(500)
        : Promise.resolve({ data: null }),
      hasFollows
        ? supabase
            .from('follows')
            .select(`
              follower_id,
              created_at,
              profile:profiles!follows_follower_id_fkey(id, full_name, username, avatar_url, consistency_score, last_post_date)
            `)
            .eq('following_id', user.id)
            .neq('follower_id', user.id)
            .order('created_at', { ascending: false })
            .limit(30)
        : Promise.resolve({ data: null }),
    ])

    const postMap = new Map<string, PostSnippet>()
    ;(postsRes.data as PostSnippet[] | null)?.forEach(p => postMap.set(p.id, p))

    const activeLikesMap: Record<string, NotificationActor[]> = {}
    ;(likesRes.data as any[] | null)?.forEach((l: any) => {
      if (!activeLikesMap[l.post_id]) activeLikesMap[l.post_id] = []
      activeLikesMap[l.post_id].push({
        id: l.user_id,
        full_name: l.profile?.full_name || 'Someone',
        username: l.profile?.username || null,
        avatar_url: l.profile?.avatar_url || null,
        consistency_score: l.profile?.consistency_score || 0,
        last_post_date: l.profile?.last_post_date || null
      })
    })

    const activeFollowers: NotificationActor[] = ((followsRes.data as any[] | null) || []).map((f: any) => ({
      id: f.follower_id,
      full_name: f.profile?.full_name || 'Someone',
      username: f.profile?.username || null,
      avatar_url: f.profile?.avatar_url || null,
      consistency_score: f.profile?.consistency_score || 0,
      last_post_date: f.profile?.last_post_date || null
    }))

    // 5. Aggregate into Twitter/X-style grouped notifications
    const grouped = aggregateNotificationsFromRaw(
      rawNotifs,
      postMap,
      activeLikesMap,
      activeFollowers
    )

    const unreadCount = grouped.filter(g => !g.is_read).length

    return NextResponse.json({
      success: true,
      data: grouped,
      unreadCount,
      asOf,
      userId: user.id
    })
  } catch (error: any) {
    console.error('Unexpected error in GET /api/notifications:', error)
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    )
  }
}
