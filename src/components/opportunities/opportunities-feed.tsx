'use client'

import { useState, useEffect, useMemo } from "react"
import { Search, SlidersHorizontal, X, Bookmark, ExternalLink, Clock, MapPin, Award, Loader2, RefreshCw } from "lucide-react"
import { AnimatePresence, motion } from "framer-motion"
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
type ApiResult = { opportunities: Opportunity[]; total: number; stats: OpportunityStats; sources?: SourceReport[]; fetchedAt?: number }

const PAGE = 20

const CATEGORIES: { id: OpportunityCategory | 'All'; label: string; stat?: keyof OpportunityStats }[] = [
  { id: 'All', label: 'All', stat: 'totalActive' },
  { id: 'Hackathons', label: 'Hackathons', stat: 'hackathonsCount' },
  { id: 'Internships', label: 'Internships', stat: 'internshipsCount' },
  { id: 'Coding Competitions', label: 'Contests', stat: 'codingCompetitionsCount' },
  { id: 'Student Programs', label: 'Programs' },
  { id: 'Scholarships', label: 'Scholarships', stat: 'scholarshipsCount' },
]

const SORTS: { id: Sort; label: string }[] = [
  { id: 'most-relevant', label: 'Top' },
  { id: 'closing-soon', label: 'Closing soon' },
  { id: 'latest', label: 'New' },
]

function deadlineText(deadline: string, category: string): { text: string; urgent: boolean } {
  const days = computeDaysRemaining(deadline)
  const isContest = category === 'Coding Competitions'
  if (days <= 0) return { text: isContest ? 'Starts today' : 'Closes today', urgent: true }
  if (days === 1) return { text: isContest ? 'Starts tomorrow' : 'Closes tomorrow', urgent: true }
  if (days <= 7) return { text: `${isContest ? 'Starts' : 'Closes'} in ${days}d`, urgent: true }
  const date = new Date(deadline).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
  return { text: `${isContest ? 'Starts' : 'Apply by'} ${date}`, urgent: false }
}

function ago(ts?: number) {
  if (!ts) return ''
  const mins = Math.max(0, Math.round((Date.now() - ts) / 60000))
  return mins < 1 ? 'just now' : mins < 60 ? `${mins} min ago` : `${Math.round(mins / 60)} h ago`
}

export function OpportunitiesFeed({ currentUserId }: { currentUserId?: string }) {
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

  // First page for the current filters (cached in the browser for 10 min)
  useEffect(() => {
    let alive = true
    const key = `opps_v4_${query}`
    const cached = getCacheEntry<ApiResult>(key, 10 * 60 * 1000)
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

  // Reset paging whenever the filters change
  useEffect(() => {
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

  const toggleBookmark = (id: string) => {
    const had = bookmarkedIds.has(id)
    const next = new Set(bookmarkedIds)
    if (had) next.delete(id)
    else next.add(id)
    setBookmarkedIds(next)
    localStorage.setItem('trackr_opp_bookmarks', JSON.stringify([...next]))
    fetch('/api/opportunities/bookmark', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ opportunityId: id, action: had ? 'remove' : 'add' }),
    }).catch(() => {})
  }

  const data = result?.data
  const loading = !data || (result?.key !== query && !error)
  const list = data?.opportunities ?? []
  const liveSources = (data?.sources || []).filter(s => s.ok && s.count > 0).map(s => s.name)
  const activeFilters = (mode !== 'All' ? 1 : 0) + (location !== 'All' ? 1 : 0) + (paidOnly ? 1 : 0)

  const resetAll = () => {
    setCategory('All'); setMode('All'); setLocation('All'); setPaidOnly(false); setSearchQuery('')
  }

  return (
    <div className="w-full pb-16">
      {/* Header */}
      <div className="px-4 pt-4 pb-3">
        <h2 className="text-[20px] font-extrabold tracking-[-0.01em] text-[#0f1419] dark:text-[#e7e9ea]">Opportunities</h2>
        <p className="mt-0.5 text-[13.5px] text-[#536471] dark:text-[#71767b]">
          {liveSources.length > 0 ? (
            <>
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500 align-middle mr-1.5" aria-hidden="true" />
              Live from {liveSources.join(', ')} · updated {ago(data?.fetchedAt)}
            </>
          ) : (
            'Hackathons, internships, contests and scholarships open right now.'
          )}
        </p>

        {/* Search */}
        <div className="mt-3 flex items-center gap-2">
          <label className="relative flex-1">
            <span className="sr-only">Search opportunities</span>
            <Search className="w-[18px] h-[18px] text-[#536471] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search by role, company, skill or city"
              className="w-full h-11 pl-11 pr-10 text-[15px] rounded-full bg-[#eff3f4] dark:bg-[#202327] text-[#0f1419] dark:text-[#e7e9ea] placeholder:text-[#536471] border border-transparent focus:bg-white dark:focus:bg-black focus:border-[#7C3AED] focus:outline-none transition-colors"
            />
            {searchQuery && (
              <button type="button" onClick={() => setSearchQuery('')} aria-label="Clear search" className="absolute right-2.5 top-1/2 -translate-y-1/2 grid place-items-center w-6 h-6 rounded-full bg-[#7C3AED] text-white cursor-pointer">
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
                ? 'border-[#7C3AED] text-[#7C3AED] bg-violet-50 dark:bg-violet-950/40'
                : 'border-[#cfd9de] dark:border-[#333639] text-[#0f1419] dark:text-[#e7e9ea] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
            }`}
            aria-label="Filters"
          >
            <SlidersHorizontal className="w-[18px] h-[18px]" />
            {activeFilters > 0 && (
              <span className="absolute -top-0.5 -right-0.5 grid place-items-center min-w-[18px] h-[18px] px-1 rounded-full bg-[#7C3AED] text-white text-[11px] font-bold tabular-nums">{activeFilters}</span>
            )}
          </button>
        </div>

        <AnimatePresence initial={false}>
          {filtersOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <div className="pt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                <FilterGroup label="Format" value={mode} onChange={v => setMode(v as OpportunityMode | 'All')} options={[['All', 'Any'], ['Online', 'Online'], ['Offline', 'In person'], ['Hybrid', 'Hybrid']]} />
                <FilterGroup label="Where" value={location} onChange={v => setLocation(v as Location)} options={[['All', 'Anywhere'], ['India', 'India'], ['Remote', 'Remote'], ['International', 'Abroad']]} />
                <label className="flex h-9 items-center gap-2 text-[14px] font-medium text-[#0f1419] dark:text-[#e7e9ea] cursor-pointer">
                  <input type="checkbox" checked={paidOnly} onChange={e => setPaidOnly(e.target.checked)} className="w-4 h-4 accent-[#7C3AED]" />
                  Paid or prize money
                </label>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Top companies: the big names first */}
      {activeFilters === 0 && (category === 'All' || category === 'Internships') && <TopCompanies query={debouncedSearch} />}

      {/* Category chips */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar px-4 pb-3" role="tablist" aria-label="Category">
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
        <p className="text-[13.5px] text-[#536471] dark:text-[#71767b]">Live listings with real deadlines, filtered for tech students.</p>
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
              {on && <span className="absolute bottom-0 left-1/2 -translate-x-1/2 h-1 w-14 rounded-full bg-[#7C3AED]" />}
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
            <li key={i} className="flex gap-3 px-4 py-4 border-b border-[#eff3f4] dark:border-[#2f3336]">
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
              <button type="button" onClick={resetAll} className="mt-5 h-10 px-5 rounded-full bg-[#7C3AED] text-white text-[14px] font-bold hover:bg-[#6D28D9] cursor-pointer">
                Clear filters
              </button>
            </>
          )}
        </div>
      ) : (
        <>
          <ul>
            {list.map(opp => {
              const dl = deadlineText(opp.registration_deadline, opp.category)
              const saved = bookmarkedIds.has(opp.id)
              const reward = opp.stipend || opp.prize_pool
              return (
                <li key={opp.id} className="border-b border-[#eff3f4] dark:border-[#2f3336]">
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
                      </p>
                      <h3 className="mt-0.5 text-[15.5px] font-bold leading-snug text-[#0f1419] dark:text-[#e7e9ea] group-hover:underline decoration-1 underline-offset-2">
                        {opp.title}
                      </h3>
                      <p className="mt-1 text-[14.5px] leading-[1.45] text-[#0f1419]/80 dark:text-[#e7e9ea]/75 line-clamp-2">{opp.description}</p>

                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[#536471] dark:text-[#71767b]">
                        <span className="font-semibold text-[#7C3AED] dark:text-violet-300">{opp.category === 'Coding Competitions' ? 'Contest' : opp.category === 'Student Programs' ? 'Program' : opp.category.replace(/s$/, '')}</span>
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
                          className={`grid place-items-center w-8 h-8 rounded-full transition-colors cursor-pointer ${saved ? 'text-[#7C3AED] bg-violet-50 dark:bg-violet-950/40' : 'text-[#536471] hover:text-[#7C3AED] hover:bg-violet-50 dark:hover:bg-violet-950/40'}`}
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

          {data && list.length < data.total && (
            <button
              type="button"
              onClick={loadMore}
              disabled={moreLoading}
              className="w-full h-14 text-[15px] font-semibold text-[#7C3AED] hover:bg-black/[0.03] dark:hover:bg-white/[0.04] border-b border-[#eff3f4] dark:border-[#2f3336] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {moreLoading ? <><Loader2 className="w-4 h-4 animate-spin" /> Loading</> : `Show more (${data.total - list.length})`}
            </button>
          )}
        </>
      )}

      <OpportunityDetailModal
        opportunity={selected}
        isOpen={!!selected}
        onClose={() => setSelected(null)}
        isBookmarked={selected ? bookmarkedIds.has(selected.id) : false}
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
                ? 'bg-[#7C3AED] border-[#7C3AED] text-white'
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
