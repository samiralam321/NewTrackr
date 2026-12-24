'use client'

import { goBack } from "@/lib/nav/back"
import { smallImage } from "@/lib/small-image"
import { StreakBadge } from "@/components/ui/streak-flame"
import React, { useEffect, useState, useRef } from 'react'
import { Post } from '@/lib/supabase/types'
import { ArrowLeft, MessageCircle, Bookmark, Share2 } from 'lucide-react'
import { flushSync } from 'react-dom'
import Link from 'next/link'
import { CommentComposer, type ComposerHandle, type Target } from '@/components/comments/comment-composer'
import { CommentList } from '@/components/comments/comment-list'
import { FirstPostNote } from '@/components/dashboard/first-post-parts'
import { openComments, reveal, seedCount, useThread, type ThreadComment } from '@/lib/comments'
import { layoutWidth } from '@/lib/layout-width'
import { stillAvatar } from '@/lib/still-avatar'
import { useRouter } from 'next/navigation'
import { VerifiedBadge } from '@/components/ui/verified-badge'
import { getBadgeLevel, liveStreak } from '@/lib/utils/streak'
import { getUserHandle } from '@/lib/utils/user'
import { formatFullDateTime } from '@/lib/utils/date'
import { RichTextRenderer } from '@/components/ui/rich-text-renderer'
import { LikeButton } from '@/components/ui/like-button'
import { RepostButton } from '@/components/ui/repost-button'
import { ActionTooltip } from '@/components/ui/action-tooltip'
import { EmbeddedQuoteCard } from '@/components/dashboard/embedded-quote-card'
import { applyRepostChange, onRepostChange, openRepostActivity } from '@/lib/reposts'
import { ImagePreviewModal } from '@/components/ui/image-preview-modal'
import { createClient } from '@/lib/supabase/client'
import { tell, untell } from '@/lib/push/client'

interface PostDetailClientProps {
  initialPost: Post
  currentUserId: string
  currentUserProfile: any
}

export function PostDetailClient({
  initialPost,
  currentUserId,
  currentUserProfile
}: PostDetailClientProps) {
  const router = useRouter()
  const [post, setPost] = useState<Post>(initialPost)
  const [isLiked, setIsLiked] = useState<boolean>(Boolean(initialPost.user_has_liked))
  const [likesCount, setLikesCount] = useState<number>((initialPost as any).likes_count || 0)
  
  useEffect(() => onRepostChange(ch => setPost(p => applyRepostChange(p, ch))), [])

  const [isBookmarked, setIsBookmarked] = useState<boolean>(Boolean(initialPost.user_has_bookmarked))
  const [target, setTarget] = useState<Target>(null)
  const composerRef = useRef<ComposerHandle>(null)
  const initialComments = (initialPost as Post & { comments_count?: number }).comments_count || 0
  const thread = useThread(initialPost.id)
  const commentsCount = thread.status === 'loading' ? initialComments : thread.count
  useEffect(() => { seedCount(initialPost.id, initialComments) }, [initialPost.id, initialComments])
  const aim = (kind: 'reply' | 'edit', comment: ThreadComment) => {
    if (layoutWidth() < 768) return openComments(post, kind === 'reply' ? { replyTo: comment } : { edit: comment })
    flushSync(() => setTarget({ kind, comment }))
    composerRef.current?.focus()
  }
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null)

  const previewImageUrlRef = useRef<string | null>(null)
  const isLikingInFlightRef = useRef(false)

  const supabase = createClient()

  // Like toggle with in-flight debounce to prevent race conditions
  const handleToggleLike = async () => {
    if (isLikingInFlightRef.current) return
    isLikingInFlightRef.current = true

    const nextLiked = !isLiked
    setIsLiked(nextLiked)
    setLikesCount(prev => Math.max(0, prev + (nextLiked ? 1 : -1)))

    try {
      if (nextLiked) {
        const { error } = await supabase.from('likes').insert({ post_id: post.id, user_id: currentUserId })
        if (error && (error as any).code !== '23505') {
          throw error
        }

        // Send like notification to post author if not self
        if (post.user_id !== currentUserId) {
          tell('like', post.id)
          try {
            await supabase.from('notifications').insert({
              user_id: post.user_id,
              actor_id: currentUserId,
              type: 'like',
              post_id: post.id,
              is_read: false
            })
          } catch (e) {}
        }
      } else {
        const { error } = await supabase.from('likes').delete().eq('post_id', post.id).eq('user_id', currentUserId)
        if (error) throw error
        untell('like', post.id)

        // Automatically clean up like notification on unlike
        if (post.user_id !== currentUserId) {
          try {
            await supabase
              .from('notifications')
              .delete()
              .eq('user_id', post.user_id)
              .eq('actor_id', currentUserId)
              .eq('type', 'like')
              .eq('post_id', post.id)
          } catch (e) {}
        }
      }
    } catch (err) {
      console.warn("Error toggling like:", err)
      // Rollback on genuine error
      setIsLiked(isLiked)
      setLikesCount(prev => Math.max(0, prev + (nextLiked ? -1 : 1)))
    } finally {
      isLikingInFlightRef.current = false
    }
  }

  // Bookmark toggle
  const handleToggleBookmark = async () => {
    const nextBm = !isBookmarked
    setIsBookmarked(nextBm)
    try {
      if (nextBm) {
        await supabase.from('bookmarks').insert({ post_id: post.id, user_id: currentUserId })
      } else {
        await supabase.from('bookmarks').delete().eq('post_id', post.id).eq('user_id', currentUserId)
      }
    } catch (err) {
      console.warn("Error toggling bookmark:", err)
    }
  }

  // Share post
  const handleShare = async () => {
    const postUrl = window.location.href
    if (navigator.share) {
      try {
        await navigator.share({ title: "Trackr Post", url: postUrl })
      } catch (e) {}
    } else {
      await navigator.clipboard.writeText(postUrl)
      alert("Post link copied to clipboard! 🔗")
    }
  }

  const authorName = post.profiles?.full_name || 'User'
  const handle = getUserHandle(post.profiles)
  const badgeLevel = getBadgeLevel(post.profiles?.consistency_score, post.profiles)
  const avatarUrl = smallImage(post.profiles?.avatar_url, 128) || `https://ui-avatars.com/api/?name=${encodeURIComponent(authorName)}&background=7C3AED&color=fff&size=80`

  return (
    <>
      {/* Top Header */}
      <div className="flex items-center gap-6 px-4 py-3 border-b border-[#eff3f4] dark:border-[#2f3336] sticky top-0 z-30 bg-white/90 dark:bg-black/90 backdrop-blur-md shrink-0">
        <button
          type="button"
          onClick={() => goBack(router)}
          className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/[0.06] dark:hover:bg-white/[0.1] text-gray-700 dark:text-gray-300 transition-colors cursor-pointer"
          title="Back"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">
          Post
        </h2>
      </div>

      {/* Main Post Section */}
      <article className="px-4 py-4 border-b border-[#eff3f4] dark:border-[#2f3336]">
        {/* Author Header */}
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link href={`/profile/${post.user_id}`}>
              <img 
                src={avatarUrl} 
                alt={authorName} 
                className="w-11 h-11 rounded-full object-cover shrink-0 hover:opacity-90 transition-opacity" 
              />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <Link href={`/profile/${post.user_id}`} className="font-bold text-[16px] text-gray-900 dark:text-white hover:underline truncate">
                  {authorName}
                </Link>
                <VerifiedBadge level={badgeLevel} nameOrHandle={post.profiles} />
              </div>
              <p className="text-[13px] text-[#536471] dark:text-[#71767b] font-normal truncate">
                {handle}
              </p>
            </div>
          </div>

          {liveStreak(post.profiles) > 0 && (
            <StreakBadge days={liveStreak(post.profiles)} className="text-[13px]" iconClassName="h-4 w-4" />
          )}
        </div>

        {/* Content */}
        <div className="text-[17px] leading-6 text-[#0f1419] dark:text-[#e7e9ea] whitespace-pre-wrap font-normal mb-3">
          <RichTextRenderer content={post.content} />
        </div>

        {/* Image Attachment */}
        {post.image_url && (
          <div className="mt-2 mb-3 rounded-2xl overflow-hidden border border-[#eff3f4] dark:border-[#2f3336] max-h-96 w-fit cursor-pointer" onClick={() => setPreviewImageUrl(post.image_url!)}>
            <img src={smallImage(post.image_url, 1080)} alt="Attachment" className="max-h-96 w-auto object-contain rounded-2xl block" />
          </div>
        )}

        {/* Embedded Quoted Post */}
        {(post.quoted_post || post.quoted_post_id) && (
          <EmbeddedQuoteCard quotedPost={post.quoted_post} quotedPostId={post.quoted_post_id} onImageClick={setPreviewImageUrl} />
        )}

        <FirstPostNote post={post} uid={currentUserId} className="mb-3" />

        {/* Timestamp */}
        <div className="py-3 border-y border-[#eff3f4] dark:border-[#2f3336] text-[14px] text-[#536471] dark:text-[#71767b] font-normal my-2 flex items-center gap-2">
          <span>{formatFullDateTime(post.created_at)}</span>
        </div>

        {/* Reposts and quotes open their lists, like X */}
        {(!!post.reposts_count || !!post.quotes_count || likesCount > 0) && (
          <div className="flex flex-wrap gap-x-5 gap-y-1 pb-3 pt-1 border-b border-[#eff3f4] dark:border-[#2f3336] text-[15px] text-[#536471] dark:text-[#71767b]">
            {!!post.reposts_count && <button type="button" onClick={() => openRepostActivity(post.id, 'reposts')} className="hover:underline cursor-pointer"><b className="text-[#0f1419] dark:text-[#e7e9ea]">{post.reposts_count}</b> {post.reposts_count === 1 ? 'Repost' : 'Reposts'}</button>}
            {!!post.quotes_count && <button type="button" onClick={() => openRepostActivity(post.id, 'quotes')} className="hover:underline cursor-pointer"><b className="text-[#0f1419] dark:text-[#e7e9ea]">{post.quotes_count}</b> {post.quotes_count === 1 ? 'Quote' : 'Quotes'}</button>}
            {likesCount > 0 && <span><b className="text-[#0f1419] dark:text-[#e7e9ea]">{likesCount}</b> {likesCount === 1 ? 'Like' : 'Likes'}</span>}
          </div>
        )}

        {/* Action Bar */}
        <div className="flex items-center justify-around py-1 text-[#536471] dark:text-[#71767b] border-b border-[#eff3f4] dark:border-[#2f3336]">
          <ActionTooltip label="Comment">
            <button 
              type="button" 
              className="flex items-center gap-1.5 p-2 rounded-full hover:bg-violet-50 dark:hover:bg-violet-950/40 hover:text-violet-600 transition-colors cursor-pointer"
              aria-label={`Comments, ${commentsCount}`}
              onClick={() => (layoutWidth() < 768 ? openComments(post, { write: true }) : composerRef.current?.focus())}
            >
              <MessageCircle className="w-5 h-5" />
              <span className={`text-[13px] md:text-[14px] ${commentsCount ? "" : "md:invisible"}`}>{commentsCount}</span>
            </button>
          </ActionTooltip>

          <RepostButton post={post} currentUserId={currentUserId} />

          <LikeButton
            isLiked={isLiked}
            likesCount={likesCount}
            onToggle={handleToggleLike}
          />

          <ActionTooltip label={isBookmarked ? 'Saved' : 'Save'}>
            <button 
              type="button" 
              onClick={handleToggleBookmark} 
              className={`flex items-center gap-1.5 p-2 rounded-full hover:bg-violet-50 dark:hover:bg-violet-950/40 hover:text-violet-600 transition-colors cursor-pointer ${
                isBookmarked ? 'text-violet-600 dark:text-violet-400' : ''
              }`}
            >
              <Bookmark className={`w-5 h-5 ${isBookmarked ? 'fill-current' : ''}`} />
            </button>
          </ActionTooltip>

          <ActionTooltip label="Share">
            <button 
              type="button" 
              onClick={handleShare} 
              className="p-2 rounded-full hover:bg-violet-50 dark:hover:bg-violet-950/40 hover:text-violet-600 transition-colors cursor-pointer"
            >
              <Share2 className="w-5 h-5" />
            </button>
          </ActionTooltip>
        </div>
      </article>

      <div className="flex-1">
        <CommentList post={post} uid={currentUserId} onReply={c => aim('reply', c)} onEdit={c => aim('edit', c)} />
      </div>

      {/* Phones write in the comments screen, which keeps the box above the keyboard */}
      <div className="sticky bottom-0 z-20 shrink-0">
        <div className="hidden md:block">
          <CommentComposer ref={composerRef} post={post} me={currentUserProfile} target={target} onTarget={setTarget} onSent={() => requestAnimationFrame(() => reveal(document.querySelector('main')))} />
        </div>
        <button type="button" onClick={() => openComments(post, { write: true })} className="md:hidden w-full flex items-center gap-2 px-3 py-2 bg-white dark:bg-black border-t border-[#eff3f4] dark:border-[#2f3336] cursor-pointer">
          <img src={stillAvatar(currentUserProfile?.avatar_url) || `https://ui-avatars.com/api/?name=${encodeURIComponent(currentUserProfile?.full_name || 'You')}&background=7C3AED&color=fff&size=80`} alt="" className="w-9 h-9 rounded-full object-cover shrink-0" />
          <span className="flex-1 h-[42px] rounded-full bg-[#eff3f4] dark:bg-[#202327] px-4 flex items-center text-[16px] text-[#536471] dark:text-[#71767b]">Add a comment</span>
        </button>
      </div>

      {/* Image Preview Modal */}
      {previewImageUrl && (
        <ImagePreviewModal
          isOpen={Boolean(previewImageUrl)}
          imageUrl={previewImageUrl}
          onClose={() => setPreviewImageUrl(null)}
        />
      )}

    </>
  )
}
