import { createClient } from "@/lib/supabase/server"
import { notFound, redirect } from "next/navigation"
import { RightSidebar } from "@/components/layout/right-sidebar"
import { PostDetailClient } from "./post-detail-client"
import { getAuthenticatedUserAndProfile } from "@/lib/auth/get-user-profile"

export const dynamic = 'force-dynamic'

export default async function PostDetailPage({
  params
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const { user, profile } = await getAuthenticatedUserAndProfile()
  if (!user) redirect('/auth')

  const supabase = await createClient()

  // Fetch target post
  const { data: post, error } = await supabase
    .from('posts')
    .select(`
      *,
      profiles!posts_user_id_fkey(id, full_name, username, avatar_url, bio, college, consistency_score, streak),
      likes(user_id),
      comments(
        *,
        profiles(id, full_name, username, avatar_url, bio, college, consistency_score, streak)
      ),
      bookmarks(user_id)
    `)
    .eq('id', id)
    .maybeSingle()

  if (error || !post) {
    notFound()
  }

  // A repost has nothing of its own to show: open the post it points to
  const repostOf = post.tags?.find((t: string) => t.startsWith('repost:'))?.slice(7)
  if (repostOf) redirect(`/post/${repostOf}`)

  // The quoted post and the repost/quote numbers, at the same time
  const quotedPostId = post.quoted_post_id || post.tags?.find((t: string) => t.startsWith('quote:'))?.slice(6) || null
  const [quotedPost, shares] = await Promise.all([
    quotedPostId ? supabase
      .from('posts')
      .select(`
        *,
        profiles!posts_user_id_fkey(id, full_name, username, avatar_url, bio, college, consistency_score, streak)
      `)
      .eq('id', quotedPostId)
      .maybeSingle()
      .then(r => r.data) : null,
    supabase.from('posts').select('user_id, tags').overlaps('tags', [`repost:${post.id}`, `quote:${post.id}`]).limit(1000).then(r => r.data || []),
  ])
  const reposters = new Set(shares.filter(r => r.tags?.includes(`repost:${post.id}`)).map(r => r.user_id))

  return (
    <div className="flex h-full w-full overflow-hidden bg-white dark:bg-[#000000]">
      <main className="flex-1 min-w-0 max-w-[640px] xl:max-w-[690px] 2xl:max-w-[730px] h-full overflow-y-auto no-scrollbar border-r border-[#eff3f4] dark:border-[#2f3336] flex flex-col bg-white dark:bg-[#000000] shrink-0">
        <PostDetailClient 
          initialPost={{
            ...post,
            quoted_post: quotedPost,
            quoted_post_id: quotedPostId,
            user_has_liked: post.likes?.some((l: any) => l.user_id === user.id),
            user_has_bookmarked: post.bookmarks?.some((b: any) => b.user_id === user.id),
            reposts_count: reposters.size,
            quotes_count: shares.filter(r => r.tags?.includes(`quote:${post.id}`)).length,
            user_has_reposted: reposters.has(user.id),
            likes_count: post.likes?.length || 0,
            comments_count: post.comments?.length || 0,
            bookmarks_count: post.bookmarks?.length || 0
          }}
          currentUserId={user.id}
          currentUserProfile={profile}
        />
      </main>
      <div className="w-[360px] xl:w-[390px] 2xl:w-[410px] h-full overflow-y-auto no-scrollbar hidden lg:flex flex-col bg-white dark:bg-[#000000] shrink-0">
        <RightSidebar profile={profile} currentUserId={user.id} />
      </div>
    </div>
  )
}
