'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { BottomSheet } from '@/components/ui/smooth-sheet'
import { VerifiedBadge } from '@/components/ui/verified-badge'
import { createClient } from '@/lib/supabase/client'
import type { Post } from '@/lib/supabase/types'
import { onRepostChange, repostIdOf } from '@/lib/reposts'
import { stillAvatar } from '@/lib/still-avatar'
import { getBadgeLevel } from '@/lib/utils/streak'
import { getUserHandle } from '@/lib/utils/user'
import { formatTimeCompact } from '@/lib/utils/date'
import { extractCleanPlainText } from '@/lib/utils/text'

type Tab = 'reposts' | 'quotes'

/** Who reposted a post, and what people said when quoting it. Open it with openRepostActivity(postId). */
export function RepostActivity() {
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<Tab>('reposts')
  const [postId, setPostId] = useState<string | null>(null)
  const [rows, setRows] = useState<{ id: string; list: Post[] | null } | null>(null)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    const onOpen = (e: Event) => {
      const d = (e as CustomEvent<{ postId: string; tab: Tab }>).detail
      setPostId(d.postId); setTab(d.tab); setVersion(v => v + 1); setOpen(true)
    }
    window.addEventListener('trackr:repost-activity', onOpen)
    const off = onRepostChange(() => setRows(null))
    return () => { window.removeEventListener('trackr:repost-activity', onOpen); off() }
  }, [])

  useEffect(() => {
    if (!postId) return
    let live = true
    createClient()
      .from('posts')
      .select('*, profiles!posts_user_id_fkey(id, full_name, username, avatar_url, bio, college, consistency_score, streak)')
      .overlaps('tags', [`repost:${postId}`, `quote:${postId}`])
      .order('created_at', { ascending: false })
      .limit(200)
      .then(({ data, error }: { data: Post[] | null; error: unknown }) => { if (live) setRows({ id: postId, list: error ? null : data || [] }) })
    return () => { live = false }
  }, [postId, version])

  const close = useCallback(() => setOpen(false), [])
  const loaded = rows?.id === postId ? rows : null
  const list = loaded?.list
  const reposts = list?.filter((p, i, a) => repostIdOf(p) && a.findIndex(x => repostIdOf(x) && x.user_id === p.user_id) === i)
  const quotes = list?.filter(p => !repostIdOf(p))
  const shown = tab === 'reposts' ? reposts : quotes

  return (
    <BottomSheet
      open={open}
      onClose={close}
      label="Reposts and quotes"
      zIndex={9990}
      className="h-[72vh] flex flex-col md:h-[70vh] md:w-[560px] md:mx-auto md:bottom-[12vh] md:rounded-[20px]"
    >
      <div role="tablist" className="flex shrink-0 border-b border-[#eff3f4] dark:border-[#2f3336]">
        {(['reposts', 'quotes'] as Tab[]).map(t => {
          const n = (t === 'reposts' ? reposts : quotes)?.length
          return (
            <button key={t} role="tab" type="button" aria-selected={tab === t} onClick={() => setTab(t)} className="relative flex-1 h-12 text-[15px] cursor-pointer hover:bg-black/[0.03] dark:hover:bg-white/[0.04]">
              <span className={tab === t ? 'font-bold text-[#0f1419] dark:text-[#e7e9ea]' : 'font-medium text-[#536471] dark:text-[#71767b]'}>
                {t === 'reposts' ? 'Reposts' : 'Quotes'}{n ? ` ${n}` : ''}
              </span>
              {tab === t && <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-14 h-1 rounded-full bg-violet-600" />}
            </button>
          )
        })}
      </div>

      <div data-sheet-scroll="" className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y">
        {!loaded && [0, 1, 2, 3].map(i => (
          <div key={i} className="flex items-center gap-3 px-4 py-3 animate-pulse" aria-hidden="true">
            <div className="w-10 h-10 rounded-full bg-[#eff3f4] dark:bg-[#202327]" />
            <div className="space-y-2"><div className="w-32 h-3 rounded bg-[#eff3f4] dark:bg-[#202327]" /><div className="w-20 h-3 rounded bg-[#eff3f4] dark:bg-[#202327]" /></div>
          </div>
        ))}
        {loaded && !list && (
          <Empty title="Couldn't load this" body="Check your connection and try again.">
            <button type="button" onClick={() => { setRows(null); setVersion(v => v + 1) }} className="mt-4 h-10 px-5 rounded-full bg-violet-600 text-white text-[14px] font-bold cursor-pointer">Try again</button>
          </Empty>
        )}
        {shown?.length === 0 && (tab === 'reposts'
          ? <Empty title="No reposts yet" body="People who repost this will show up here." />
          : <Empty title="No quotes yet" body="When someone adds their thoughts, you can read them here." />)}
        {shown?.map(p => {
          const name = p.profiles?.full_name || 'Student'
          return (
            <Link key={p.id} href={tab === 'reposts' ? `/profile/${p.user_id}` : `/post/${p.id}`} className="flex gap-3 px-4 py-3 hover:bg-black/[0.03] dark:hover:bg-white/[0.03] active:bg-black/[0.04] dark:active:bg-white/[0.05] border-b border-[#eff3f4] dark:border-[#2f3336] last:border-b-0">
              {/* eslint-disable-next-line @next/next/no-img-element -- avatars come from several hosts */}
              <img src={stillAvatar(p.profiles?.avatar_url) || `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=7C3AED&color=fff&size=80`} alt="" className="w-10 h-10 rounded-full object-cover shrink-0" loading="lazy" />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1 text-[15px] leading-5">
                  <span className="font-bold text-[#0f1419] dark:text-[#e7e9ea] truncate">{name}</span>
                  <span className="shrink-0 flex"><VerifiedBadge level={getBadgeLevel(p.profiles?.consistency_score, p.profiles)} nameOrHandle={p.profiles} size="xs" /></span>
                  <span className="text-[13px] text-[#536471] dark:text-[#71767b] shrink-0">· {formatTimeCompact(p.created_at)}</span>
                </span>
                <span className="block text-[14px] leading-5 text-[#536471] dark:text-[#71767b] truncate">{getUserHandle(p.profiles)}{tab === 'reposts' && p.profiles?.college ? ` · ${p.profiles.college}` : ''}</span>
                {tab === 'quotes' && <span className="mt-1 text-[15px] leading-[1.4] text-[#0f1419] dark:text-[#e7e9ea] whitespace-pre-wrap [overflow-wrap:anywhere] line-clamp-4">{extractCleanPlainText(p.content) || 'Picture'}</span>}
              </span>
            </Link>
          )
        })}
      </div>
    </BottomSheet>
  )
}

function Empty({ title, body, children }: { title: string; body: string; children?: React.ReactNode }) {
  return (
    <div className="px-8 py-14 text-center">
      <p className="text-[17px] font-bold text-[#0f1419] dark:text-[#e7e9ea]">{title}</p>
      <p className="mt-1 text-[15px] text-[#536471] dark:text-[#71767b]">{body}</p>
      {children}
    </div>
  )
}
