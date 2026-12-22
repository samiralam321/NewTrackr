'use client'

import { useEffect, useMemo, useState, useRef } from "react"
import { createClient } from "@/lib/supabase/client"
import { 
  Bell, 
  Heart, 
  MessageCircle, 
  UserPlus, 
  AtSign, 
  ChevronLeft, 
  Repeat2, 
  PenLine, 
  CheckCheck,
  Check,
  ShieldAlert,
} from "lucide-react"
import { useRouter } from "next/navigation"
import { openComments } from "@/lib/comments"
import { TimelineLayout, ColumnHeader } from "@/components/layout/timeline-layout"
import { stillAvatar } from "@/lib/still-avatar"
import { SwipePager } from "@/components/ui/swipe-pager"
import Link from "next/link"
import { VerifiedBadge } from "@/components/ui/verified-badge"
import { getBadgeLevel } from "@/lib/utils/streak"
import { formatTimeCompact } from "@/lib/utils/date"
import { 
  GroupedNotification, 
  NotificationActor,
  getCachedNotifications, 
  fetchNotifications, 
  markNotificationsAsRead,
  markAllNotificationsAsRead,
  getFallbackAvatar,
  cleanPostSnippet,
  mergeRealtimeNotification
} from "@/lib/notifications/notifications-service"

type FilterTab = 'all' | 'likes' | 'mentions'

const TABS: { id: FilterTab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'likes', label: 'Likes' },
  { id: 'mentions', label: 'Mentions' },
]

export default function NotificationsPage() {
  const router = useRouter()
  const [notifications, setNotifications] = useState<GroupedNotification[]>(() => {
    return getCachedNotifications() || []
  })
  const [loading, setLoading] = useState(() => {
    const cached = getCachedNotifications()
    return !cached || cached.length === 0
  })
  const [activeTab, setActiveTab] = useState<FilterTab>('all')
  const underlineRef = useRef<HTMLSpanElement>(null)
  const [markedAllToast, setMarkedAllToast] = useState(false)
  const supabase = createClient()
  const activeUserIdRef = useRef<string | null>(null)

  useEffect(() => {
    let isMounted = true

    const load = async () => {
      const res = await fetchNotifications(activeUserIdRef.current)
      if (!isMounted) return

      if (res?.data) {
        activeUserIdRef.current = res.userId
        setNotifications(prev => (JSON.stringify(prev) === JSON.stringify(res.data) ? prev : res.data))
        setLoading(false)
      } else {
        setLoading(false)
      }
    }

    load()

    // Realtime listener scoped specifically to the current user
    const setupRealtime = async () => {
      const { data: sessionData } = await supabase.auth.getSession()
      const currentUserId = sessionData.session?.user?.id || activeUserIdRef.current
      if (!currentUserId || !isMounted) return null

      const channel = supabase
        .channel(`notifications-user-${currentUserId}`)
        .on('postgres_changes', { 
          event: 'INSERT', 
          schema: 'public', 
          table: 'notifications',
          filter: `user_id=eq.${currentUserId}`
        }, async (payload) => {
          if (!isMounted) return
          const newNotif = payload.new as any

          // Fetch fresh aggregated notifications to ensure 100% active database likers and avatars
          fetchNotifications(currentUserId).then(res => {
            if (res?.data && isMounted) {
              setNotifications(prev => (JSON.stringify(prev) === JSON.stringify(res.data) ? prev : res.data))
            }
          })
        })
        .on('postgres_changes', { 
          event: 'DELETE', 
          schema: 'public', 
          table: 'notifications',
          filter: `user_id=eq.${currentUserId}`
        }, () => {
          if (!isMounted) return
          fetchNotifications(currentUserId).then(res => {
            if (res?.data && isMounted) {
              setNotifications(prev => (JSON.stringify(prev) === JSON.stringify(res.data) ? prev : res.data))
            }
          })
        })
        .subscribe()

      return channel
    }

    const channelPromise = setupRealtime()

    return () => {
      isMounted = false
      channelPromise.then(channel => {
        if (channel) supabase.removeChannel(channel)
      })
    }
  }, [])

  const handleMarkAllRead = async () => {
    if (!activeUserIdRef.current && notifications.length === 0) return
    const unreadRawIds = notifications.filter(n => !n.is_read).flatMap(n => n.raw_ids)
    
    // Instant optimistic update
    setNotifications(prev => prev.map(n => ({ ...n, is_read: true })))
    setMarkedAllToast(true)
    setTimeout(() => setMarkedAllToast(false), 2500)

    await markAllNotificationsAsRead(activeUserIdRef.current)
    if (unreadRawIds.length > 0) {
      markNotificationsAsRead(unreadRawIds)
    }
  }

  const handleNotificationClick = (n: GroupedNotification) => {
    // Comments and replies open their conversation on top of this page; nothing navigates away
    if ((n.type === 'comment' || n.type === 'reply') && n.post_id) openComments(n.post_id)
    if (n.type === 'report') router.push('/moderation')
    if (!n.is_read) {
      setNotifications(prev => prev.map(item => item.id === n.id ? { ...item, is_read: true } : item))
      markNotificationsAsRead(n.raw_ids)
    }
  }

  const getIcon = (n: GroupedNotification) => {
    if (n.type === 'badge' as any) {
      const lvl = n.post_id === '00000000-0000-0000-0000-000000000003' ? 3 :
                  n.post_id === '00000000-0000-0000-0000-000000000002' ? 2 : 1
      return <VerifiedBadge level={lvl} size="md" />
    }
    switch (n.type) {
      case 'like': 
        return <Heart className="w-6 h-6 text-[#F91880] fill-[#F91880] shrink-0" />
      case 'comment': 
      case 'reply': 
        return <MessageCircle className="w-6 h-6 text-sky-500 fill-sky-500 shrink-0" />
      case 'follow': 
        return <UserPlus className="w-6 h-6 text-emerald-500 shrink-0" />
      case 'mention': 
        return <AtSign className="w-6 h-6 text-violet-500 shrink-0" />
      case 'repost': 
        return <Repeat2 className="w-6 h-6 text-emerald-500 stroke-[2.2] shrink-0" />
      case 'report': 
        return <ShieldAlert className="w-6 h-6 text-[#f4212e] shrink-0" />
      case 'quote': 
        return <PenLine className="w-6 h-6 text-violet-500 stroke-[2.2] shrink-0" />
      default: 
        return <Bell className="w-6 h-6 text-gray-500 shrink-0" />
    }
  }

  const getActorProfileUrl = (actor: NotificationActor) => {
    const handle = actor.username ? actor.username.replace(/^@/, '') : actor.id
    return `/profile/${handle}`
  }

  const renderNotificationMessage = (n: GroupedNotification) => {
    const count = n.total_actors_count || n.actors.length || 1
    const actor1 = n.actors[0] || { id: 'unknown', full_name: 'Someone' }
    const actor2 = n.actors[1] || { id: 'unknown', full_name: 'Someone' }
    const actor1Url = getActorProfileUrl(actor1)
    const actor2Url = getActorProfileUrl(actor2)
    const remainingCount = Math.max(0, count - 2)
    const remainingNoun = remainingCount === 1 ? 'other' : 'others'

    if (n.type === 'badge' as any) {
      if (n.post_id === '00000000-0000-0000-0000-000000000001') {
        return <span>🎉 You earned the <span className="font-extrabold text-blue-600 dark:text-blue-400">Blue Tick</span> Verification Badge!</span>
      }
      if (n.post_id === '00000000-0000-0000-0000-000000000002') {
        return <span>🏆 You earned the <span className="font-extrabold text-amber-500">Golden Tick</span> Verification Badge!</span>
      }
      if (n.post_id === '00000000-0000-0000-0000-000000000003') {
        return <span>💎 You earned the <span className="font-extrabold text-cyan-500">Diamond Tick</span> Verification Badge!</span>
      }
      return <span>You earned a verification badge!</span>
    }

    if (n.type === 'report') return <span className="font-semibold">Something was reported. Tap to review it.</span>

    if (n.type === 'like') {
      if (count === 1) {
        return (
          <span>
            <Link href={actor1Url} onClick={(e) => e.stopPropagation()} className="font-bold text-gray-900 dark:text-white hover:underline cursor-pointer">
              {actor1.full_name}
            </Link> liked your post
          </span>
        )
      }
      if (count === 2) {
        return (
          <span>
            <Link href={actor1Url} onClick={(e) => e.stopPropagation()} className="font-bold text-gray-900 dark:text-white hover:underline cursor-pointer">
              {actor1.full_name}
            </Link> and <Link href={actor2Url} onClick={(e) => e.stopPropagation()} className="font-bold text-gray-900 dark:text-white hover:underline cursor-pointer">
              {actor2.full_name}
            </Link> liked your post
          </span>
        )
      }
      return (
        <span>
          <Link href={actor1Url} onClick={(e) => e.stopPropagation()} className="font-bold text-gray-900 dark:text-white hover:underline cursor-pointer">
            {actor1.full_name}
          </Link>, <Link href={actor2Url} onClick={(e) => e.stopPropagation()} className="font-bold text-gray-900 dark:text-white hover:underline cursor-pointer">
            {actor2.full_name}
          </Link> and {remainingCount} {remainingNoun} liked your post
        </span>
      )
    }

    if (n.type === 'follow') {
      if (count === 1) {
        return (
          <span>
            <Link href={actor1Url} onClick={(e) => e.stopPropagation()} className="font-bold text-gray-900 dark:text-white hover:underline cursor-pointer">
              {actor1.full_name}
            </Link> started following you
          </span>
        )
      }
      if (count === 2) {
        return (
          <span>
            <Link href={actor1Url} onClick={(e) => e.stopPropagation()} className="font-bold text-gray-900 dark:text-white hover:underline cursor-pointer">
              {actor1.full_name}
            </Link> and <Link href={actor2Url} onClick={(e) => e.stopPropagation()} className="font-bold text-gray-900 dark:text-white hover:underline cursor-pointer">
              {actor2.full_name}
            </Link> started following you
          </span>
        )
      }
      return (
        <span>
          <Link href={actor1Url} onClick={(e) => e.stopPropagation()} className="font-bold text-gray-900 dark:text-white hover:underline cursor-pointer">
            {actor1.full_name}
          </Link>, <Link href={actor2Url} onClick={(e) => e.stopPropagation()} className="font-bold text-gray-900 dark:text-white hover:underline cursor-pointer">
            {actor2.full_name}
          </Link> and {remainingCount} {remainingNoun} started following you
        </span>
      )
    }

    if (n.type === 'repost') {
      if (count === 1) {
        return (
          <span>
            <Link href={actor1Url} onClick={(e) => e.stopPropagation()} className="font-bold text-gray-900 dark:text-white hover:underline cursor-pointer">
              {actor1.full_name}
            </Link> reposted your post
          </span>
        )
      }
      return (
        <span>
          <Link href={actor1Url} onClick={(e) => e.stopPropagation()} className="font-bold text-gray-900 dark:text-white hover:underline cursor-pointer">
            {actor1.full_name}
          </Link> and {count - 1} {count - 1 === 1 ? 'other' : 'others'} reposted your post
        </span>
      )
    }

    if (n.type === 'comment' || n.type === 'reply') {
      return (
        <span>
          <Link href={actor1Url} onClick={(e) => e.stopPropagation()} className="font-bold text-gray-900 dark:text-white hover:underline cursor-pointer">
            {actor1.full_name}
          </Link> {n.type === 'reply' ? 'replied to your comment' : 'commented on your post'}
        </span>
      )
    }

    if (n.type === 'mention') {
      return (
        <span>
          <Link href={actor1Url} onClick={(e) => e.stopPropagation()} className="font-bold text-gray-900 dark:text-white hover:underline cursor-pointer">
            {actor1.full_name}
          </Link> mentioned you
        </span>
      )
    }

    if (n.type === 'quote') {
      return (
        <span>
          <Link href={actor1Url} onClick={(e) => e.stopPropagation()} className="font-bold text-gray-900 dark:text-white hover:underline cursor-pointer">
            {actor1.full_name}
          </Link> quoted your post
        </span>
      )
    }

    return <span>New notification from <Link href={actor1Url} onClick={(e) => e.stopPropagation()} className="font-bold text-gray-900 dark:text-white hover:underline cursor-pointer">{actor1.full_name}</Link></span>
  }

  // Filtered notifications for one tab
  const filterFor = (tab: FilterTab) => notifications.filter(n => {
    if (tab === 'likes') return n.type === 'like'
    if (tab === 'mentions') return ['mention', 'quote', 'comment', 'reply', 'repost'].includes(n.type)
    return true
  })

  const renderTab = (tab: FilterTab) => {
    const filteredNotifications = filterFor(tab)
    return (
      <>
          {loading && !notifications.length ? (
            <div className="p-4 sm:p-5 space-y-3">
              {[1, 2, 3, 4, 5].map(i => (
                <div key={i} className="p-4 rounded-2xl bg-black/[0.02] dark:bg-white/[0.02] border border-black/[0.04] dark:border-white/[0.04] flex gap-4 animate-pulse">
                  <div className="w-6 h-6 rounded-full bg-black/10 dark:bg-white/10 shrink-0 mt-1" />
                  <div className="flex-1 space-y-2.5">
                    <div className="flex gap-2">
                      {[1, 2, 3].map(j => (
                        <div key={j} className="w-8 h-8 rounded-full bg-black/10 dark:bg-white/10" />
                      ))}
                    </div>
                    <div className="h-4 bg-black/10 dark:bg-white/10 rounded w-3/4" />
                    <div className="h-3 bg-black/10 dark:bg-white/10 rounded w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredNotifications.length === 0 ? (
            <div className="h-full min-h-[380px] flex flex-col items-center justify-center text-center p-8">
              <div className="w-16 h-16 bg-violet-500/10 dark:bg-violet-500/15 border border-violet-500/20 rounded-2xl flex items-center justify-center mb-4 shadow-sm backdrop-blur-xs">
                <Bell className="w-8 h-8 text-violet-600 dark:text-violet-400" />
              </div>
              <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-1.5">
                {tab === 'likes' 
                  ? 'No likes yet' 
                  : tab === 'mentions' 
                  ? 'No mentions or replies yet' 
                  : 'All caught up!'}
              </h3>
              <p className="text-gray-500 dark:text-gray-400 text-sm max-w-sm leading-relaxed">
                {tab === 'likes'
                  ? "When people like your posts, you'll see them grouped here."
                  : tab === 'mentions'
                  ? "When people reply, quote, or mention you, they will appear here."
                  : "When students like your posts, follow you, or mention you, you'll see them grouped here."}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#eff3f4] dark:divide-[#2f3336] border-b border-[#eff3f4] dark:border-[#2f3336]">
              {filteredNotifications.map((notification) => {
                const hasPost = Boolean(notification.post_id)
                const postContent = notification.post?.content
                const postImage = notification.post?.image_url

                return (
                  <article
                    key={notification.id}
                    onClick={() => handleNotificationClick(notification)}
                    className={`px-4 py-3 flex gap-3 transition-colors duration-150 select-text text-left ${['comment', 'reply', 'report'].includes(notification.type) ? 'cursor-pointer' : 'cursor-default'} hover:bg-black/[0.025] dark:hover:bg-white/[0.035] ${
                      !notification.is_read ? 'bg-violet-500/[0.06] dark:bg-violet-500/[0.1]' : ''
                    }`}
                  >
                    {/* Left Column: Notification Icon (Pink Heart, UserPlus, etc.) */}
                    <div className="pt-0.5 shrink-0 flex flex-col items-center select-none">
                      {getIcon(notification)}
                      {!notification.is_read && (
                        <span className="w-1.5 h-1.5 rounded-full bg-violet-600 dark:bg-violet-400 mt-2 shadow-xs" title="Unread" />
                      )}
                    </div>

                    {/* Middle Column: Avatars Row + Headline + Post Text Preview */}
                    <div className="flex-1 min-w-0">
                      {/* Horizontal Avatar Row: Twitter/X Style (Clickable to visit profile) */}
                      {notification.actors && notification.actors.length > 0 && (
                        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap mb-2">
                          {notification.actors.map((actor) => {
                            const profileUrl = getActorProfileUrl(actor)
                            return (
                              <Link
                                key={actor.id}
                                href={profileUrl}
                                onClick={(e) => e.stopPropagation()}
                                title={actor.full_name}
                                className="group/avatar relative block cursor-pointer select-none"
                              >
                                <img
                                  src={stillAvatar(actor.avatar_url) || getFallbackAvatar(actor.full_name)}
                                  alt={actor.full_name}
                                  className="w-8 h-8 rounded-full object-cover border border-white/80 dark:border-white/20 shadow-2xs group-hover/avatar:scale-110 group-hover/avatar:opacity-90 transition-all duration-150"
                                  decoding="async"
                                  onError={(e) => {
                                    e.currentTarget.src = getFallbackAvatar(actor.full_name)
                                  }}
                                />
                              </Link>
                            )
                          })}
                        </div>
                      )}

                      {/* Grouped Headline + Timestamp */}
                      <div className="text-[14.5px] sm:text-[15px] leading-snug text-gray-900 dark:text-gray-100 font-normal select-text">
                        {renderNotificationMessage(notification)}
                        <span 
                          className="text-gray-400 dark:text-gray-500 text-xs font-normal ml-1.5 select-none"
                          title={notification.latest_created_at}
                        >
                          · {formatTimeCompact(notification.latest_created_at)}
                        </span>
                      </div>

                      {/* Post Content Text Snippet Preview (Muted Twitter Style) */}
                      {postContent && (
                        <p className="text-[13.5px] sm:text-[14px] text-gray-500 dark:text-gray-400 mt-1 line-clamp-2 font-normal leading-snug select-text">
                          {cleanPostSnippet(postContent)}
                        </p>
                      )}
                    </div>

                    {/* Right Column: Compact Post Image Thumbnail Preview (only if post has an image) */}
                    {hasPost && postImage && (
                      <div className="shrink-0 self-center pl-2 select-none">
                        <img
                          src={postImage}
                          alt="Post thumbnail"
                          className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl object-cover border border-black/[0.06] dark:border-white/10 shadow-2xs hover:scale-105 transition-transform duration-150 cursor-default"
                          decoding="async"
                        />
                      </div>
                    )}
                  </article>
                )
              })}
            </div>
          )}
      </>
    )
  }

  // Built only when the notifications change, so switching tabs never redraws the lists
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const panels = useMemo(() => TABS.map(t => <div key={t.id}>{renderTab(t.id)}</div>), [notifications, loading])

  const unreadCount = notifications.filter(n => !n.is_read).length

  return (
    <TimelineLayout paged>
        <ColumnHeader
          title="Notifications"
          right={unreadCount > 0 ? (
            <button
              type="button"
              onClick={handleMarkAllRead}
              aria-label="Mark all as read"
              title="Mark all as read"
              className="grid place-items-center w-9 h-9 rounded-full text-[#0f1419] dark:text-[#e7e9ea] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
            >
              <CheckCheck className="w-5 h-5" />
            </button>
          ) : undefined}
        >
          <div role="tablist" className="relative flex">
            {TABS.map((tab) => {
              const isActive = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.id)}
                  className="relative flex-1 h-[53px] px-3 text-[15px] hover:bg-black/[0.03] dark:hover:bg-white/[0.04] cursor-pointer select-none"
                >
                  <span className={isActive ? 'font-bold text-[#0f1419] dark:text-[#e7e9ea]' : 'font-medium text-[#536471] dark:text-[#71767b]'}>{tab.label}</span>
                </button>
              )
            })}
            {/* Follows the finger together with the lists (moved by SwipePager) */}
            <span ref={underlineRef} aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 w-1/3 flex justify-center will-change-transform">
              <span className="h-1 w-14 rounded-full bg-violet-600" />
            </span>
          </div>
        </ColumnHeader>

        {/* Floating Toast when all marked as read */}
        {markedAllToast && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[9999] bg-[#0f1419] dark:bg-white text-white dark:text-[#0f1419] px-4 py-2.5 rounded-full shadow-2xl flex items-center gap-2 text-xs font-semibold animate-in fade-in slide-in-from-bottom-2 duration-150">
            <Check className="w-4 h-4 text-emerald-400 dark:text-emerald-600" />
            <span>All notifications marked as read</span>
          </div>
        )}

        <div className="flex-1 min-h-0">
        <SwipePager
          index={TABS.findIndex(t => t.id === activeTab)}
          onIndexChange={i => setActiveTab(TABS[i].id)}
          indicatorRef={underlineRef}
        >
          {panels}
        </SwipePager>
        </div>
    </TimelineLayout>
  )
}
