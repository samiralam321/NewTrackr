'use client'

import { smallImage } from "@/lib/small-image"
import { visibleScroller } from "@/lib/utils/scroll"
import { StreakBadge } from "@/components/ui/streak-flame"
import { useEffect, useState, useRef } from "react"
import { isTabOpen, onTabOpened } from "@/components/ui/swipe-pager"
import { onFeedLive } from "@/lib/feed-live"
import { NOBODY, POST_SELECT, countOf, postNumbers } from "@/lib/post-query"
import { whileActive } from "@/lib/while-active"
import { someoneHere } from "@/lib/someone-here"
import { Bookmark, Heart, MessageCircle, Repeat2, Trash2, MoreVertical, Edit2, Pin, Flag, BellOff, UserX, Share2, Copy, Link2 } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { tell, untell } from "@/lib/push/client"
import { Post } from "@/lib/supabase/types"
import Link from "next/link"
import { VerifiedBadge } from "@/components/ui/verified-badge"
import { RichTextRenderer } from "@/components/ui/rich-text-renderer"
import { getBadgeLevel, liveStreak } from "@/lib/utils/streak"
import { stillAvatar } from "@/lib/still-avatar"
import { getUserHandle } from "@/lib/utils/user"
import { applyCommentCount, onCommentCount, openComments } from "@/lib/comments"
import { opensUp, PostMenu, useIsPhone, type PostMenuItem } from "@/components/dashboard/post-menu"
import { ConfirmSheet, ReportSheet } from "@/components/ui/ask-sheets"
import {
  applyPostChange, blockExplained, copyPostLink, copyPostText, deletePost, hiddenUsers, hideUser, isPinned, onHiddenUsers, onPostChange,
  openEditPost, PIN_TAG, reportPost, setPinned,
} from "@/lib/post-actions"
import { FirstPostNote } from "@/components/dashboard/first-post-parts"
import { extractCleanPlainText } from "@/lib/utils/text"
import { formatTimeCompact, formatFullDateTime } from "@/lib/utils/date"
import { getCacheEntry, setCacheEntry, mutateAllFeedCaches } from "@/lib/cache/client-cache"
import { ImagePreviewModal } from "@/components/ui/image-preview-modal"
import { LikeButton } from "@/components/ui/like-button"
import { RepostButton } from "@/components/ui/repost-button"
import { ActionTooltip } from "@/components/ui/action-tooltip"
import { EmbeddedQuoteCard } from "@/components/dashboard/embedded-quote-card"
import { applyRepostChange, fetchRepostInfo, mergeReposts, onRepostChange, quoteIdOf, repostIdOf, repostLine } from "@/lib/reposts"
import { FeedListSkeleton } from "@/components/dashboard/dashboard-skeleton"

const pinnedFirst = (posts: Post[], onProfile: boolean) =>
  onProfile ? [...posts].sort((a, b) => Number(isPinned(b) && !b.is_repost) - Number(isPinned(a) && !a.is_repost)) : posts

export function Feed({ 
  userIdFilter,
  savedOnlyFilter,
  likedByFilter,
  commentedByFilter,
  followingOnlyFilter,
  collegeOnlyFilter,
  opportunitiesOnlyFilter,
  eventsOnlyFilter,
  isJourneyMode,
  highlightsOnlyFilter,
  currentUserIdProp,
  currentUserProfileProp,
  sortBy = 'new'
}: { 
  userIdFilter?: string,
  savedOnlyFilter?: boolean,
  likedByFilter?: string,
  commentedByFilter?: string,
  followingOnlyFilter?: boolean,
  collegeOnlyFilter?: boolean,
  opportunitiesOnlyFilter?: boolean,
  eventsOnlyFilter?: boolean,
  isJourneyMode?: boolean,
  highlightsOnlyFilter?: boolean,
  currentUserIdProp?: string,
  currentUserProfileProp?: any,
  sortBy?: 'popular' | 'new' | 'relevant'
}) {
  const currentFeedKey = `feed_${userIdFilter || 'all'}_sv${Boolean(savedOnlyFilter)}_lk${likedByFilter || 'none'}_cm${commentedByFilter || 'none'}_hl${Boolean(highlightsOnlyFilter)}_f${Boolean(followingOnlyFilter)}_c${Boolean(collegeOnlyFilter)}_o${Boolean(opportunitiesOnlyFilter)}_e${Boolean(eventsOnlyFilter)}_s${sortBy}_u${currentUserIdProp || 'anon'}`

  // Synchronously initialize from client cache if available (0ms render on tab switch)
  const [posts, setPosts] = useState<Post[]>(() => {
    const entry = getCacheEntry<Post[]>(currentFeedKey, 30_000, currentUserIdProp, false)
    return entry?.data || []
  })
  const [currentUserId, setCurrentUserId] = useState<string | null>(currentUserIdProp || null)
  const [currentUserProfile, setCurrentUserProfile] = useState<any>(currentUserProfileProp || null)
  const phone = useIsPhone()
  const [openMenuId, setOpenMenuId] = useState<string | null>(null)
  const [menuUp, setMenuUp] = useState(false)
  const [menuButton, setMenuButton] = useState<Element | null>(null)
  const [menuPost, setMenuPost] = useState<Post | null>(null) // stays while the phone sheet slides away
  const [ask, setAsk] = useState<{ kind: 'delete' | 'report' | 'block'; post: Post } | null>(null)
  const [asking, setAsking] = useState(false)
  const [hiddenUserIds, setHiddenUserIds] = useState<string[]>([])
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(() => {
    const entry = getCacheEntry<Post[]>(currentFeedKey, 30_000, currentUserIdProp, false)
    return !entry
  })
  const rootRef = useRef<HTMLDivElement>(null)
  const outdated = useRef(false) // something changed while another tab was open
  // X-style "new posts" pill: other people's posts are counted, not pushed into the list while
  // you read, and nobody's feed reloads because someone else posted (that would be 1,000 reloads
  // per post with 1,000 people online).
  const [newPostsCount, setNewPostsCount] = useState(0)
  const likingPendingRef = useRef<Set<string>>(new Set())
  const likeDesiredRef = useRef<Map<string, boolean>>(new Map())
  const bookmarkPendingRef = useRef<Set<string>>(new Set())
  const bookmarkDesiredRef = useRef<Map<string, boolean>>(new Map())
  
  const supabase = createClient()
  /** The Posts tab of a profile: the only place where a pinned post comes first */
  const onProfile = !!userIdFilter && !highlightsOnlyFilter
  // A profile repeats the same moving avatar on every post, which made swiping between its tabs stutter
  const stillAvatars = !!(userIdFilter || likedByFilter || commentedByFilter)

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (!(event.target as Element).closest('.post-menu-container')) {
        setOpenMenuId(null)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  // Muted and blocked people, kept in this browser
  useEffect(() => {
    if (!currentUserId) return
    const load = () => {
      const next = hiddenUsers(currentUserId)
      // Unchanged list: keep the old one, a new array would redraw every post each time the feed is shown again
      setHiddenUserIds(prev => (prev.length === next.length && next.every((id, i) => id === prev[i]) ? prev : next))
    }
    load()
    return onHiddenUsers(load)
  }, [currentUserId])

  // Edited, pinned or deleted anywhere in the app
  useEffect(() => onPostChange(ch => setPosts(prev => pinnedFirst(applyPostChange(prev, ch), onProfile))), [onProfile])

  useEffect(() => {
    // Check client cache on mount or filter switch
    const entry = getCacheEntry<Post[]>(currentFeedKey, 30_000, currentUserIdProp || currentUserId)
    const isMainTimeline = !userIdFilter && !savedOnlyFilter && !likedByFilter && !commentedByFilter && !followingOnlyFilter && !collegeOnlyFilter && !opportunitiesOnlyFilter && !eventsOnlyFilter
    if (entry && entry.data && entry.data.length > 0) {
      setPosts(entry.data)
      setIsLoading(false)
      // If stale or if this is the main feed and has suspiciously few posts (< 4), revalidate in background
      if (entry.isStale || (isMainTimeline && entry.data.length < 4)) {
        if (isTabOpen(rootRef.current)) fetchPosts(false)
        else outdated.current = true
      }
    } else {
      fetchPosts(true)
    }
    
    // Instant local optimistic update when a post is created from right sidebar or mobile drawer
    const handlePostCreated = (e: Event) => {
      const customEvent = e as CustomEvent
      const open = isTabOpen(rootRef.current)
      if (customEvent.detail && (open || isMainTimeline || userIdFilter)) {
        if (userIdFilter && customEvent.detail.user_id !== userIdFilter) return
        setPosts(prev => {
          if (prev.some(p => p.id === customEvent.detail.id)) return prev
          return [customEvent.detail, ...prev]
        })
      }
      if (open) fetchPosts(false)
      else outdated.current = true
    }

    window.addEventListener('post-created', handlePostCreated)

    // Pull-to-refresh / refresh button on the home feed
    const handleRefresh = (e: Event) => {
      if (!isTabOpen(rootRef.current)) { outdated.current = true; return }
      const done = (e as CustomEvent<{ done?: () => void }>).detail?.done
      setNewPostsCount(0)
      fetchPosts(false).finally(() => done?.())
    }
    window.addEventListener('trackr:feed-refresh', handleRefresh)

    // Swiped or tapped to: show likes and edits made in the other tabs, and load again if the list is old
    const offOpened = onTabOpened(() => {
      if (!isTabOpen(rootRef.current)) return
      const saved = getCacheEntry<Post[]>(currentFeedKey, 30_000, currentUserIdProp || currentUserId)
      if (saved?.data.length) setPosts(saved.data)
      if (outdated.current || saved?.isStale) { outdated.current = false; fetchPosts(false) }
    })

    const offLive = onFeedLive({
      post: payload => {
        const me = currentUserIdProp || currentUserId
        const row = (payload.new || {}) as any
        const old = (payload.old || {}) as any
        if (payload.eventType === 'INSERT') {
          if (!row.id || row.user_id === me) return // own posts arrive via 'post-created'
          // Someone reposted or quoted a post on this screen: its number moves right away
          const sharedId = repostIdOf(row) || quoteIdOf(row)
          if (sharedId) {
            const field = repostIdOf(row) ? 'reposts_count' : 'quotes_count'
            setPosts(prev => prev.map(p => p.id === sharedId ? { ...p, [field]: (p[field] || 0) + 1 } : p))
          }
          if (userIdFilter && row.user_id !== userIdFilter) return
          if (savedOnlyFilter || likedByFilter || commentedByFilter) return
          setNewPostsCount(n => n + 1)
        } else if (payload.eventType === 'DELETE') {
          if (old.id) setPosts(prev => prev.filter(p => p.id !== old.id))
        } else if (payload.eventType === 'UPDATE' && row.id) {
          // Patch the edited fields in place; counts and author stay as they are
          setPosts(prev => prev.map(p => p.id === row.id
            ? { ...p, content: row.content ?? p.content, image_url: row.image_url ?? (p as any).image_url, tags: row.tags ?? (p as any).tags } as Post
            : p))
        }
      },
    })

    return () => {
      window.removeEventListener('post-created', handlePostCreated)
      window.removeEventListener('trackr:feed-refresh', handleRefresh)
      offOpened()
      offLive()
    }
  }, [currentFeedKey, userIdFilter, savedOnlyFilter, likedByFilter, commentedByFilter, followingOnlyFilter, collegeOnlyFilter, opportunitiesOnlyFilter, eventsOnlyFilter, sortBy, currentUserIdProp])

  // Other people's comments: while this list is on screen and someone looks at it, its comment numbers are read again every 30 to 40 seconds
  const shownIds = useRef<string[]>([])
  useEffect(() => { shownIds.current = posts.slice(0, 30).map(p => p.id) }, [posts])
  useEffect(() => whileActive(() => {
    const read = async () => {
      const ids = shownIds.current
      if (!ids.length || !someoneHere() || document.visibilityState !== 'visible' || !navigator.onLine || !isTabOpen(rootRef.current) || !rootRef.current?.getClientRects().length) return
      const { data } = await createClient().from('posts').select('id, comments(count)').in('id', ids)
      if (!data) return
      const now = new Map(data.map(row => [row.id as string, countOf(row.comments as { count: number }[])]))
      const moved = (p: Post) => now.has(p.id) && now.get(p.id) !== ((p as Post & { comments_count?: number }).comments_count || 0)
      setPosts(prev => prev.some(moved) ? prev.map(p => moved(p) ? applyCommentCount(p, { postId: p.id, count: now.get(p.id) }) : p) : prev)
    }
    const every = setInterval(read, 30_000 + Math.random() * 10_000)
    return () => clearInterval(every)
  }), [])

  // Reposts and quotes made anywhere in the app (this list, the post page, the quote screen)
  useEffect(() => onCommentCount(ch => setPosts(prev => prev.map(p => applyCommentCount(p, ch)))), [])
  useEffect(() => onRepostChange(ch => {
    setPosts(prev => prev
      .map(p => applyRepostChange(p, ch))
      // On your own profile an undone repost leaves the list; elsewhere the post stays put while you read
      .filter(p => !(ch.reposted === false && userIdFilter === ch.uid && p.id === ch.postId && p.user_id !== ch.uid)))
    if (ch.reposted && userIdFilter === ch.uid) setTimeout(() => fetchPostsRef.current(false), 1200)
  }), [userIdFilter])

  const fetchPosts = async (showLoading = true) => {
    // Offline: keep showing the saved copy, it refreshes when the connection comes back
    if (typeof navigator !== 'undefined' && !navigator.onLine) { setIsLoading(false); return }
    if (showLoading) setIsLoading(true)
    let currentUid: string | null = currentUserIdProp || null;
    if (!currentUid) {
      const { data: userData } = await supabase.auth.getUser()
      currentUid = userData.user?.id || null
    }
    setCurrentUserId(currentUid)

    // Own profile (for the composer avatar etc.) loads alongside the posts, never in front of them
    if (currentUid && (!currentUserProfile || !currentUserProfile.avatar_url)) {
      void supabase
        .from('profiles')
        .select('id, full_name, username, avatar_url, bio, college, consistency_score, last_post_date, streak')
        .eq('id', currentUid)
        .single()
        .then(({ data: profData }: { data: any }) => { if (profData) setCurrentUserProfile(profData) }, () => {})
    }

    let query = supabase
      .from('posts')
      .select(POST_SELECT)
      .eq('mine.user_id', currentUid || NOBODY)
      .order('created_at', { ascending: false })
      .limit(30)
      
    if (userIdFilter) query = query.eq('user_id', userIdFilter)

    if (likedByFilter) {
      const { data: likedRows } = await supabase
        .from('likes')
        .select('post_id')
        .eq('user_id', likedByFilter)
        .order('created_at', { ascending: false })
        .limit(50)
      const postIds = likedRows?.map((r: any) => r.post_id).filter(Boolean) || []
      if (postIds.length > 0) {
        query = query.in('id', postIds)
      } else {
        setPosts([])
        if (showLoading) setIsLoading(false)
        return
      }
    }

    if (commentedByFilter) {
      const { data: commentRows } = await supabase
        .from('comments')
        .select('post_id')
        .eq('user_id', commentedByFilter)
        .order('created_at', { ascending: false })
        .limit(50)
      const postIds = Array.from(new Set((commentRows?.map((r: any) => r.post_id) || []).filter(Boolean)))
      if (postIds.length > 0) {
        query = query.in('id', postIds)
      } else {
        setPosts([])
        if (showLoading) setIsLoading(false)
        return
      }
    }

    if (savedOnlyFilter && currentUid) {
      const { data: bookmarkRows } = await supabase
        .from('bookmarks')
        .select('post_id')
        .eq('user_id', currentUid)
        .order('created_at', { ascending: false })
        .limit(50)
      const postIds = bookmarkRows?.map((r: any) => r.post_id).filter(Boolean) || []
      if (postIds.length > 0) {
        query = query.in('id', postIds)
      } else {
        setPosts([])
        if (showLoading) setIsLoading(false)
        return
      }
    }

    if (followingOnlyFilter && currentUid) {
      const { data: followData } = await supabase
        .from('follows')
        .select('following_id')
        .eq('follower_id', currentUid)
      
      const followingIds = followData?.map((f: any) => f.following_id) || []
      
      if (followingIds.length > 0) {
        query = query.in('user_id', followingIds)
      } else {
        setPosts([])
        setIsLoading(false)
        return
      }
    }

    if (collegeOnlyFilter && currentUid) {
      const { data: me } = await supabase.from('profiles').select('college').eq('id', currentUid).single()
      const college = me?.college
      if (!college) {
        setPosts([])
        setIsLoading(false)
        return
      }
      // The database picks the posts by the author's college; a list of everyone there would not fit in the address
      query = supabase
        .from('posts')
        .select(POST_SELECT.replace('posts_user_id_fkey(', 'posts_user_id_fkey!inner('))
        .eq('mine.user_id', currentUid)
        .eq('profiles.college', college)
        .order('created_at', { ascending: false })
        .limit(30) as unknown as typeof query
    }
    
    // The pinned post can be older than the newest 30
    const pinned = onProfile
      ? supabase
          .from('posts')
          .select(POST_SELECT)
          .eq('mine.user_id', currentUid || NOBODY)
          .eq('user_id', userIdFilter!)
          .contains('tags', [PIN_TAG])
          .limit(1)
          .then((r: { data: any[] | null }) => r.data?.[0], () => undefined)
      : undefined
    const { data, error } = await query
    const pinnedRow = await pinned
    if (data && pinnedRow && !data.some((p: any) => p.id === pinnedRow.id)) data.push(pinnedRow)

    if (error) {
      console.error("Error fetching posts:", error)
      setIsLoading(false)
      return
    }

    // Build raw post map to resolve quotes and reposts
    const rawPostMap = new Map<string, any>()
    data.forEach((p: any) => rawPostMap.set(p.id, p))

    // Collect any missing referenced IDs (for quotes or pure reposts)
    const missingIds = new Set<string>()
    data.forEach((p: any) => {
      const quotedId = quoteIdOf(p)
      if (quotedId && !rawPostMap.has(quotedId)) {
        missingIds.add(quotedId)
      }

      const repostId = repostIdOf(p)
      if (repostId && !rawPostMap.has(repostId)) {
        missingIds.add(repostId)
      }
    })

    // Quoted/reposted originals and the repost numbers are independent: fetch them together
    const onScreenIds = [...data.map((p: any) => p.id), ...Array.from(missingIds)]

    const [missingResult, repostInfo] = await Promise.all([
      missingIds.size > 0
        ? supabase
            .from('posts')
            .select(POST_SELECT)
            .eq('mine.user_id', currentUid || NOBODY)
            .in('id', Array.from(missingIds))
            .then((r: any) => r, () => ({ data: null }))
        : Promise.resolve({ data: null }),
      fetchRepostInfo(supabase, onScreenIds, currentUid),
    ])

    if (missingResult?.data) {
      missingResult.data.forEach((mp: any) => rawPostMap.set(mp.id, mp))
    }
    const shares = (id: string) => {
      const i = repostInfo.get(id)
      return { reposts_count: i?.reposts || 0, quotes_count: i?.quotes || 0, user_has_reposted: !!i?.mine }
    }
    const quoted = (p: any) => {
      const id = quoteIdOf(p)
      return { quoted_post_id: id, quoted_post: id ? rawPostMap.get(id) || null : null }
    }

    let formattedPosts: Post[] = []

    for (const p of data) {
      const repostId = repostIdOf(p)

      // If pure repost timeline entry:
      if (repostId) {
        const original = rawPostMap.get(repostId)
        if (original) {
          formattedPosts.push({
            ...original,
            feed_item_id: `repost-${p.id}`,
            is_repost: true,
            reposted_by: p.profiles,
            reposted_at: p.created_at,
            ...postNumbers(original, currentUid),
            ...quoted(original),
            ...shares(original.id)
          })
        }
        continue
      }

      // Normal post or quote:
      formattedPosts.push({
        ...p,
        feed_item_id: p.id,
        ...quoted(p),
        ...postNumbers(p, currentUid),
        ...shares(p.id)
      })
    }

    // Deduplicate any accidental duplicate items in formattedPosts
    const seenItemKeys = new Set<string>()
    formattedPosts = formattedPosts.filter(p => {
      const key = p.feed_item_id || (p.is_repost ? `repost-${p.id}-${p.reposted_by?.id || ''}` : p.id)
      if (seenItemKeys.has(key)) return false
      seenItemKeys.add(key)
      return true
    })

    
    if (opportunitiesOnlyFilter) {
      formattedPosts = formattedPosts.filter(p => {
        const content = (p.content || '').toLowerCase()
        const tags = (p.tags || []).map((t: string) => t.toLowerCase())
        return (
          p.type === 'Built' ||
          tags.some((t: string) => t.includes('placement') || t.includes('hackathon') || t.includes('internship') || t.includes('dsa') || t.includes('opportunity')) ||
          content.includes('hackathon') || content.includes('internship') || content.includes('placement') || content.includes('offer') || content.includes('opportunity')
        )
      })
    }

    if (eventsOnlyFilter) {
      formattedPosts = formattedPosts.filter(p => {
        const content = (p.content || '').toLowerCase()
        const tags = (p.tags || []).map((t: string) => t.toLowerCase())
        return (
          tags.some((t: string) => t.includes('event') || t.includes('hackathon') || t.includes('workshop') || t.includes('sih') || t.includes('meetup')) ||
          content.includes('hackathon') || content.includes('event') || content.includes('workshop') || content.includes('registrations')
        )
      })
    }

    if (savedOnlyFilter && currentUid) {
      formattedPosts = formattedPosts.filter(p => p.user_has_bookmarked)
    }
    
    if (highlightsOnlyFilter && formattedPosts.length > 0) {
      const topPost = formattedPosts.reduce((prev, current) => ((prev as any).likes_count > (current as any).likes_count) ? prev : current)
      formattedPosts = [topPost]
    }

    // Apply Reddit-style feed sorting (Popular, New, Relevant)
    if (sortBy === 'popular') {
      formattedPosts.sort((a, b) => {
        const scoreA = ((a as any).likes_count || 0) * 2 + ((a as any).comments_count || 0) * 3
        const scoreB = ((b as any).likes_count || 0) * 2 + ((b as any).comments_count || 0) * 3
        if (scoreB !== scoreA) return scoreB - scoreA
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      })
    } else if (sortBy === 'new') {
      formattedPosts.sort((a, b) => {
        // A repost takes the place of the moment it was reposted, not of the original post
        return new Date(b.reposted_at || b.created_at).getTime() - new Date(a.reposted_at || a.created_at).getTime()
      })
    } else if (sortBy === 'relevant') {
      formattedPosts.sort((a, b) => {
        const weightA = (a.type ? 2 : 0) + (liveStreak(a.profiles) > 0 ? 3 : 0) + ((a as any).likes_count || 0)
        const weightB = (b.type ? 2 : 0) + (liveStreak(b.profiles) > 0 ? 3 : 0) + ((b as any).likes_count || 0)
        return weightB - weightA
      })
    }

    formattedPosts = pinnedFirst(mergeReposts(formattedPosts), onProfile)
    // Loaded again and nothing changed: keep the list, drawing every post anew would stutter right after a swipe
    setPosts(prev => (prev.length === formattedPosts.length && JSON.stringify(prev) === JSON.stringify(formattedPosts) ? prev : formattedPosts))
    // Save to client cache with current user isolation
    setCacheEntry(currentFeedKey, formattedPosts, currentUid)
    if (showLoading) setIsLoading(false)

    // Pins used to be kept only in this browser: put yours on the post, so everyone sees it
    if (onProfile && userIdFilter === currentUid) {
      const key = `pinned_post_${currentUid}`
      const local = localStorage.getItem(key)
      const old = local && !pinnedRow ? formattedPosts.find(p => p.id === local && p.user_id === currentUid) : null
      if (local) localStorage.removeItem(key)
      if (old) void setPinned(old, true, true)
    }
  }

  const fetchPostsRef = useRef(fetchPosts)
  useEffect(() => { fetchPostsRef.current = fetchPosts })

  const toggleLike = async (postId: string, currentlyLiked: boolean) => {
    const uid = currentUserId || currentUserIdProp
    if (!uid) {
      window.location.href = '/auth'
      return
    }

    // 1. Instant optimistic update
    setPosts(prev => prev.map(p => {
      if (p.id === postId) {
        const currentCount = (p as any).likes_count || 0
        return {
          ...p,
          user_has_liked: !currentlyLiked,
          likes_count: Math.max(0, currentCount + (currentlyLiked ? -1 : 1))
        }
      }
      return p
    }))

    // Update client cache for all tabs optimistically
    mutateAllFeedCaches(cachedPosts => cachedPosts.map(p => {
      if (p.id === postId) {
        const currentCount = (p as any).likes_count || 0
        return {
          ...p,
          user_has_liked: !currentlyLiked,
          likes_count: Math.max(0, currentCount + (currentlyLiked ? -1 : 1))
        }
      }
      return p
    }))

    // 2. Persist. Every tap flips the heart at once; the database catches up with the latest choice.
    // (A tap while a save was still running used to be ignored, so like-then-unlike left a like.)
    likeDesiredRef.current.set(postId, !currentlyLiked)
    if (likingPendingRef.current.has(postId)) return
    likingPendingRef.current.add(postId)
    let saved = currentlyLiked
    const post = posts.find(p => p.id === postId)
    try {
      while (likeDesiredRef.current.get(postId) !== saved) {
        const want = likeDesiredRef.current.get(postId) as boolean
        if (!want) {
          const { error } = await supabase.from('likes').delete().eq('post_id', postId).eq('user_id', uid)
          if (error) throw error
          untell('like', postId)
          if (post && post.user_id !== uid) {
            await supabase.from('notifications').delete()
              .eq('user_id', post.user_id).eq('actor_id', uid).eq('type', 'like').eq('post_id', postId)
              .then(() => {}, () => {})
          }
        } else {
          const { error } = await supabase.from('likes').insert({ post_id: postId, user_id: uid })
          if (error && (error as any).code !== '23505') throw error
          if (post && post.user_id !== uid) {
            tell('like', postId)
            await supabase.from('notifications').insert({
              user_id: post.user_id, actor_id: uid, type: 'like', post_id: postId, is_read: false
            }).then(() => {}, () => {})
          }
        }
        saved = want
      }
    } catch (err) {
      console.error("Like toggle error:", err)
      // Put the heart back to what is really saved
      likeDesiredRef.current.set(postId, saved)
      setPosts(prev => prev.map(p => {
        if (p.id !== postId || !!(p as any).user_has_liked === saved) return p
        const currentCount = (p as any).likes_count || 0
        return { ...p, user_has_liked: saved, likes_count: Math.max(0, currentCount + (saved ? 1 : -1)) }
      }))
    } finally {
      likingPendingRef.current.delete(postId)
    }
  }

  const toggleBookmark = async (postId: string, currentlyBookmarked: boolean) => {
    if (!currentUserId) return
    setPosts(prev => prev.map(p => {
      if (p.id === postId) {
        return { 
          ...p, 
          user_has_bookmarked: !currentlyBookmarked,
          bookmarks_count: (p as any).bookmarks_count + (currentlyBookmarked ? -1 : 1)
        }
      }
      return p
    }))

    mutateAllFeedCaches(cachedPosts => cachedPosts.map(p => {
      if (p.id === postId) {
        return {
          ...p,
          user_has_bookmarked: !currentlyBookmarked,
          bookmarks_count: ((p as any).bookmarks_count || 0) + (currentlyBookmarked ? -1 : 1)
        }
      }
      return p
    }))

    // Same as likes: rapid taps all count, saves run one at a time towards the latest choice
    bookmarkDesiredRef.current.set(postId, !currentlyBookmarked)
    if (bookmarkPendingRef.current.has(postId)) return
    bookmarkPendingRef.current.add(postId)
    let saved = currentlyBookmarked
    try {
      while (bookmarkDesiredRef.current.get(postId) !== saved) {
        const want = bookmarkDesiredRef.current.get(postId) as boolean
        const { error } = want
          ? await supabase.from('bookmarks').insert({ post_id: postId, user_id: currentUserId })
          : await supabase.from('bookmarks').delete().match({ post_id: postId, user_id: currentUserId })
        if (error && (error as any).code !== '23505') throw error
        saved = want
      }
    } catch (err) {
      console.error("Bookmark toggle error:", err)
      bookmarkDesiredRef.current.set(postId, saved)
      setPosts(prev => prev.map(p => p.id === postId ? { ...p, user_has_bookmarked: saved } as Post : p))
    } finally {
      bookmarkPendingRef.current.delete(postId)
    }
  }

  const handleSharePost = async (post: Post) => {
    const postUrl = `${window.location.origin}/post/${post.id}`
    const shareData = {
      title: `${post.profiles?.full_name || 'A user'} shared a progress update on Trackr`,
      text: extractCleanPlainText(post.content).substring(0, 100) + '...',
      url: postUrl
    }
    
    if (navigator.share && navigator.canShare && navigator.canShare(shareData)) {
      try {
        await navigator.share(shareData)
      } catch (err) {
        console.warn("Share failed or cancelled:", err)
      }
    } else {
      await copyPostLink(post)
    }
  }

  const askAbout = (kind: 'delete' | 'report' | 'block', post: Post) => { setAsk({ kind, post }); setAsking(true) }

  const menuItems = (post: Post): PostMenuItem[] => {
    const icon = "w-[19px] h-[19px]"
    const pick = (fn: () => void) => () => { setOpenMenuId(null); fn() }
    const copyItems: PostMenuItem[] = [
      { key: 'copy', label: 'Copy text', icon: <Copy className={icon} />, onSelect: pick(() => void copyPostText(post)) },
      { key: 'link', label: 'Copy link', icon: <Link2 className={icon} />, onSelect: pick(() => void copyPostLink(post)) },
    ]
    // A picture on its own has no text to copy
    if (!extractCleanPlainText(post.content)) copyItems.shift()
    if (post.user_id === currentUserId) {
      const pinned = isPinned(post)
      return [
        { key: 'edit', label: 'Edit post', icon: <Edit2 className={icon} />, onSelect: pick(() => openEditPost(post)) },
        { key: 'pin', label: pinned ? 'Unpin from profile' : 'Pin to profile', icon: <Pin className={`${icon} ${pinned ? 'fill-current' : ''}`} />, onSelect: pick(() => void setPinned(post, !pinned)) },
        ...copyItems,
        { key: 'delete', label: 'Delete post', danger: true, icon: <Trash2 className={icon} />, onSelect: pick(() => askAbout('delete', post)) },
      ]
    }
    const handle = getUserHandle(post.profiles)
    const saved = !!post.user_has_bookmarked
    return [
      { key: 'save', label: saved ? 'Remove from saved' : 'Save post', icon: <Bookmark className={`${icon} ${saved ? 'fill-current' : ''}`} />, onSelect: pick(() => void toggleBookmark(post.id, saved)) },
      ...copyItems,
      { key: 'mute', label: `Mute ${handle}`, icon: <BellOff className={icon} />, onSelect: pick(() => { if (currentUserId) void hideUser('muted', currentUserId, post.user_id, handle) }) },
      { key: 'block', label: `Block ${handle}`, danger: true, icon: <UserX className={icon} />, onSelect: pick(() => askAbout('block', post)) },
      { key: 'report', label: 'Report post', danger: true, icon: <Flag className={icon} />, onSelect: pick(() => askAbout('report', post)) },
    ]
  }

  const showNewPosts = () => {
    setNewPostsCount(0)
    visibleScroller()?.scrollTo({ top: 0, behavior: 'smooth' })
    window.scrollTo({ top: 0, behavior: 'smooth' })
    fetchPosts(false)
  }

  return (
    <>
    {newPostsCount > 0 && (
      <div className="sticky top-[116px] md:top-[62px] in-data-[pager=paged]:md:top-[9px] in-data-[pager=flow]:top-2 in-data-[pager=flow]:md:top-2 z-20 h-0 flex justify-center pointer-events-none">
        <button
          onClick={showNewPosts}
          className="pointer-events-auto mt-2 inline-flex items-center gap-1.5 h-9 pl-3 pr-4 rounded-full bg-violet-600 text-white text-[14px] font-semibold shadow-[0_4px_14px_rgba(124,58,237,0.35)] active:scale-95 transition-transform animate-in fade-in slide-in-from-top-2 duration-200"
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
          {newPostsCount === 1 ? '1 new post' : `${newPostsCount > 20 ? '20+' : newPostsCount} new posts`}
        </button>
      </div>
    )}
    <div ref={rootRef} className={`bg-white dark:bg-[#000000] pb-28 md:pb-8 ${isJourneyMode ? 'pl-2' : ''}`}>
      {isLoading ? (
        <FeedListSkeleton count={4} />
      ) : posts.length === 0 ? (
        <FeedEmptyState
          kind={
            followingOnlyFilter ? 'following'
            : collegeOnlyFilter ? 'college'
            : eventsOnlyFilter ? 'events'
            : opportunitiesOnlyFilter ? 'opportunities'
            : savedOnlyFilter ? 'saved'
            : userIdFilter ? 'profile'
            : 'all'
          }
        />
      ) : posts
          .filter(p => !p.removing && !(p.hidden_at && p.user_id !== currentUserId) && !hiddenUserIds.includes(p.user_id) && !(p.is_repost && p.reposters?.every(r => hiddenUserIds.includes(r.id))))
          .filter((post, idx, arr) => {
            const key = post.feed_item_id || (post.is_repost ? `repost-${post.id}-${post.reposted_by?.id || ''}` : post.id)
            return arr.findIndex(p => (p.feed_item_id || (p.is_repost ? `repost-${p.id}-${p.reposted_by?.id || ''}` : p.id)) === key) === idx
          })
          .map((post, index) => {
            const postDate = new Date(post.created_at)
            const dateDisplay = postDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
            const itemKey = post.feed_item_id || (post.is_repost ? `repost-${post.id}-${post.reposted_by?.id || index}` : `${post.id}-${index}`)

            return (
              <div key={itemKey} className={isJourneyMode ? "relative pl-[90px] md:pl-[120px]" : ""}>
                {/* Timeline UI for Journey Mode */}
                {isJourneyMode && (
                  <>
                    {/* Vertical Line */}
                    {index !== posts.length - 1 && (
                      <div className="absolute left-[7px] top-[40px] bottom-[-40px] w-px bg-gray-200 dark:bg-[#2D2B3B] z-0"></div>
                    )}
                    
                    {/* Date & Dot */}
                    <div className="absolute left-0 top-6 flex items-center gap-4 z-10">
                      <div className={`w-4 h-4 rounded-full border-[3px] border-white dark:border-[#0B0A10] shadow-sm shrink-0 ${index === 0 ? 'bg-emerald-400' : 'bg-gray-300 dark:bg-gray-600'}`}></div>
                      <span className="text-[14px] font-bold text-gray-900 dark:text-white whitespace-nowrap">{dateDisplay}</span>
                    </div>
                  </>
                )}

                <article 
                  className={`${openMenuId === post.id ? '' : 'feed-item '}px-3 sm:px-4 md:px-[18px] pt-3 md:pt-3.5 pb-1 md:pb-2 hover:bg-black/[0.015] dark:hover:bg-white/[0.02] transition-colors border-b border-(--post-line) flex flex-col text-left w-full group/card ${isJourneyMode ? 'relative z-10' : ''}`}
                >
              {/* Repost Header Banner: Display "Username reposted" if pure repost */}
              {post.is_repost && !!post.reposters?.length && (
                <div className="flex items-center gap-2 text-[13px] font-bold leading-4 text-[#536471] dark:text-[#71767b] mb-1 ml-5 sm:ml-6 md:ml-7 md:gap-2.5 md:text-[14px]">
                  <Repeat2 className="w-4 h-4 stroke-[2.4] shrink-0" />
                  <Link 
                    href={`/profile/${post.reposters[0].id}`}
                    onClick={(e) => e.stopPropagation()}
                    className="hover:underline hover:text-gray-900 dark:hover:text-white transition-colors truncate"
                  >
                    {repostLine(post.reposters.filter(r => !hiddenUserIds.includes(r.id)), currentUserId)}
                  </Link>
                </div>
              )}

              <div className="flex gap-2.5 sm:gap-3 md:gap-2.5 text-left w-full">
                {/* Left Column: Author Avatar */}
                <Link href={`/profile/${post.user_id}`} className="shrink-0 group">
                  <img 
                    src={(stillAvatars ? stillAvatar(post.profiles?.avatar_url) : smallImage(post.profiles?.avatar_url, 128)) || `https://ui-avatars.com/api/?name=${encodeURIComponent(post.profiles?.full_name || 'User')}&background=7C3AED&color=fff&size=80`} 
                    className="w-9 h-9 sm:w-10 sm:h-10 md:w-11 md:h-11 rounded-full object-cover group-hover:opacity-90 transition-opacity" 
                    alt={post.profiles?.full_name || "Author"} 
                    width={40} 
                    height={40} 
                    loading="lazy" 
                    decoding="async" 
                  />
                </Link>

                {/* Right Column: Post Body, Header, Media, Actions */}
                <div className="flex-1 min-w-0">
                {/* Twitter-style Header Line: Name · @Handle · Time · Category */}
                <div className="flex items-center justify-between gap-1 w-full min-w-0 h-5 md:h-[22px] mb-0.5">
                  <div className="flex items-center gap-1 sm:gap-1.5 min-w-0 flex-1 overflow-hidden flex-nowrap">
                    <Link 
                      href={`/profile/${post.user_id}`} 
                      className="text-[15px] md:text-[16px] leading-5 font-bold text-[#0f1419] dark:text-[#e7e9ea] hover:underline transition-colors truncate shrink min-w-0 max-w-[130px] sm:max-w-none"
                    >
                      {post.profiles?.full_name || 'Anonymous User'}
                    </Link>
                    <span className="shrink-0 flex items-center">
                      <VerifiedBadge level={getBadgeLevel(post.profiles?.consistency_score, post.profiles)} nameOrHandle={post.profiles} size="sm" />
                    </span>
                    <span className="text-[13px] sm:text-[14px] md:text-[16px] text-[#536471] dark:text-[#71767b] font-normal truncate shrink min-w-[20px] max-w-full">
                      {getUserHandle(post.profiles)}
                    </span>
                    <span className="text-[#536471] dark:text-[#71767b] text-[13px] sm:text-[14px] md:text-[16px] font-normal shrink-0 select-none">·</span>
                    <Link 
                      href={`/post/${post.id}`}
                      className="text-[13px] sm:text-[14px] md:text-[16px] text-[#536471] dark:text-[#71767b] font-normal hover:underline shrink-0 whitespace-nowrap"
                      title={formatFullDateTime(post.created_at)}
                      suppressHydrationWarning
                      onClick={(e) => e.stopPropagation()}
                    >
                      {formatTimeCompact(post.created_at)}
                    </Link>

                    {post.time_spent && (
                      <span className="hidden sm:inline-flex text-[11px] font-semibold text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-[#1A1A24] px-1.5 py-0.5 rounded-md items-center gap-1 shrink-0">
                        ⏱️ {Math.floor(post.time_spent/60)}h {post.time_spent%60}m
                      </span>
                    )}
                  </div>

                  {/* Header Right: Streak & More Options */}
                  <div className="flex items-center gap-0.5 sm:gap-1 text-gray-400 dark:text-gray-500 shrink-0 ml-auto pl-1">
                    {liveStreak(post.profiles) > 0 && (
                      <StreakBadge days={liveStreak(post.profiles)} className="mr-1 text-[12px]" />
                    )}
                    
                    {onProfile && isPinned(post) && !post.is_repost && (
                      <span className="text-[11px] font-bold text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-900/20 px-1.5 py-0.5 rounded-md flex items-center gap-1 shrink-0">
                        <Pin className="w-3 h-3 fill-current" /> Pinned
                      </span>
                    )}
                    
                    <div className="relative post-menu-container shrink-0">
                      <button 
                        onClick={e => { setMenuUp(opensUp(e.currentTarget, 6)); setMenuButton(e.currentTarget); setMenuPost(post); setOpenMenuId(openMenuId === post.id ? null : post.id) }}
                        aria-expanded={openMenuId === post.id}
                        className="w-9 h-9 -my-2 -mr-2.5 rounded-full flex items-center justify-center text-[#536471] dark:text-[#71767b] hover:text-violet-600 hover:bg-violet-50 dark:hover:bg-violet-950/40 dark:hover:text-violet-400 aria-expanded:text-violet-600 aria-expanded:bg-violet-600/12 dark:aria-expanded:text-violet-400 transition-colors cursor-pointer"
                        aria-label="More options"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>
                      
                      {openMenuId === post.id && !phone && <PostMenu open up={menuUp} onClose={() => setOpenMenuId(null)} items={menuItems(post)} />}
                    </div>
                  </div>
                </div>

                {/* Embedded Hackathon / Opportunity Card */}
                {(post.content?.toLowerCase().includes('sih') || post.content?.toLowerCase().includes('smart india hackathon') || post.tags?.some((t: string) => t.toLowerCase().includes('sih') || t.toLowerCase().includes('hackathon'))) && (
                  <div className="my-2 rounded-2xl p-3.5 bg-gradient-to-r from-[#0C0A1D] via-[#1A1138] to-[#2E1854] text-white border border-violet-800/40 shadow-sm relative overflow-hidden group">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 relative z-10">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/30 flex items-center justify-center shrink-0">
                          <span className="text-lg select-none">💡</span>
                        </div>
                        <div>
                          <h4 className="font-bold text-[13.5px] text-white">Smart India Hackathon 2026</h4>
                          <p className="text-xs text-gray-300 flex items-center gap-1.5 mt-0.5">
                            <span>📅 Mar 1 – Apr 30, 2026</span>
                          </p>
                        </div>
                      </div>

                      <a
                        href="https://www.sih.gov.in/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3.5 py-1.5 rounded-full bg-white text-gray-900 font-bold text-xs hover:bg-violet-50 transition-colors shadow-sm self-start sm:self-auto flex items-center gap-1 shrink-0"
                      >
                        <span>Register Now</span>
                        <span>→</span>
                      </a>
                    </div>
                  </div>
                )}
        
                {/* Content Section - 15-16px Typography */}
                <div>
                    {post.hidden_at && (
                      <p className="mb-1 text-[14px] leading-5 font-semibold text-[#c81e2b] dark:text-[#ff6b75]">Hidden after reports. Only you can see this post.</p>
                    )}
                    <div className="text-[16px] leading-[22px] text-[#0f1419] dark:text-[#e7e9ea] whitespace-pre-wrap font-normal max-w-2xl">
                      <RichTextRenderer content={post.content} />
                    </div>
                </div>
                
                {/* Compact, Optimized Post Image Attachment (Twitter standard) */}
                {post.image_url && (
                  <div className="mt-2 md:mt-3 mb-0.5 w-fit max-w-full sm:max-w-[504px] md:max-w-full">
                    <div 
                      className="rounded-2xl overflow-hidden border border-[#eff3f4] dark:border-[#2f3336] bg-black/[0.02] dark:bg-white/[0.02] cursor-pointer hover:opacity-95 transition-all shadow-2xs group/img inline-block w-fit max-w-full" 
                      onClick={() => setPreviewImageUrl(post.image_url!)}
                    >
                      <img 
                        src={smallImage(post.image_url, 1080)}
                        alt="Post attachment" 
                        className="block w-auto max-w-full h-auto max-h-[260px] sm:max-h-[320px] md:max-h-[440px] object-contain rounded-2xl transition-transform duration-150 group-hover/img:scale-[1.005]" 
                        loading="lazy" 
                        decoding="async" 
                      />
                    </div>
                  </div>
                )}

                {/* Embedded Quoted Post Card (if Quote Post) */}
                {(post.quoted_post || post.quoted_post_id) && (
                  <EmbeddedQuoteCard 
                    quotedPost={post.quoted_post} 
                    quotedPostId={post.quoted_post_id} 
                    onImageClick={setPreviewImageUrl}
                    hidden={!!post.quoted_post && hiddenUserIds.includes(post.quoted_post.user_id)}
                  />
                )}
                  
                <FirstPostNote post={post} uid={currentUserId} />

                {/* Twitter Action Bar: Comment, Repost, Like, Bookmark, Share */}
                <div className="flex items-center justify-between -mb-0.5 text-[#536471] dark:text-[#71767b] max-w-md -ml-2 md:mt-2 md:mb-0 md:max-w-none md:-mr-2 md:grid md:grid-cols-[1fr_1fr_1fr_auto_auto] md:justify-items-start md:gap-x-1">
                  {/* Comment */}
                  <button 
                    onClick={() => openComments(post)} 
                    aria-label={`Comments, ${(post as any).comments_count || 0}`}
                    className="flex items-center gap-1.5 md:gap-0 text-[14px] font-medium hover:text-violet-600 dark:hover:text-violet-400 group/btn transition-colors cursor-pointer"
                  >
                    <ActionTooltip label="Comment">
                      <div className="p-2 rounded-full group-hover/btn:bg-violet-50 dark:group-hover/btn:bg-violet-950/40 transition-colors">
                        <MessageCircle className="w-[19px] h-[19px]" />
                      </div>
                    </ActionTooltip>
                    <span className={`text-[14px] font-medium leading-none ${(post as any).comments_count ? "" : "md:invisible"}`}>{(post as any).comments_count || 0}</span>
                  </button>

                  {/* Twitter/X Style Repost & Quote Button */}
                  <RepostButton post={post} currentUserId={currentUserId} />

                  {/* Like */}
                  <LikeButton
                    isLiked={Boolean(post.user_has_liked)}
                    likesCount={(post as any).likes_count || 0}
                    onToggle={() => toggleLike(post.id, post.user_has_liked || false)}
                  />

                  {/* Bookmark / Save */}
                  <button 
                    onClick={() => toggleBookmark(post.id, post.user_has_bookmarked || false)} 
                    aria-label={post.user_has_bookmarked ? 'Remove bookmark' : 'Bookmark'}
                    aria-pressed={!!post.user_has_bookmarked}
                    className={`flex items-center gap-1.5 md:gap-0 text-[14px] font-medium hover:text-violet-600 dark:hover:text-violet-400 group/btn transition-colors cursor-pointer ${
                      post.user_has_bookmarked ? 'text-violet-600 dark:text-violet-400' : ''
                    }`}
                  >
                    <ActionTooltip label={post.user_has_bookmarked ? 'Saved' : 'Save'}>
                      <div className="p-2 rounded-full group-hover/btn:bg-violet-50 dark:group-hover/btn:bg-violet-950/40 transition-colors">
                        <Bookmark className={`w-[19px] h-[19px] ${post.user_has_bookmarked ? 'fill-current' : ''}`} />
                      </div>
                    </ActionTooltip>
                  </button>

                  {/* Share */}
                  <button 
                    onClick={() => handleSharePost(post)}
                    aria-label="Share post" 
                    className="flex items-center gap-1.5 md:gap-0 text-[14px] font-medium hover:text-violet-600 dark:hover:text-violet-400 group/btn transition-colors cursor-pointer"
                  >
                    <ActionTooltip label="Share">
                      <div className="p-2 rounded-full group-hover/btn:bg-violet-50 dark:group-hover/btn:bg-violet-950/40 transition-colors">
                        <Share2 className="w-[19px] h-[19px]" />
                      </div>
                    </ActionTooltip>
                  </button>

                </div>

            </div>
          </div>
        </article>
        </div>
      )})}

      {phone && menuPost && <PostMenu open={!!openMenuId} anchor={menuButton} onClose={() => setOpenMenuId(null)} items={menuItems(posts.find(p => p.id === menuPost.id) || menuPost)} />}
      <ConfirmSheet
        open={asking && ask?.kind === 'delete'}
        onClose={() => setAsking(false)}
        heading="Delete this post?"
        body="Its comments and likes go with it. This can't be undone."
        action="Delete"
        onConfirm={() => { setAsking(false); if (ask) void deletePost(ask.post) }}
      />
      <ConfirmSheet
        open={asking && ask?.kind === 'block'}
        onClose={() => setAsking(false)}
        heading={`Block ${ask ? getUserHandle(ask.post.profiles) : ''}?`}
        body={asking ? blockExplained() : ""}
        action="Block"
        onConfirm={() => { setAsking(false); if (ask && currentUserId) void hideUser('blocked', currentUserId, ask.post.user_id, getUserHandle(ask.post.profiles)) }}
      />
      <ReportSheet
        open={asking && ask?.kind === 'report'}
        onClose={() => setAsking(false)}
        label="Report post"
        onPick={reason => { setAsking(false); if (ask && currentUserId) void reportPost(ask.post, currentUserId, reason) }}
      />

      {/* Full-Screen Image Preview Modal */}
      <ImagePreviewModal
        imageUrl={previewImageUrl}
        isOpen={!!previewImageUrl}
        onClose={() => setPreviewImageUrl(null)}
      />

    </div>
    </>
  )
}


const EMPTY_COPY: Record<string, { title: string; body: string; href?: string; cta?: string }> = {
  following: { title: 'Your Following feed is empty', body: 'Follow a few students and their progress will show up here.', href: '/explore', cta: 'Find students' },
  college: { title: 'Nothing from your college yet', body: 'Posts from students at your college appear here. Make sure your college is set on your profile.', href: '/profile', cta: 'Edit profile' },
  events: { title: 'No event posts yet', body: 'Posts about hackathons, workshops and meetups show up here.' },
  opportunities: { title: 'No opportunity posts yet', body: 'Posts about internships, placements and hackathons show up here.' },
  saved: { title: 'Nothing saved yet', body: 'Tap the bookmark on any post to keep it here.' },
  profile: { title: 'No posts yet', body: 'Progress shared here will show on this profile.' },
  all: { title: 'No progress shared yet', body: 'Be the first to post what you learned today.' },
}

function FeedEmptyState({ kind }: { kind: keyof typeof EMPTY_COPY }) {
  const copy = EMPTY_COPY[kind] || EMPTY_COPY.all
  return (
    <div className="text-center px-6 py-16">
      <p className="text-[17px] font-bold text-[#0f1419] dark:text-[#e7e9ea]">{copy.title}</p>
      <p className="mt-1.5 text-[15px] text-[#536471] dark:text-[#71767b] max-w-sm mx-auto">{copy.body}</p>
      {copy.href && copy.cta && (
        <Link
          href={copy.href}
          className="mt-5 inline-flex items-center h-10 px-5 rounded-full bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold transition-colors"
        >
          {copy.cta}
        </Link>
      )}
    </div>
  )
}
