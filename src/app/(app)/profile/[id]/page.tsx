import { escapeLike, searchText } from "@/lib/utils/search"
import { getAuthenticatedUserAndProfile } from "@/lib/auth/get-user-profile"
import { createClient } from "@/lib/supabase/server"
import { notFound } from "next/navigation"
import { ProfileDashboard } from "@/components/profile/profile-dashboard"

export const dynamic = 'force-dynamic'

export default async function ProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = await params
  const supabase = await createClient()
  
  // Same request-cached session the layout already resolved
  const { user } = await getAuthenticatedUserAndProfile()

  // Fetch the profile by UUID or handle/name
  const rawId = decodeURIComponent(resolvedParams.id).trim()
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawId)

  let profile = null
  if (isUuid) {
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', rawId)
      .maybeSingle()
    profile = data
  } else {
    const cleanHandle = rawId.replace(/^@/, '')
    // 1. Prioritize exact username match (e.g. /profile/samCPer or /profile/rohit)
    const { data: userByHandle } = await supabase
      .from('profiles')
      .select('*')
      .ilike('username', escapeLike(cleanHandle))
      .limit(1)
      .maybeSingle()

    if (userByHandle) {
      profile = userByHandle
    } else {
      // 2. Fallback to full_name search
      const cleanSearch = searchText(cleanHandle)
      const { data: userByName } = await supabase
        .from('profiles')
        .select('*')
        .ilike('full_name', `%${cleanSearch}%`)
        .limit(1)
        .maybeSingle()
      profile = userByName
    }
  }

  if (!profile) {
    notFound()
  }

  profile = {
    ...profile,
    website: profile.website || (user?.id === profile.id ? user?.user_metadata?.website || user?.user_metadata?.link : null),
    username: profile.username || (user?.id === profile.id ? user?.user_metadata?.username : null)
  }

  const [postsCountRes, followersRes, followingRes, problemSolvedRes, isFollowingRes] = await Promise.all([
    supabase
      .from('posts')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', profile.id),
    supabase
      .from('follows')
      .select('*', { count: 'exact', head: true })
      .eq('following_id', profile.id),
    supabase
      .from('follows')
      .select('*', { count: 'exact', head: true })
      .eq('follower_id', profile.id),
    supabase
      .from('posts')
      .select('id')
      .eq('user_id', profile.id)
      .or('content.ilike.%dsa%,content.ilike.%algorithm%')
      .limit(1),
    user && user.id !== profile.id
      ? supabase.from('follows').select('following_id').match({ follower_id: user.id, following_id: profile.id }).limit(1)
      : null
  ])

  return (
    <ProfileDashboard 
      profile={profile}
      postsCount={postsCountRes.count || 0}
      hasProblemSolved={(problemSolvedRes.data && problemSolvedRes.data.length > 0) || false}
      followersCount={followersRes.count || 0}
      followingCount={followingRes.count || 0}
      isCurrentUser={user?.id === profile.id}
      currentUserId={user?.id || ''}
      isFollowing={(isFollowingRes?.data?.length ?? 0) > 0}
    />
  )
}
