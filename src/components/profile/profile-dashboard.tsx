"use client"

import { liveChannel } from "@/lib/live"
import { whileActive } from "@/lib/while-active"
import { goBack } from "@/lib/nav/back"
import { smallImage } from "@/lib/small-image"
import { ProfileBanner } from "@/components/profile/profile-banners"
import { StreakStat } from "@/components/streak/tick-progress"
import { startTransition, useEffect, useMemo, useRef, useState } from "react"
import { Calendar, Camera, FileText, MessageCircle, ArrowLeft, Link2, GraduationCap } from "lucide-react"
import { PullToRefresh } from "@/components/dashboard/feed-refresh"
import { FeedListSkeleton } from "@/components/dashboard/dashboard-skeleton"
import { useKeptTab } from "@/lib/resume"
import { SwipePager } from "@/components/ui/swipe-pager"
import { TabBar } from "@/components/ui/tab-bar"
import { TimelineLayout } from "@/components/layout/timeline-layout"
import { EditProfileDialog, type EditAt } from "@/components/profile/edit-profile-dialog"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { FollowButton } from "@/components/profile/follow-button"
import { Feed } from "@/components/dashboard/feed"
import { FollowStats } from "@/components/profile/follow-list"
import { ProfileMenu } from "@/components/profile/profile-menu"
import { createClient } from "@/lib/supabase/client"
import { usePresence } from "@/components/providers/presence-provider"
import { VerifiedBadge } from "@/components/ui/verified-badge"
import { getBadgeLevel, mergeStreak } from "@/lib/utils/streak"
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
  followersCount, 
  followingCount, 
  isCurrentUser,
  currentUserId,
  isFollowing = false
}: { 
  profile: any, 
  posts?: any[], 
  postsCount?: number,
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
  const [tab, setTab] = useState(0)
  const [editAt, setEditAt] = useState<EditAt | null>(null)
  const barRef = useRef<HTMLDivElement>(null)
  const instantRef = useRef(false)
  useKeptTab(TABS[tab].id, id => { const i = TABS.findIndex(t => t.id === id); if (i > 0 && i !== tab) { instantRef.current = true; setTab(i) } })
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
  const onlineUsers = usePresence([personId])
  const isOnline = !!personId && onlineUsers.has(personId)
  
  const router = useRouter()
  const supabase = createClient()

  const handleBack = () => goBack(router)

  // Save to client cache whenever data changes
  useEffect(() => {
    if (profile?.id) {
      setCacheEntry(cacheKey, {
        profile: profileState,
        postsCount: postsCountState,
        followersCount: followersCountState,
        followingCount: followingCountState
      }, currentUserId)
    }
  }, [profile?.id, profileState, postsCountState, followersCountState, followingCountState, currentUserId, cacheKey])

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
  }, [profile, posts, postsCount, followersCount, followingCount])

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

  // Streak and numbers change live while someone is looking
  useEffect(() => {
    if (!profile?.id) return

    return whileActive(() => liveChannel(`profile-dashboard-realtime:${profile.id}`, c => c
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
      })).stop)
  }, [profile?.id])

  const currentBadgeLevel = getBadgeLevel(profileState?.consistency_score, profileState)

  // The same month on the server and on the phone, whatever their time zones
  const joinedDate = new Date(profileState?.created_at || profileState?.updated_at || new Date()).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })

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
        {isCurrentUser && <button type="button" data-setup-spot="banner" aria-label="Change your banner" onClick={() => setEditAt("banner")} className="absolute inset-0 z-[1] cursor-pointer transition-colors [@media(hover:hover)]:hover:bg-black/10 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-600" />}
        {isCurrentUser && <ProfileMenu profile={profileState} posts={postsCountState} followers={followersCountState} />}
      </div>

      <div className="px-4">
        <div className="flex items-start justify-between">
          <div className="relative z-[2] -mt-[15%] sm:-mt-[68px] w-[25%] min-w-[84px] max-w-[134px] aspect-square">
            {/* eslint-disable-next-line @next/next/no-img-element -- avatars come from several hosts */}
            <img
              src={smallImage(profileState?.avatar_url, 384) || `https://ui-avatars.com/api/?name=${encodeURIComponent(profileState?.full_name || 'User')}&background=7C3AED&color=fff`}
              alt=""
              className="w-full h-full rounded-full object-cover border-4 border-white dark:border-black bg-white"
            />
            {isCurrentUser && (
              <button type="button" data-setup-spot="photo" aria-label="Change your photo" onClick={() => setEditAt("avatar")} className="group absolute inset-0 rounded-full cursor-pointer outline-none focus-visible:ring-[3px] focus-visible:ring-violet-600">
                <span className="absolute inset-1 grid place-items-center rounded-full bg-black/45 text-white opacity-0 transition-opacity [@media(hover:hover)]:group-hover:opacity-100"><Camera className="w-6 h-6" aria-hidden="true" /></span>
              </button>
            )}
            {isOnline && !isCurrentUser && <span className="absolute bottom-[8%] right-[8%] w-[14%] h-[14%] min-w-3 min-h-3 bg-emerald-500 border-2 border-white dark:border-black rounded-full" title="Online" />}
          </div>

          <div className="mt-3 flex gap-2 items-center">
            {isCurrentUser ? (
              <EditProfileDialog profile={profileState} at={editAt} onAt={setEditAt} />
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

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[14.5px] text-[#536471] dark:text-[#71767b]">
          {profileState?.college && (
            <span className="inline-flex items-center gap-1"><GraduationCap className="w-[17px] h-[17px] shrink-0" />{profileState.college}</span>
          )}
          {profileState?.website && (
            <a
              href={/^https?:\/\//.test(profileState.website) ? profileState.website : `https://${profileState.website}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-violet-600 dark:text-violet-400 hover:underline"
            >
              <Link2 className="w-[17px] h-[17px] shrink-0 text-[#536471] dark:text-[#71767b]" />
              <span className="truncate max-w-[220px]">{profileState.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}</span>
            </a>
          )}
          {profileState?.resume_url && (
            <a href={profileState.resume_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-violet-600 dark:text-violet-400 hover:underline">
              <FileText className="w-[17px] h-[17px] shrink-0 text-[#536471] dark:text-[#71767b]" />Resume
            </a>
          )}
          <span className="inline-flex items-center gap-1"><Calendar className="w-[17px] h-[17px] shrink-0" />Joined {joinedDate}</span>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-[14.5px]">
          <FollowStats
            userId={profileState?.id}
            name={profileState?.full_name || 'Student'}
            followers={followersCountState || 0}
            following={followingCountState || 0}
            viewerId={currentUserId}
            onViewerFollow={change => { if (isCurrentUser) setFollowingCountState(n => Math.max(0, n + change)) }}
          />
          <StreakStat profile={profileState || {}} own={isCurrentUser} />
        </div>

      </div>

      {/* Tabs */}
      <TabBar
        tabs={TABS}
        value={TABS[tab].id}
        onChange={id => setTab(TABS.findIndex(t => t.id === id))}
        label="Profile"
        barRef={barRef}
        className="sticky! top-[53px] z-20 mt-2.5 border-b border-[#eff3f4] dark:border-[#2f3336] bg-white/85 dark:bg-black/80 backdrop-blur-xl"
      />
      <SwipePager flow stickyTop={107} index={tab} onIndexChange={setTab} barRef={barRef} instantRef={instantRef}>{lists}</SwipePager>
    </TimelineLayout>
  )
}
