'use client'

import { isTabOpen, onTabOpened } from "@/components/ui/swipe-pager"
import { useState, useEffect, useMemo, useRef } from "react"
import { Search, SlidersHorizontal, X, Bookmark, ExternalLink, Clock, MapPin, Award, Loader2, RefreshCw } from "lucide-react"
import type { Opportunity, OpportunityCategory, OpportunityMode, OpportunityStats } from "@/lib/opportunities/types"
import { computeDaysRemaining } from "@/lib/opportunities/validators"
import { getCacheEntry, setCacheEntry } from "@/lib/cache/client-cache"
import { OpportunityDetailModal } from "./opportunity-detail-modal"
import { OpportunityLogo } from "./opportunity-logo"
import { FlagshipPrograms } from "./flagship-programs"
import { TopCompanies } from "./top-companies"

type Sort = 'most-relevant' | 'closing-soon' | 'latest'
type Location = 'All' | 'India' | 'International' | 'Remote'
type SourceReport = { name: string; count: number; ok: boolean }
type ApiResult = { opportunities: Opportunity[]; total: number; stats: OpportunityStats; sources?: SourceReport[]; fetchedAt?: number; servedAt?: number; version?: string }

const PAGE = 20
const REFRESH_MS = 20 * 1000 // new posts appear by themselves while the page is open

/** Contests from Codeforces, LeetCode... begin at a set time; everything else has a date to apply by. */
const startsAtSetTime = (o: Opportunity) => !!o.start_date && o.start_date === o.registration_deadline

function kindLabel(o: Opportunity): string {
  if (/\bquiz\b/i.test(o.title)) return 'Quiz'
  if (o.category === 'Coding Competitions') return startsAtSetTime(o) ? 'Contest' : 'Challenge'
  if (o.category === 'Student Programs') return 'Program'
  return o.category.replace(/s$/, '')
}

function postedText(iso: string): { text: string; isNew: boolean } {
  const hours = (Date.now() - new Date(iso).getTime()) / 3_600_000
  if (hours < 1) return { text: 'Posted just now', isNew: true }
  if (hours < 24) return { text: `Posted ${Math.floor(hours)}h ago`, isNew: true }
  if (hours < 24 * 7) return { text: `Posted ${Math.floor(hours / 24)}d ago`, isNew: hours < 48 }
  return { text: `Posted ${new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`, isNew: false }
}

const CATEGORIES: { id: OpportunityCategory | 'All'; label: string; stat?: keyof OpportunityStats }[] = [
  { id: 'All', label: 'All', stat: 'totalActive' },
  { id: 'Hackathons', label: 'Hackathons', stat: 'hackathonsCount' },
  { id: 'Internships', label: 'Internships', stat: 'internshipsCount' },
  { id: 'Jobs', label: 'Jobs' },
  { id: 'Coding Competitions', label: 'Contests', stat: 'codingCompetitionsCount' },
  { id: 'Student Programs', label: 'Programs' },
  { id: 'Scholarships', label: 'Scholarships', stat: 'scholarshipsCount' },
]

const SORTS: { id: Sort; label: string }[] = [
  { id: 'most-relevant', label: 'Top' },
  { id: 'closing-soon', label: 'Closing soon' },
  { id: 'latest', label: 'New' },
]

function deadlineText(deadline: string, isContest: boolean): { text: string; urgent: boolean } {
  const days = computeDaysRemaining(deadline)
  if (days <= 0) return { text: isContest ? 'Starts today' : 'Closes today', urgent: true }
  if (days === 1) return { text: isContest ? 'Starts tomorrow' : 'Closes tomorrow', urgent: true }
  if (days <= 7) return { text: `${isContest ? 'Starts' : 'Closes'} in ${days}d`, urgent: true }
  const date = new Date(deadline).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
  return { text: `${isContest ? 'Starts' : 'Apply by'} ${date}`, urgent: false }
}

export function OpportunitiesFeed({ currentUserId }: { currentUserId?: string }) {
  const rootRef = useRef<HTMLDivElement>(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [category, setCategory] = useState<OpportunityCategory | 'All'>('All')
  const [mode, setMode] = useState<OpportunityMode | 'All'>('All')
  const [location, setLocation] = useState<Location>('All')
  const [paidOnly, setPaidOnly] = useState(false)
  const [sort, setSort] = useState<Sort>('most-relevant')
  const [filtersOpen, setFiltersOpen] = useState(false)

  const [pages, setPages] = useState(1)
  const [result, setResult] = useState<{ key: string; data: ApiResult } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [moreLoading, setMoreLoading] = useState(false)
  const [reloadTick, setReloadTick] = useState(0)

  const [selected, setSelected] = useState<Opportunity | null>(null)
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(new Set())

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchQuery.trim()), 250)
    return () => clearTimeout(t)
  }, [searchQuery])

  const query = useMemo(() => {
    const p = new URLSearchParams()
    if (debouncedSearch) p.set('q', debouncedSearch)
    if (category !== 'All') p.set('category', category)
    if (mode !== 'All') p.set('mode', mode)
    if (location !== 'All') p.set('location', location)
    if (paidOnly) p.set('paid', 'true')
    p.set('sort', sort)
    p.set('limit', String(PAGE))
    return p.toString()
  }, [debouncedSearch, category, mode, location, paidOnly, sort])

  // First page for the current filters (cached in the browser, so it shows at once)
  const loaded = useRef({ key: '', tick: 0 })
  useEffect(() => { if (result) loaded.current.key = result.key }, [result])
  useEffect(() => {
    // Back on this tab with the list still here: keep it as it was, the live check below brings any news
    if (loaded.current.key === query && loaded.current.tick === reloadTick) return
    loaded.current.tick = reloadTick
    let alive = true
    const key = `opps_v5_${query}`
    const cached = getCacheEntry<ApiResult>(key, 60 * 1000)
    if (cached) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- show cached results instantly
      setResult({ key: query, data: cached.data })
      if (!cached.isStale && reloadTick === 0) return
    }
    fetch(`/api/opportunities?${query}`)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: ApiResult) => {
        if (!alive) return
        setError(null)
        setResult({ key: query, data })
        setCacheEntry(key, data)
      })
      .catch(() => alive && setError("Couldn't load opportunities."))
    return () => { alive = false }
  }, [query, reloadTick])

  // Live updates: every 20 seconds (and on coming back to the app) a tiny request asks whether anything was
  // added or closed. Only then is the list loaded again, so an open page costs almost no data.
  const [now, setNow] = useState(() => Date.now())
  const versionRef = useRef<string | null>(null)
  const servedAtRef = useRef(0)
  useEffect(() => {
    servedAtRef.current = result?.data.servedAt ?? 0
    versionRef.current = result?.data.version ?? null
  }, [result])
  useEffect(() => {
    let alive = true
    let busy = false
    const check = async () => {
      if (busy || !isTabOpen(rootRef.current) || document.visibilityState !== 'visible' || navigator.onLine === false) return
      busy = true
      setNow(Date.now())
      try {
        const { version } = await fetch('/api/opportunities/version').then(r => r.json()) as { version: string | null }
        const old = Date.now() - servedAtRef.current > 5 * 60_000
        if (!alive || !version || (version === versionRef.current && !old)) return
        const res = await fetch(`/api/opportunities?${query}&v=${version}${old ? `.${Math.floor(Date.now() / 300_000)}` : ''}`)
        if (!res.ok || !alive) return
        const fresh: ApiResult = await res.json()
        if (!alive || !Array.isArray(fresh.opportunities)) return
        setCacheEntry(`opps_v5_${query}`, fresh)
        setResult(prev => {
          if (prev && prev.key !== query) return prev
          const ids = new Set(fresh.opportunities.map(o => o.id))
          const more = prev && prev.data.opportunities.length > PAGE ? prev.data.opportunities.slice(PAGE).filter(o => !ids.has(o.id)) : []
          return { key: query, data: { ...fresh, opportunities: [...fresh.opportunities, ...more] } }
        })
      } catch {} finally { busy = false }
    }
    const first = setTimeout(check, 1500)
    const every = setInterval(check, REFRESH_MS)
    document.addEventListener('visibilitychange', check)
    const offOpened = onTabOpened(check)
    return () => { alive = false; offOpened(); clearTimeout(first); clearInterval(every); document.removeEventListener('visibilitychange', check) }
  }, [query])

  // Reset paging whenever the filters change
  useEffect(() => {
    if (loaded.current.key === query) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- paging follows the filters
    setPages(1)
  }, [query])

  const loadMore = async () => {
    if (!result) return
    setMoreLoading(true)
    try {
      const res = await fetch(`/api/opportunities?${query}&page=${pages + 1}`)
      const data: ApiResult = await res.json()
      setResult(prev => prev && prev.key === query
        ? { key: query, data: { ...prev.data, opportunities: [...prev.data.opportunities, ...data.opportunities] } }
        : prev)
      setPages(p => p + 1)
    } finally {
      setMoreLoading(false)
    }
  }

  // Bookmarks: local first, then the account copy
  useEffect(() => {
    try {
      const local = JSON.parse(localStorage.getItem('trackr_opp_bookmarks') || '[]')
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore saved items after mount
      if (Array.isArray(local)) setBookmarkedIds(new Set(local))
    } catch {}
    fetch('/api/opportunities/bookmark')
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (d && Array.isArray(d.bookmarkedIds)) {
          setBookmarkedIds(new Set(d.bookmarkedIds))
          localStorage.setItem('trackr_opp_bookmarks', JSON.stringify(d.bookmarkedIds))
        }
      })
      .catch(() => {})
  }, [currentUserId])

  // Saved under this id, or under the id of a copy from another source
  const savedAs = (o: Opportunity) => [o.id, ...(o.copies ?? [])].filter(id => bookmarkedIds.has(id))

  const toggleBookmark = (id: string) => {
    const opp = selected?.id === id ? selected : result?.data?.opportunities.find(o => o.id === id)
    const saved = opp ? savedAs(opp) : [id].filter(i => bookmarkedIds.has(i))
    const had = saved.length > 0
    const next = new Set(bookmarkedIds)
    if (had) saved.forEach(i => next.delete(i))
    else next.add(id)
    setBookmarkedIds(next)
    localStorage.setItem('trackr_opp_bookmarks', JSON.stringify([...next]))
    for (const opportunityId of had ? saved : [id]) {
      fetch('/api/opportunities/bookmark', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ opportunityId, action: had ? 'remove' : 'add' }),
      }).catch(() => {})
    }
  }

  const data = result?.data
  const loading = !data || (result?.key !== query && !error)
  // Anything whose closing time passes while the page is open disappears too
  const list = (data?.opportunities ?? []).filter(o => new Date(o.registration_deadline).getTime() > now)
  const activeFilters = (mode !== 'All' ? 1 : 0) + (location !== 'All' ? 1 : 0) + (paidOnly ? 1 : 0)

  const resetAll = () => {
    setCategory('All'); setMode('All'); setLocation('All'); setPaidOnly(false); setSearchQuery('')
  }

  return (
    <div ref={rootRef} className="w-full pb-16">
      {/* Header */}
      <div className="px-4 pt-4 pb-3">
        {/* The tab above already says where you are; keep the heading for screen readers only */}
        <h2 className="sr-only">Opportunities</h2>

        {/* Search */}
        <div className="flex items-center gap-2">
          <label className="relative flex-1">
            <span className="sr-only">Search opportunities</span>
            <Search className="w-[18px] h-[18px] text-[#536471] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search by role, company, skill or city"
              className="w-full h-11 pl-11 pr-10 text-[15px] rounded-full bg-[#eff3f4] dark:bg-[#202327] text-[#0f1419] dark:text-[#e7e9ea] placeholder:text-[#536471] border border-transparent focus:bg-white dark:focus:bg-black focus:border-violet-600 focus:outline-none transition-colors"
            />
            {searchQuery && (
              <button type="button" onClick={() => setSearchQuery('')} aria-label="Clear search" className="absolute right-2.5 top-1/2 -translate-y-1/2 grid place-items-center w-6 h-6 rounded-full bg-violet-600 text-white cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </label>
          <button
            type="button"
            onClick={() => setFiltersOpen(o => !o)}
            aria-expanded={filtersOpen}
            className={`relative grid place-items-center h-11 w-11 shrink-0 rounded-full border transition-colors cursor-pointer ${
              filtersOpen || activeFilters
                ? 'border-violet-600 text-violet-600 bg-violet-50 dark:bg-violet-950/40'
                : 'border-[#cfd9de] dark:border-[#333639] text-[#0f1419] dark:text-[#e7e9ea] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
            }`}
            aria-label="Filters"
          >
            <SlidersHorizontal className="w-[18px] h-[18px]" />
            {activeFilters > 0 && (
              <span className="absolute -top-0.5 -right-0.5 grid place-items-center min-w-[18px] h-[18px] px-1 rounded-full bg-violet-600 text-white text-[11px] font-bold tabular-nums">{activeFilters}</span>
            )}
          </button>
        </div>

        {/* Row height from 0 to its own size: opens and closes smoothly without knowing how tall it is */}
        <div
          inert={!filtersOpen}
          className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none ${filtersOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}
        >
            <div className="overflow-hidden min-h-0">
              <div className="pt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                <FilterGroup label="Format" value={mode} onChange={v => setMode(v as OpportunityMode | 'All')} options={[['All', 'Any'], ['Online', 'Online'], ['Offline', 'In person'], ['Hybrid', 'Hybrid']]} />
                <FilterGroup label="Where" value={location} onChange={v => setLocation(v as Location)} options={[['All', 'Anywhere'], ['India', 'India'], ['Remote', 'Remote'], ['International', 'Abroad']]} />
                <label className="flex h-9 items-center gap-2 text-[14px] font-medium text-[#0f1419] dark:text-[#e7e9ea] cursor-pointer">
                  <input type="checkbox" checked={paidOnly} onChange={e => setPaidOnly(e.target.checked)} className="w-4 h-4 accent-violet-600" />
                  Paid or prize money
                </label>
              </div>
            </div>
        </div>
      </div>

      {/* Top companies: the big names first */}
      {activeFilters === 0 && (category === 'All' || category === 'Internships') && <TopCompanies query={debouncedSearch} />}

      {/* Category chips */}
      <div className="flex gap-2 overflow-x-auto overscroll-x-contain no-scrollbar px-4 pb-3" role="tablist" aria-label="Category">
        {CATEGORIES.map(c => {
          const on = category === c.id
          const count = c.stat && data?.stats ? data.stats[c.stat] : undefined
          return (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setCategory(c.id)}
              className={`shrink-0 h-9 px-4 rounded-full text-[14px] font-semibold border transition-colors cursor-pointer ${
                on
                  ? 'bg-[#0f1419] text-white border-[#0f1419] dark:bg-[#e7e9ea] dark:text-[#0f1419] dark:border-[#e7e9ea]'
                  : 'bg-transparent text-[#0f1419] dark:text-[#e7e9ea] border-[#cfd9de] dark:border-[#333639] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
              }`}
            >
              {c.label}
              {typeof count === 'number' && count > 0 && <span className={`ml-1.5 tabular-nums ${on ? 'opacity-70' : 'text-[#536471]'}`}>{count}</span>}
            </button>
          )
        })}
      </div>

      {activeFilters === 0 && <FlagshipPrograms category={category} query={debouncedSearch} />}

      {/* Live listings */}
      <div className="px-4 pt-4">
        <h3 className="text-[17px] font-extrabold text-[#0f1419] dark:text-[#e7e9ea]">Open now</h3>
        <p className="text-[13.5px] text-[#536471] dark:text-[#71767b]">New jobs, internships, quizzes and challenges, added as soon as they open.</p>
      </div>

      {/* Sort tabs, X-style underline */}
      <div className="flex border-b border-[#eff3f4] dark:border-[#2f3336]" role="tablist" aria-label="Sort">
        {SORTS.map(s => {
          const on = sort === s.id
          return (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setSort(s.id)}
              className="relative flex-1 h-12 text-[15px] font-semibold transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.04] cursor-pointer"
            >
              <span className={on ? 'text-[#0f1419] dark:text-[#e7e9ea]' : 'text-[#536471] dark:text-[#71767b]'}>{s.label}</span>
              {on && <span className="absolute bottom-0 left-1/2 -translate-x-1/2 h-1 w-14 rounded-full bg-violet-600" />}
            </button>
          )
        })}
      </div>

      {/* List */}
      {error && !data ? (
        <div className="px-6 py-14 text-center">
          <p className="text-[17px] font-bold text-[#0f1419] dark:text-[#e7e9ea]">{error}</p>
          <p className="mt-1 text-[14px] text-[#536471]">Check your connection and try again.</p>
          <button type="button" onClick={() => setReloadTick(t => t + 1)} className="mt-4 inline-flex items-center gap-2 h-10 px-5 rounded-full bg-[#0f1419] dark:bg-[#e7e9ea] text-white dark:text-[#0f1419] text-[14px] font-bold cursor-pointer">
            <RefreshCw className="w-4 h-4" /> Retry
          </button>
        </div>
      ) : loading ? (
        <ul aria-busy="true" aria-label="Loading opportunities">
          {[0, 1, 2, 3, 4].map(i => (
            <li key={i} className="flex gap-3 px-4 py-4 border-b border-(--post-line)">
              <div className="w-10 h-10 rounded-xl skeleton-shimmer shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-3 w-1/3 rounded skeleton-shimmer" />
                <div className="h-4 w-4/5 rounded skeleton-shimmer" />
                <div className="h-3 w-full rounded skeleton-shimmer" />
              </div>
            </li>
          ))}
        </ul>
      ) : list.length === 0 ? (
        <div className="px-6 py-14 text-center">
          {activeFilters === 0 && !debouncedSearch ? (
            <>
              <p className="text-[17px] font-bold text-[#0f1419] dark:text-[#e7e9ea]">Nothing open in this category right now</p>
              <p className="mt-1 text-[15px] text-[#536471] dark:text-[#71767b]">Keep an eye on the flagship programs above.</p>
            </>
          ) : (
            <>
              <p className="text-[20px] font-extrabold text-[#0f1419] dark:text-[#e7e9ea]">No live listings match</p>
              <p className="mt-1 text-[15px] text-[#536471] dark:text-[#71767b]">Try a broader search or clear your filters.</p>
              <button type="button" onClick={resetAll} className="mt-5 h-10 px-5 rounded-full bg-violet-600 text-white text-[14px] font-bold hover:bg-violet-700 cursor-pointer">
                Clear filters
              </button>
            </>
          )}
        </div>
      ) : (
        <>
          <ul>
            {list.map(opp => {
              const posted = postedText(opp.created_at)
              const dl = opp.deadline_estimated
                ? { text: posted.text, urgent: false }
                : deadlineText(opp.registration_deadline, startsAtSetTime(opp))
              const saved = savedAs(opp).length > 0
              const reward = opp.stipend || opp.prize_pool
              return (
                <li key={opp.id} className="feed-item border-b border-(--post-line)">
                  <article
                    className="group relative flex gap-3 px-4 py-3.5 transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.03] cursor-pointer"
                    onClick={() => setSelected(opp)}
                  >
                    <OpportunityLogo src={opp.organizer_logo} url={opp.official_url} alt={opp.organizer} size="md" />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1 text-[14px] leading-5 text-[#536471] dark:text-[#71767b] min-w-0">
                        <span className="font-bold text-[#0f1419] dark:text-[#e7e9ea] truncate">{opp.organizer}</span>
                        {opp.source_name !== opp.organizer && (<><span aria-hidden="true">·</span><span className="shrink-0">{opp.source_name}</span></>)}
                        <span aria-hidden="true">·</span>
                        <span className={`shrink-0 inline-flex items-center gap-1 ${dl.urgent ? 'text-[#f4212e] font-semibold' : ''}`}>
                          {dl.urgent && <Clock className="w-3.5 h-3.5" />}{dl.text}
                        </span>
                        {opp.is_curated && posted.isNew && <span className="shrink-0 ml-0.5 h-[18px] px-1.5 rounded-full bg-violet-600 text-white text-[11px] font-bold leading-[18px]">New</span>}
                      </p>
                      <h3 className="mt-0.5 text-[15.5px] font-bold leading-snug text-[#0f1419] dark:text-[#e7e9ea] group-hover:underline decoration-1 underline-offset-2">
                        {opp.title}
                      </h3>
                      <p className="mt-1 text-[14.5px] leading-[1.45] text-[#0f1419]/80 dark:text-[#e7e9ea]/75 line-clamp-2">{opp.description}</p>

                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[#536471] dark:text-[#71767b]">
                        <span className="font-semibold text-violet-600 dark:text-violet-300">{kindLabel(opp)}</span>
                        <span className="inline-flex items-center gap-1 min-w-0"><MapPin className="w-3.5 h-3.5 shrink-0" /><span className="truncate max-w-[180px]">{opp.location}</span></span>
                        {reward && <span className="inline-flex items-center gap-1 font-semibold text-[#00875a] dark:text-emerald-400"><Award className="w-3.5 h-3.5 shrink-0" />{reward}</span>}
                      </div>

                      <div className="mt-2.5 flex items-center gap-2" onClick={e => e.stopPropagation()}>
                        <a
                          href={opp.application_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 h-8 px-4 rounded-full bg-[#0f1419] dark:bg-[#e7e9ea] text-white dark:text-[#0f1419] text-[13.5px] font-bold hover:opacity-90 transition-opacity"
                        >
                          {opp.category === 'Coding Competitions' ? 'Register' : 'Apply'} <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => toggleBookmark(opp.id)}
                          aria-pressed={saved}
                          aria-label={saved ? 'Remove from saved' : 'Save'}
                          className={`grid place-items-center w-8 h-8 rounded-full transition-colors cursor-pointer ${saved ? 'text-violet-600 bg-violet-50 dark:bg-violet-950/40' : 'text-[#536471] hover:text-violet-600 hover:bg-violet-50 dark:hover:bg-violet-950/40'}`}
                        >
                          <Bookmark className={`w-[18px] h-[18px] ${saved ? 'fill-current' : ''}`} />
                        </button>
                      </div>
                    </div>
                  </article>
                </li>
              )
            })}
          </ul>

          {data && data.opportunities.length < data.total && (
            <button
              type="button"
              onClick={loadMore}
              disabled={moreLoading}
              className="w-full h-14 text-[15px] font-semibold text-violet-600 hover:bg-black/[0.03] dark:hover:bg-white/[0.04] border-b border-[#eff3f4] dark:border-[#2f3336] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {moreLoading ? <><Loader2 className="w-4 h-4 animate-spin" /> Loading</> : `Show more (${data.total - data.opportunities.length})`}
            </button>
          )}
        </>
      )}

      <OpportunityDetailModal
        opportunity={selected}
        isOpen={!!selected}
        onClose={() => setSelected(null)}
        isBookmarked={selected ? savedAs(selected).length > 0 : false}
        onToggleBookmark={toggleBookmark}
      />
    </div>
  )
}

function FilterGroup({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-[13px] font-semibold text-[#536471] dark:text-[#71767b]">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map(([v, l]) => (
          <button
            key={v}
            type="button"
            onClick={() => onChange(v)}
            aria-pressed={value === v}
            className={`h-8 px-3 rounded-full text-[13.5px] font-semibold border transition-colors cursor-pointer ${
              value === v
                ? 'bg-violet-600 border-violet-600 text-white'
                : 'border-[#cfd9de] dark:border-[#333639] text-[#0f1419] dark:text-[#e7e9ea] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
            }`}
          >
            {l}
          </button>
        ))}
      </div>
    </fieldset>
  )
}
