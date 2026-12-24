'use client'

import { smallImage } from "@/lib/small-image"
import { hiddenUsers } from "@/lib/post-actions"
import { StreakFlame } from "@/components/ui/streak-flame"
import { PhoneMenuButton } from "@/components/layout/viewer-context"
import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Search, Hash, Flame, X, Users, Loader2, MessageCircle, Heart } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { fetchTrendingTags, normaliseTag, type TrendingTag } from "@/lib/explore/trending"
import { extractCleanPlainText } from "@/lib/utils/text"
import { formatTimeCompact } from "@/lib/utils/date"
import { getBadgeLevel, getCurrentStreak } from "@/lib/utils/streak"
import { getUserHandle } from "@/lib/utils/user"
import { VerifiedBadge } from "@/components/ui/verified-badge"
import { RichTextRenderer } from "@/components/ui/rich-text-renderer"

type ExploreProfile = {
  id: string
  full_name: string | null
  username: string | null
  avatar_url: string | null
  college: string | null
  bio?: string | null
  consistency_score: number | null
  last_post_date?: string | null
}

type ExplorePost = {
  id: string
  content: string
  created_at: string
  tags: string[] | null
  image_url: string | null
  profiles: ExploreProfile | null
  likes: { count: number }[] | null
  comments: { count: number }[] | null
}

const POST_SELECT = `
  id, content, created_at, tags, image_url,
  profiles!posts_user_id_fkey(id, full_name, username, avatar_url, college, consistency_score, last_post_date),
  likes(count),
  comments(count)
`

function fallbackAvatar(p?: ExploreProfile | null) {
  return `https://ui-avatars.com/api/?name=${encodeURIComponent(p?.full_name || 'Student')}&background=7C3AED&color=fff&size=80`
}

/** Profile photo that falls back to initials when the image fails (e.g. Google rate limits) */
function ProfileImage({ profile, className }: { profile?: ExploreProfile | null; className: string }) {
  const [failed, setFailed] = useState(false)
  const src = !failed && profile?.avatar_url ? smallImage(profile.avatar_url, 128) : fallbackAvatar(profile)
  return (
    // eslint-disable-next-line @next/next/no-img-element -- remote avatars from many hosts, with an error fallback
    <img
      src={src}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  )
}

function snippet(content: string, max = 280): { text: string; hasCode: boolean } {
  const hasCode = /```/.test(content)
  const withoutCode = content.replace(/```[\s\S]*?```/g, ' ')
  // Keep the author's line breaks (lists, one link per line); only tidy spaces and blank runs
  const text = extractCleanPlainText(withoutCode)
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  if (text.length <= max) return { text, hasCode }
  // Cut on a word boundary so a link is never left half-written
  const cut = text.slice(0, max)
  const lastSpace = Math.max(cut.lastIndexOf(' '), cut.lastIndexOf('\n'))
  return { text: `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`, hasCode }
}

export function ExploreClient({ initialTag, initialQuery, currentUserId }: { initialTag?: string; initialQuery?: string; currentUserId?: string }) {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()

  const [tag, setTag] = useState<string | null>(initialTag ? normaliseTag(initialTag) : null)
  const [query, setQuery] = useState(initialQuery || "")
  const [debounced, setDebounced] = useState((initialQuery || "").trim())
  const [trending, setTrending] = useState<TrendingTag[] | null>(null)
  const [people, setPeople] = useState<ExploreProfile[] | null>(null)
  const [postsResult, setPostsResult] = useState<{ key: string; rows: ExplorePost[] } | null>(null)

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 300)
    return () => clearTimeout(t)
  }, [query])

  // Trending tags + top streakers (once)
  useEffect(() => {
    let cancelled = false
    fetchTrendingTags(supabase, { days: 30, limit: 12 }).then(t => { if (!cancelled) setTrending(t) })
    supabase
      .from('profiles')
      .select('id, full_name, username, avatar_url, college, bio, consistency_score, last_post_date')
      .not('full_name', 'is', null)
      .order('consistency_score', { ascending: false, nullsFirst: false })
      .limit(12)
      .then(({ data }: { data: ExploreProfile[] | null }) => {
        if (!cancelled) setPeople((data || []).filter(p => p.id !== currentUserId).slice(0, 6))
      })
    return () => { cancelled = true }
  }, [supabase, currentUserId])

  const postsKey = `${tag || ''}|${debounced}`
  const loadPosts = useCallback(async () => {
    let q = supabase.from('posts').select(POST_SELECT).order('created_at', { ascending: false }).limit(30)
    if (tag) q = q.contains('tags', [`#${tag}`])
    if (debounced) {
      const safe = debounced.replace(/[%_,()]/g, ' ').slice(0, 80)
      q = q.ilike('content', `%${safe}%`)
    }
    const { data } = await q
    let rows = (data || []) as unknown as ExplorePost[]
    // Hide reposts in discovery; they duplicate the original post
    rows = rows.filter(p => !(p.tags || []).some(t => /^repost:/i.test(t)))
    // A tag search is case-insensitive in the UI even though array contains is exact
    if (tag && rows.length === 0) {
      const { data: loose } = await supabase.from('posts').select(POST_SELECT).order('created_at', { ascending: false }).limit(200)
      rows = ((loose || []) as unknown as ExplorePost[]).filter(p =>
        (p.tags || []).some(t => normaliseTag(t).toLowerCase() === tag.toLowerCase())
      ).slice(0, 30)
    }
    const hidden = currentUserId ? hiddenUsers(currentUserId) : []
    return rows.filter(p => !hidden.includes((p as unknown as { user_id: string }).user_id))
  }, [supabase, tag, debounced, currentUserId])

  useEffect(() => {
    let cancelled = false
    loadPosts().then(rows => { if (!cancelled) setPostsResult({ key: postsKey, rows }) })
    return () => { cancelled = true }
  }, [loadPosts, postsKey])

  // Loading is derived: results for an older search/tag are never shown as current
  const loadingPosts = postsResult?.key !== postsKey
  const posts = loadingPosts ? null : postsResult!.rows

  // People search
  const [peopleSearch, setPeopleSearch] = useState<{ query: string; rows: ExploreProfile[] } | null>(null)
  useEffect(() => {
    if (!debounced) return
    const safe = debounced.replace(/^@/, '').replace(/[%_,()]/g, ' ').slice(0, 60)
    supabase
      .from('profiles')
      .select('id, full_name, username, avatar_url, college, bio, consistency_score, last_post_date')
      .or(`full_name.ilike.%${safe}%,username.ilike.%${safe}%,college.ilike.%${safe}%`)
      .limit(8)
      .then(({ data }: { data: ExploreProfile[] | null }) => setPeopleSearch({ query: debounced, rows: data || [] }))
  }, [supabase, debounced])

  const selectTag = (next: string | null) => {
    setTag(next)
    router.replace(next ? `/explore?tag=${encodeURIComponent(next)}` : '/explore', { scroll: false })
  }

  const peopleResults = debounced ? (peopleSearch?.query === debounced ? peopleSearch.rows : null) : null
  const peopleToShow = debounced ? peopleResults : people

  return (
    <div className="flex flex-col min-h-full">
      {/* Sticky header with search */}
      <div className="sticky top-0 z-20 bg-white/95 dark:bg-black/95 backdrop-blur-xl border-b border-[#eff3f4] dark:border-[#2f3336] px-4 pt-3 pb-3">
        <div className="flex items-center gap-3 mb-3">
          <PhoneMenuButton />
          <h1 className="text-[20px] font-extrabold tracking-[-0.01em] text-[#0f1419] dark:text-[#e7e9ea]">Explore</h1>
        </div>
        <div className="relative">
          <Search className="w-[18px] h-[18px] text-[#536471] dark:text-[#71767b] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            inputMode="search"
            enterKeyHint="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search students, colleges and posts"
            aria-label="Search students, colleges and posts"
            className="w-full h-11 pl-11 pr-10 text-[15px] rounded-full bg-[#eff3f4] dark:bg-[#202327] border border-transparent text-[#0f1419] dark:text-[#e7e9ea] placeholder-[#536471] dark:placeholder-[#71767b] focus:bg-white dark:focus:bg-black focus:border-violet-600 focus:outline-none transition-all"
          />
          {query && (
            <button
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full text-[#536471] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Tag chips */}
        <div className="flex gap-2 overflow-x-auto no-scrollbar mt-3 -mx-1 px-1 pr-6 [mask-image:linear-gradient(to_right,black_calc(100%-32px),transparent)]">
          <button
            onClick={() => selectTag(null)}
            className={`shrink-0 h-8 px-3.5 rounded-full text-[13px] font-semibold border transition-colors cursor-pointer ${!tag ? 'bg-violet-600 text-white border-violet-600' : 'bg-white dark:bg-black text-[#0f1419] dark:text-[#e7e9ea] border-[#cfd9de] dark:border-[#2f3336] hover:bg-[#f7f9f9] dark:hover:bg-[#16181c]'}`}
          >
            Latest
          </button>
          {tag && !(trending || []).some(t => t.tag.toLowerCase() === tag.toLowerCase()) && (
            <button className="shrink-0 h-8 px-3.5 rounded-full text-[13px] font-semibold border bg-violet-600 text-white border-violet-600">
              #{tag}
            </button>
          )}
          {trending === null
            ? Array.from({ length: 5 }).map((_, i) => <div key={i} className="shrink-0 h-8 w-20 rounded-full bg-gray-100 dark:bg-[#16181c] animate-pulse" />)
            : trending.map(t => {
                const active = tag?.toLowerCase() === t.tag.toLowerCase()
                return (
                  <button
                    key={t.tag}
                    onClick={() => selectTag(active ? null : t.tag)}
                    className={`shrink-0 h-8 px-3.5 rounded-full text-[13px] font-semibold border transition-colors cursor-pointer inline-flex items-center gap-1 ${active ? 'bg-violet-600 text-white border-violet-600' : 'bg-white dark:bg-black text-[#0f1419] dark:text-[#e7e9ea] border-[#cfd9de] dark:border-[#2f3336] hover:bg-[#f7f9f9] dark:hover:bg-[#16181c]'}`}
                  >
                    <Hash className="w-3.5 h-3.5 opacity-70" />{t.tag}
                    <span className={`text-[11px] font-medium ${active ? 'text-white/80' : 'text-[#536471] dark:text-[#71767b]'}`}>{t.count}</span>
                  </button>
                )
              })}
        </div>
      </div>

      {/* People */}
      <section className="px-4 pt-4 pb-2 border-b border-[#eff3f4] dark:border-[#2f3336]">
        <h2 className="flex items-center gap-2 text-[15px] font-bold text-[#0f1419] dark:text-[#e7e9ea] mb-3">
          {debounced ? <><Users className="w-4 h-4 text-violet-600" /> People</> : <><Flame className="w-4 h-4 text-orange-500" /> Most consistent students</>}
        </h2>
        {peopleToShow === null ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pb-3">
            {Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-[132px] rounded-2xl bg-gray-100 dark:bg-[#16181c] animate-pulse" />)}
          </div>
        ) : peopleToShow.length === 0 ? (
          <p className="text-[14px] text-[#536471] dark:text-[#71767b] pb-4">{debounced ? <>No students match “{debounced}”.</> : "No students to show yet."}</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pb-3">
            {peopleToShow.map(p => {
              const streak = getCurrentStreak(p.consistency_score, p.last_post_date)
              return (
                <Link
                  key={p.id}
                  href={`/profile/${p.id}`}
                  className="group rounded-2xl border border-[#eff3f4] dark:border-[#2f3336] p-3.5 hover:border-violet-600/40 hover:bg-[#faf8ff] dark:hover:bg-[#16181c] transition-colors flex flex-col items-center text-center"
                >
                  <ProfileImage profile={p} className="w-14 h-14 rounded-full object-cover mb-2" />
                  <div className="flex items-center gap-1 max-w-full">
                    <span className="text-[14px] font-bold text-[#0f1419] dark:text-[#e7e9ea] truncate group-hover:underline">{p.full_name || 'Student'}</span>
                    <VerifiedBadge level={getBadgeLevel(p.consistency_score, p)} nameOrHandle={p} size="xs" />
                  </div>
                  <span className="text-[12px] text-[#536471] dark:text-[#71767b] truncate max-w-full">{getUserHandle(p)}</span>
                  <span className="mt-1.5 inline-flex items-center gap-1 text-[12px] text-[#536471] dark:text-[#71767b] truncate max-w-full">
                    {streak > 0 ? <><StreakFlame days={streak} className="h-3.5 w-3.5" />{streak}-day streak</> : (p.college || 'Trackr member')}
                  </span>
                </Link>
              )
            })}
          </div>
        )}
      </section>

      {/* Posts */}
      <section aria-label="Posts" className="flex-1">
        <h2 className="px-4 pt-4 pb-2 text-[15px] font-bold text-[#0f1419] dark:text-[#e7e9ea]">
          {tag ? `Posts tagged #${tag}` : debounced ? `Posts mentioning “${debounced}”` : 'Latest from the community'}
        </h2>

        {loadingPosts && (
          <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 animate-spin text-violet-600" /></div>
        )}

        {!loadingPosts && posts && posts.length === 0 && (
          <div className="px-6 py-14 text-center">
            <p className="text-[17px] font-bold text-[#0f1419] dark:text-[#e7e9ea]">Nothing here yet</p>
            <p className="mt-1 text-[14px] text-[#536471] dark:text-[#71767b]">
              {tag ? `Be the first to post with #${tag}.` : 'Try a different search.'}
            </p>
            <button
              onClick={() => window.dispatchEvent(new CustomEvent('open-post-modal'))}
              className="mt-5 inline-flex items-center h-10 px-5 rounded-full bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold cursor-pointer"
            >
              Write a post
            </button>
          </div>
        )}

        {!loadingPosts && posts && posts.map(post => {
          const s = snippet(post.content)
          const author = post.profiles
          return (
            <article
              key={post.id}
              onClick={(e) => {
                // Links, tags and buttons inside the post keep their own action
                if ((e.target as HTMLElement).closest('a,button')) return
                if (window.getSelection()?.toString()) return
                router.push(`/post/${post.id}`)
              }}
              className="px-4 md:px-[18px] py-3 md:py-3.5 border-b border-[#eff3f4] dark:border-[#2f3336] hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors cursor-pointer"
            >
              <div className="flex gap-3 md:gap-2.5">
                <Link href={author ? `/profile/${author.id}` : '#'} className="shrink-0" tabIndex={-1} aria-hidden="true">
                  <ProfileImage profile={author} className="w-10 h-10 md:w-11 md:h-11 rounded-full object-cover" />
                </Link>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1 text-[15px] md:text-[16px] min-w-0">
                    <Link href={author ? `/profile/${author.id}` : '#'} className="font-bold text-[#0f1419] dark:text-[#e7e9ea] truncate hover:underline">
                      {author?.full_name || 'Student'}
                    </Link>
                    <VerifiedBadge level={getBadgeLevel(author?.consistency_score, author)} nameOrHandle={author} size="xs" />
                    <span className="text-[#536471] dark:text-[#71767b] truncate">{getUserHandle(author)}</span>
                    <span className="text-[#536471] dark:text-[#71767b] shrink-0">· {formatTimeCompact(post.created_at)}</span>
                  </div>
                  <div className="mt-0.5">
                    {s.text && (
                      <div className="text-[15px] md:text-[16px] leading-[21px] md:leading-[22px] text-[#0f1419] dark:text-[#e7e9ea] whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                        <RichTextRenderer content={s.text} />
                      </div>
                    )}
                    {s.hasCode && (
                      <span className="mt-2 inline-flex items-center gap-1.5 text-[12px] font-semibold px-2.5 py-1 rounded-md bg-[#1e1e2e] text-[#cdd6f4]">
                        {'</>'} Code snippet
                      </span>
                    )}
                    {post.image_url && (
                      // eslint-disable-next-line @next/next/no-img-element -- user uploads of unknown size
                      <img
                        src={smallImage(post.image_url, 1080)}
                        alt="Post attachment"
                        loading="lazy"
                        decoding="async"
                        className="mt-2.5 block w-auto max-w-full h-auto max-h-[240px] sm:max-h-[280px] object-contain rounded-2xl border border-[#eff3f4] dark:border-[#2f3336]"
                      />
                    )}
                  </div>
                  <div className="flex items-center gap-6 mt-2.5 text-[13px] text-[#536471] dark:text-[#71767b]">
                    <span className="inline-flex items-center gap-1.5"><MessageCircle className="w-4 h-4" />{post.comments?.[0]?.count || 0}</span>
                    <span className="inline-flex items-center gap-1.5"><Heart className="w-4 h-4" />{post.likes?.[0]?.count || 0}</span>
                    {(post.tags || []).filter(t => !/^(quote|repost|pinned|first):/i.test(t)).slice(0, 3).map(t => (
                      <button
                        key={t}
                        onClick={() => selectTag(normaliseTag(t))}
                        className="text-violet-600 hover:underline cursor-pointer"
                      >
                        {t.startsWith('#') ? t : `#${t}`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </article>
          )
        })}
      </section>
    </div>
  )
}
