'use client'

import { openPage } from "@/lib/overlay-history"
import { smallImage } from "@/lib/small-image"
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Code2, MessageSquareQuote } from 'lucide-react'
import type { Post } from '@/lib/supabase/types'
import { VerifiedBadge } from '@/components/ui/verified-badge'
import { getBadgeLevel } from '@/lib/utils/streak'
import { getUserHandle } from '@/lib/utils/user'
import { formatTimeCompact, formatFullDateTime } from '@/lib/utils/date'
import { extractCleanPlainText } from '@/lib/utils/text'
import { stillAvatar } from '@/lib/still-avatar'
import { quoteIdOf } from '@/lib/reposts'
import { createClient } from '@/lib/supabase/client'

interface EmbeddedQuoteCardProps {
  quotedPost?: Post | null
  quotedPostId?: string | null
  onImageClick?: (imageUrl: string) => void
  /** Off in the quote screen, where the card is only a preview */
  interactive?: boolean
  /** The author is someone you muted or blocked */
  hidden?: boolean
  /** The post around it has a picture of its own. Two big pictures in a row fill the whole screen, so this one becomes small */
  besidePicture?: boolean
}

const shell = 'mt-2 mb-0.5 rounded-2xl border border-[#cfd9de] dark:border-[#2f3336] overflow-hidden text-left'

/** The post inside a quote. A tap opens it, as on X; long text can also be read in place. */
export function EmbeddedQuoteCard({ quotedPost, quotedPostId, onImageClick, interactive = true, hidden = false, besidePicture = false }: EmbeddedQuoteCardProps) {
  const [fetched, setFetched] = useState<{ id: string; post: Post | null } | null>(null)
  const [expanded, setExpanded] = useState(false)

  useEffect(() => {
    if (quotedPost || !quotedPostId) return
    let live = true
    createClient()
      .from('posts')
      .select('*, profiles!posts_user_id_fkey(id, full_name, username, avatar_url, bio, college, consistency_score, last_post_date, streak)')
      .eq('id', quotedPostId)
      .maybeSingle()
      .then(({ data }: { data: Post | null }) => { if (live) setFetched({ id: quotedPostId, post: data }) })
    return () => { live = false }
  }, [quotedPost, quotedPostId])

  const post = quotedPost || (fetched?.id === quotedPostId ? fetched?.post : undefined)

  if (post === undefined && quotedPostId) {
    return (
      <div className={`${shell} p-3 animate-pulse`} aria-hidden="true">
        <div className="flex items-center gap-2 mb-2.5">
          <div className="w-5 h-5 rounded-full bg-[#eff3f4] dark:bg-[#202327]" />
          <div className="w-28 h-3 rounded bg-[#eff3f4] dark:bg-[#202327]" />
        </div>
        <div className="w-3/4 h-3 rounded bg-[#eff3f4] dark:bg-[#202327]" />
      </div>
    )
  }

  if (!post || hidden) {
    return (
      <div className={`${shell} px-3 py-3 bg-[#f7f9f9] dark:bg-[#16181c] text-[14px] text-[#536471] dark:text-[#71767b]`}>
        {hidden ? 'This post is from someone you muted or blocked.' : 'This post is unavailable. It may have been deleted.'}
      </div>
    )
  }

  const name = post.profiles?.full_name || 'Student'
  const avatar = stillAvatar(post.profiles?.avatar_url) || `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=7C3AED&color=fff&size=80`
  const code = post.content?.match(/```([a-zA-Z0-9_#+-]*)[^\n]*\n([\s\S]*?)```/)
  const text = extractCleanPlainText((post.content || '').replace(/```[\s\S]*?```/g, '')).replace(/https?:\/\/(www\.)?/gi, '')
  const long = text.length > 280 || text.split('\n').length > 6
  const open = () => openPage(`/post/${post.id}`)
  const small = besidePicture && !!post.image_url
  const openPicture = (e: React.MouseEvent) => {
    if (!interactive || !onImageClick) return
    e.stopPropagation()
    onImageClick(post.image_url!)
  }
  const quotesAnother = quoteIdOf(post) && (
    <p className={`${small ? 'mt-0.5' : 'mt-2'} flex items-center gap-1.5 text-[13px] text-[#536471] dark:text-[#71767b]`}><MessageSquareQuote className="w-3.5 h-3.5 shrink-0" /> Quotes another post</p>
  )

  return (
    <div
      role={interactive ? 'link' : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-label={interactive ? `Quoted post by ${name}` : undefined}
      onClick={e => {
        if (!interactive || window.getSelection()?.toString()) return
        e.stopPropagation()
        open()
      }}
      onKeyDown={e => { if (interactive && e.key === 'Enter' && e.target === e.currentTarget) open() }}
      className={`${shell} ${interactive ? 'cursor-pointer transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.03] active:bg-black/[0.04] dark:active:bg-white/[0.05]' : ''}`}
    >
      <div className="px-3 md:px-3.5 pt-2.5 pb-3">
        <div className="flex items-center gap-1 min-w-0 text-[14px] md:text-[16px] leading-5">
          <AuthorLink href={interactive ? `/profile/${post.user_id}` : null} className="flex items-center gap-1.5 min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element -- avatars come from several hosts */}
            <img src={avatar} alt="" width={20} height={20} className="w-5 h-5 md:w-6 md:h-6 rounded-full object-cover shrink-0" loading="lazy" decoding="async" />
            <span className="font-bold text-[#0f1419] dark:text-[#e7e9ea] truncate">{name}</span>
          </AuthorLink>
          <span className="shrink-0 flex"><VerifiedBadge level={getBadgeLevel(post.profiles?.consistency_score, post.profiles)} nameOrHandle={post.profiles} size="xs" /></span>
          <span className="text-[#536471] dark:text-[#71767b] truncate min-w-[24px] shrink-[3]">{getUserHandle(post.profiles)}</span>
          {post.created_at && (
            <span className="text-[#536471] dark:text-[#71767b] shrink-0" title={formatFullDateTime(post.created_at)} suppressHydrationWarning>
              · {formatTimeCompact(post.created_at)}
            </span>
          )}
        </div>

        {small ? (
          <div className="mt-2 flex items-start gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- user uploads of unknown size */}
            <img
              src={smallImage(post.image_url!, 384)}
              alt="Picture in the quoted post"
              width={88}
              height={88}
              loading="lazy"
              decoding="async"
              onClick={openPicture}
              className="w-[88px] h-[88px] md:w-[104px] md:h-[104px] rounded-xl object-cover shrink-0 bg-[#eff3f4] dark:bg-[#202327]"
            />
            <div className="min-w-0 flex-1">
              {text
                ? <p className={`text-[15px] md:text-[16px] leading-[22px] text-[#0f1419] dark:text-[#e7e9ea] whitespace-pre-line [overflow-wrap:anywhere] ${code || quotesAnother ? 'line-clamp-3' : 'line-clamp-4'}`}>{text.replace(/\n\s*\n/g, '\n')}</p>
                : !code && !quotesAnother && <p className="text-[15px] leading-[22px] text-[#536471] dark:text-[#71767b]">Photo</p>}
              {code && <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-[#536471] dark:text-[#71767b]"><Code2 className="w-3.5 h-3.5 shrink-0" /> {code[1] ? `${code[1].toUpperCase()} code` : 'Code'}</p>}
              {!code && quotesAnother}
            </div>
          </div>
        ) : (
          <>
          {text && (
            <p className={`mt-1 text-[15px] md:text-[16px] leading-[1.4] md:leading-[22px] text-[#0f1419] dark:text-[#e7e9ea] whitespace-pre-wrap [overflow-wrap:anywhere] ${long && !expanded ? 'line-clamp-5' : ''}`}>{text}</p>
          )}
          {long && interactive && (
            <button
              type="button"
              onClick={e => { e.stopPropagation(); setExpanded(v => !v) }}
              className="mt-0.5 py-1 text-[14px] font-medium text-violet-600 dark:text-violet-400 hover:underline cursor-pointer"
            >
              {expanded ? 'Show less' : 'Show more'}
            </button>
          )}

          {code && (
            <div className="mt-2 rounded-xl bg-[#1e1e2e] text-[#cdd6f4] px-3 py-2.5 overflow-hidden">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[#a6adc8] mb-1.5"><Code2 className="w-3.5 h-3.5" />{(code[1] || 'code').toUpperCase()}</p>
              <pre className="font-mono text-[12px] leading-[1.5] line-clamp-4 whitespace-pre-wrap [overflow-wrap:anywhere]">{code[2].trimEnd()}</pre>
            </div>
          )}
          {quotesAnother}
          </>
        )}
      </div>

      {post.image_url && !small && (
        // eslint-disable-next-line @next/next/no-img-element -- user uploads of unknown size
        <img
          src={smallImage(post.image_url, 1080)}
          alt="Picture in the quoted post"
          loading="lazy"
          decoding="async"
          onClick={openPicture}
          className={`block w-full object-cover border-t border-[#eff3f4] dark:border-[#2f3336] ${interactive ? 'max-h-[300px]' : 'max-h-[180px]'}`}
        />
      )}
    </div>
  )
}

function AuthorLink({ href, className, children }: { href: string | null; className: string; children: React.ReactNode }) {
  if (!href) return <span className={className}>{children}</span>
  return <Link href={href} onClick={e => e.stopPropagation()} className={`${className} hover:underline`}>{children}</Link>
}
