"use client"

import { ProfileBanner } from "@/components/profile/profile-banners"
import { TickCard } from "@/components/streak/tick-progress"
import { startTransition, useEffect, useMemo, useRef, useState } from "react"
import { Flame, Star, BookOpen, Share2, Puzzle, Trophy, Calendar, FileText, MessageCircle, ArrowLeft, Link2, GraduationCap } from "lucide-react"
import { PullToRefresh } from "@/components/dashboard/feed-refresh"
import { FeedListSkeleton } from "@/components/dashboard/dashboard-skeleton"
import { SwipePager } from "@/components/ui/swipe-pager"
import { TabBar } from "@/components/ui/tab-bar"
import { TimelineLayout } from "@/components/layout/timeline-layout"
import { EditProfileDialog } from "@/components/profile/edit-profile-dialog"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { FollowButton } from "@/components/profile/follow-button"
import { Feed } from "@/components/dashboard/feed"
import { FollowListDialog } from "@/components/profile/follow-list-dialog"
import { ProfileMenu } from "@/components/profile/profile-menu"
import { createClient } from "@/lib/supabase/client"
import { usePresence } from "@/components/providers/presence-provider"
import { VerifiedBadge } from "@/components/ui/verified-badge"
import { getBadgeLevel, liveStreak, mergeStreak } from "@/lib/utils/streak"
import { getCacheEntry, setCacheEntry } from "@/lib/cache/client-cache"
import { getUserHandle } from "@/lib/utils/user"

const TABS = [
  { id: 'posts', label: 'Posts' },
  { id: 'replies', label: 'Replies' },
  { id: 'highlights', label: 'Highlights' },
  { id: 'likes', label: 'Likes' },
] as const

export function ProfileDashboard({ 
  profile, 
  posts, 
  postsCount,
  hasProblemSolved,
  followersCount, 
  followingCount, 
  isCurrentUser,
  currentUserId,
  isFollowing = false
}: { 
  profile: any, 
  posts?: any[], 
  postsCount?: number,
  hasProblemSolved?: boolean,
  followersCount: number, 
  followingCount: number, 
  isCurrentUser: boolean,
  currentUserId: string,
  /** Does the viewer already follow this person? */
  isFollowing?: boolean
}) {
  const cacheKey = `profile_meta_${profile?.id || 'unknown'}`
  const cached = getCacheEntry<any>(cacheKey, 120_000, currentUserId, false)

  const [profileState, setProfileState] = useState(cached?.data?.profile || profile)
  const [postsCountState, setPostsCountState] = useState<number>(cached?.data?.postsCount ?? postsCount ?? posts?.length ?? 0)
  const [followersCountState, setFollowersCountState] = useState<number>(cached?.data?.followersCount ?? followersCount ?? 0)
  const [followingCountState, setFollowingCountState] = useState<number>(cached?.data?.followingCount ?? followingCount ?? 0)
  const [problemSolvedState, setProblemSolvedState] = useState(
    cached?.data?.hasProblemSolved ?? hasProblemSolved ?? 
    ((posts || []).some(p => p.tags?.includes('#DSA') || p.tags?.includes('#Algorithms') || p.tags?.includes('DSA') || p.content?.toLowerCase().includes('dsa') || p.content?.toLowerCase().includes('algorithm')))
  )
  const [tab, setTab] = useState(0)
  const barRef = useRef<HTMLDivElement>(null)
  // Tabs stay once opened. The others load right behind the first one, the neighbours first, so that a swipe
  // lands on real posts instead of loading rows.
  const [opened, setOpened] = useState([0])
  if (!opened.includes(tab)) setOpened([...opened, tab])
  const waiting = opened.length < TABS.length
  useEffect(() => {
    if (!waiting) return
    const t = setTimeout(() => startTransition(() => setOpened(list => {
      const next = TABS.map((_, i) => i).filter(i => !list.includes(i)).sort((a, b) => Math.abs(a - tab) - Math.abs(b - tab))[0]
      return next === undefined ? list : [...list, next]
    })), 100)
    return () => clearTimeout(t)
  }, [tab, opened, waiting])
  const personId = profile?.id as string | undefined
  const lists = useMemo(() => TABS.map(({ id }, i) => {
    if (!opened.includes(i)) return <FeedListSkeleton key={id} count={3} />
    const common = { currentUserIdProp: currentUserId, sortBy: "new" as const }
    if (id === "likes") return <Feed key={id} likedByFilter={personId} {...common} />
    if (id === "replies") return <Feed key={id} commentedByFilter={personId} {...common} />
    return <Feed key={id} userIdFilter={personId} highlightsOnlyFilter={id === "highlights"} {...common} />
  }), [opened, personId, currentUserId])
  const onlineUsers = usePresence()
  const isOnline = profileState?.id ? onlineUsers.includes(profileState?.id) : false
  
  const router = useRouter()
  const supabase = createClient()

  const handleBack = () => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back()
    } else {
      router.push('/dashboard')
    }
  }

  // Save to client cache whenever data changes
  useEffect(() => {
    if (profile?.id) {
      setCacheEntry(cacheKey, {
        profile: profileState,
        postsCount: postsCountState,
        followersCount: followersCountState,
        followingCount: followingCountState,
        hasProblemSolved: problemSolvedState
      }, currentUserId)
    }
  }, [profile?.id, profileState, postsCountState, followersCountState, followingCountState, problemSolvedState, currentUserId, cacheKey])

  // Sync state if initial props change (prevent stale server refreshes from overwriting local state)
  useEffect(() => {
    setProfileState((prev: any) => {
      if (prev && prev.id === profile?.id) {
        return mergeStreak(profile, prev)
      }
      return profile
    })
    setPostsCountState(postsCount ?? posts?.length ?? 0)
    setFollowersCountState(followersCount || 0)
    setFollowingCountState(followingCount || 0)
    if (hasProblemSolved !== undefined) {
      setProblemSolvedState(hasProblemSolved)
    }
  }, [profile, posts, postsCount, hasProblemSolved, followersCount, followingCount])

  // Listen for custom profile-updated event (handles local updates from posts & profile edits)
  useEffect(() => {
    const handleProfileUpdate = (e: Event) => {
      const customEvent = e as CustomEvent
      if (customEvent.detail) {
        setProfileState((prev: any) => ({
          ...prev,
          ...customEvent.detail
        }))
      }
    }

    window.addEventListener('profile-updated', handleProfileUpdate)
    const countPost = () => setPostsCountState(prev => prev + 1)
    window.addEventListener('post-created', countPost)
    return () => {
      window.removeEventListener('profile-updated', handleProfileUpdate)
      window.removeEventListener('post-created', countPost)
    }
  }, [])

  // Real-time Postgres subscriptions for Streaks, Posts Count, and Followers/Following Count
  useEffect(() => {
    if (!profile?.id) return

    const channel = supabase
      .channel(`profile-dashboard-realtime:${profile.id}`)
      .on('postgres_changes', { 
        event: 'INSERT', 
        schema: 'public', 
        table: 'posts',
        filter: `user_id=eq.${profile.id}`
      }, async () => {
        // Re-fetch total posts count
        const { count } = await supabase
          .from('posts')
          .select('*', { count: 'exact', head: true })
          .eq('user_id', profile.id)
        if (count !== null) {
          setPostsCountState(count)
        }
      })
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'profiles',
        filter: `id=eq.${profile.id}`
      }, (payload) => {
        if (payload.new) {
          setProfileState(payload.new)
        }
      })
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'follows',
        filter: `following_id=eq.${profile.id}`
      }, async () => {
        // Re-fetch followers count
        const { count } = await supabase
          .from('follows')
          .select('*', { count: 'exact', head: true })
          .eq('following_id', profile.id)
        if (count !== null) {
          setFollowersCountState(count)
        }
      })
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'follows',
        filter: `follower_id=eq.${profile.id}`
      }, async () => {
        // Re-fetch following count
        const { count } = await supabase
          .from('follows')
          .select('*', { count: 'exact', head: true })
          .eq('follower_id', profile.id)
        if (count !== null) {
          setFollowingCountState(count)
        }
      })
      .subscribe()
       
    return () => {
      supabase.removeChannel(channel)
    }
  }, [profile?.id])

  const displayStreak = liveStreak(profileState)
  const currentBadgeLevel = getBadgeLevel(profileState?.consistency_score, profileState)

  // Badges Logic
  const badges = [
    { id: 'first_post', name: 'First Post', active: postsCountState > 0, icon: Star, color: 'text-violet-500 bg-violet-50 font-bold' },
    { id: 'streak_starter', name: 'Streak Starter', active: displayStreak > 0, icon: Flame, color: 'text-orange-500 bg-orange-50' },
    { id: 'active_learner', name: 'Active Learner', active: postsCountState >= 10, icon: BookOpen, color: 'text-emerald-500 bg-emerald-50' },
    { id: 'sharer', name: 'Sharer', active: (followersCountState || 0) > 0, icon: Share2, color: 'text-blue-500 bg-blue-50' },
    { id: 'problem_solver', name: 'Problem Solver', active: problemSolvedState || (posts || []).some(p => p.tags?.includes('#DSA') || p.tags?.includes('#Algorithms') || p.tags?.includes('DSA') || p.content?.toLowerCase().includes('dsa') || p.content?.toLowerCase().includes('algorithm')), icon: Puzzle, color: 'text-fuchsia-500 bg-fuchsia-50' },
    { id: 'top_contributor', name: 'Top Contributor', active: postsCountState >= 50, icon: Trophy, color: 'text-amber-500 bg-amber-50' }
  ]

  // Format Joined Date
  const joinedDate = new Date(profileState?.created_at || profileState?.updated_at || new Date()).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })

  return (
    <TimelineLayout currentUserId={currentUserId}>
      {/* Sticky X-style header */}
      <header className="sticky top-0 z-30 flex shrink-0 items-center gap-6 h-[53px] px-2 bg-white/85 dark:bg-black/80 backdrop-blur-xl">
        <button
          type="button"
          onClick={handleBack}
          aria-label="Back"
          className="grid place-items-center w-9 h-9 rounded-full text-[#0f1419] dark:text-[#e7e9ea] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="min-w-0">
          <h1 className="flex items-center gap-1 text-[20px] font-extrabold leading-6 text-[#0f1419] dark:text-[#e7e9ea] truncate">
            <span className="truncate">{profileState?.full_name || 'Student'}</span>
            <VerifiedBadge level={currentBadgeLevel} nameOrHandle={profileState} />
          </h1>
          <p className="text-[13px] text-[#536471] dark:text-[#71767b] tabular-nums">{postsCountState} post{postsCountState === 1 ? '' : 's'}</p>
        </div>
      </header>
      <PullToRefresh top={53} refreshServer />

      {/* Banner */}
      <div className="relative h-[130px] sm:h-[200px] bg-[#f7f9f9] dark:bg-[#16181c]">
        <ProfileBanner banner={profileState?.banner} userId={profileState?.id} className="absolute inset-0" />
        {isCurrentUser && <ProfileMenu />}
      </div>

      <div className="px-4">
        <div className="flex items-start justify-between">
          <div className="relative -mt-[15%] sm:-mt-[68px] w-[25%] min-w-[84px] max-w-[134px] aspect-square">
            {/* eslint-disable-next-line @next/next/no-img-element -- avatars come from several hosts */}
            <img
              src={profileState?.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(profileState?.full_name || 'User')}&background=7C3AED&color=fff`}
              alt=""
              className="w-full h-full rounded-full object-cover border-4 border-white dark:border-black bg-white"
            />
            {isOnline && <span className="absolute bottom-[8%] right-[8%] w-[14%] h-[14%] min-w-3 min-h-3 bg-emerald-500 border-2 border-white dark:border-black rounded-full" title="Online" />}
          </div>

          <div className="mt-3 flex gap-2 items-center">
            {isCurrentUser ? (
              <EditProfileDialog profile={profileState} />
            ) : (
              <>
                <Link href={`/messages?userId=${profileState?.id}`} className="message-btn">
                  <MessageCircle className="w-[17px] h-[17px] max-[379px]:hidden" strokeWidth={2.2} aria-hidden="true" />
                  Message
                </Link>
                <FollowButton
                  targetUserId={profileState?.id}
                  viewerId={currentUserId || ''}
                  initialIsFollowing={isFollowing}
                  onFollowChange={(isFollowing) => setFollowersCountState(prev => prev + (isFollowing ? 1 : -1))}
                />
              </>
            )}
          </div>
        </div>

        <div className="mt-3">
          <p className="flex items-center gap-1 text-[20px] font-extrabold leading-6 text-[#0f1419] dark:text-[#e7e9ea]">
            {profileState?.full_name || 'Student'}
            <VerifiedBadge level={currentBadgeLevel} nameOrHandle={profileState} size="md" />
          </p>
          <p className="text-[15px] text-[#536471] dark:text-[#71767b]">{getUserHandle(profileState?.full_name, profileState?.username)}</p>
        </div>

        {profileState?.bio && (
          <p className="mt-3 text-[15px] leading-5 text-[#0f1419] dark:text-[#e7e9ea] whitespace-pre-line">{profileState.bio}</p>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[15px] text-[#536471] dark:text-[#71767b]">
          {profileState?.college && (
            <span className="inline-flex items-center gap-1"><GraduationCap className="w-[18px] h-[18px]" />{profileState.college}</span>
          )}
          {profileState?.website && (
            <a
              href={/^https?:\/\//.test(profileState.website) ? profileState.website : `https://${profileState.website}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-violet-600 hover:underline"
            >
              <Link2 className="w-[18px] h-[18px] text-[#536471]" />
              <span className="truncate max-w-[220px]">{profileState.website.replace(/^https?:\/\/(www\.)?/, '')}</span>
            </a>
          )}
          <span className="inline-flex items-center gap-1"><Calendar className="w-[18px] h-[18px]" />Joined {joinedDate}</span>
          {profileState?.resume_url && (
            <a href={profileState.resume_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-violet-600 hover:underline">
              <FileText className="w-[18px] h-[18px] text-[#536471]" />{profileState.resume_name || 'Resume'}
            </a>
          )}
        </div>

        <div className="mt-3 flex items-center gap-5 text-[14.5px]">
          <FollowListDialog userId={profileState?.id} type="following" count={followingCountState || 0}>
            <span className="hover:underline cursor-pointer"><b className="text-[#0f1419] dark:text-[#e7e9ea] tabular-nums">{followingCountState || 0}</b> <span className="text-[#536471] dark:text-[#71767b]">Following</span></span>
          </FollowListDialog>
          <FollowListDialog userId={profileState?.id} type="followers" count={followersCountState || 0}>
            <span className="hover:underline cursor-pointer"><b className="text-[#0f1419] dark:text-[#e7e9ea] tabular-nums">{followersCountState || 0}</b> <span className="text-[#536471] dark:text-[#71767b]">Follower{followersCountState === 1 ? '' : 's'}</span></span>
          </FollowListDialog>
        </div>

        <TickCard profile={profileState || {}} own={isCurrentUser} />
          <ul className="mt-3 flex gap-2 overflow-x-auto no-scrollbar pr-6 [mask-image:linear-gradient(to_right,black_85%,transparent)]" aria-label="Badges">
            {badges.map(b => (
              <li
                key={b.id}
                title={b.active ? `${b.name} earned` : `${b.name} not earned yet`}
                className={`shrink-0 inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-[13px] font-semibold border ${
                  b.active
                    ? 'border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-800/50 dark:bg-violet-950/40 dark:text-violet-200'
                    : 'border-[#eff3f4] dark:border-[#2f3336] text-[#8b98a5] dark:text-[#536471]'
                }`}
              >
                <b.icon className="w-3.5 h-3.5" /> {b.name}
              </li>
            ))}
          </ul>
      </div>

      {/* Tabs */}
      <TabBar
        tabs={TABS}
        value={TABS[tab].id}
        onChange={id => setTab(TABS.findIndex(t => t.id === id))}
        label="Profile"
        barRef={barRef}
        className="sticky! top-[53px] z-20 mt-3 border-b border-[#eff3f4] dark:border-[#2f3336] bg-white/85 dark:bg-black/80 backdrop-blur-xl"
      />
      <SwipePager flow stickyTop={107} index={tab} onIndexChange={setTab} barRef={barRef}>{lists}</SwipePager>
    </TimelineLayout>
  )
}
