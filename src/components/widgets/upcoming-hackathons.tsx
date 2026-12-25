'use client'

import { useEffect, useState } from "react"
import type { Opportunity } from "@/lib/opportunities/types"
import { getCacheEntry, setCacheEntry } from "@/lib/cache/client-cache"
import { OpportunityLogo } from "@/components/opportunities/opportunity-logo"

type UpcomingItem = {
  id: string
  name: string
  organizer: string
  category: string
  logo?: string
  url: string
  prize: string | null
  deadlineLabel: string
  closingSoon: boolean
}

function shortPrize(prize?: string | null): string | null {
  if (!prize) return null
  const match = prize.replace(/,/g, '').match(/(₹|\$|USD|INR)?\s*(\d+(?:\.\d+)?)/)
  if (!match) return prize.split(/[(/+]/)[0].trim().slice(0, 14) || null
  const symbol = match[1] === '$' || match[1] === 'USD' ? '$' : '₹'
  const n = parseFloat(match[2])
  let text: string
  if (symbol === '₹') {
    text = n >= 1e7 ? `${+(n / 1e7).toFixed(1)} Cr` : n >= 1e5 ? `${+(n / 1e5).toFixed(1)} L` : n >= 1e3 ? `${+(n / 1e3).toFixed(0)}K` : `${n}`
  } else {
    text = n >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${+(n / 1e3).toFixed(0)}K` : `${n}`
  }
  return `${symbol}${text}${/\+/.test(prize) ? '+' : ''}`
}

function toItem(o: Opportunity): UpcomingItem {
  const deadline = new Date(o.registration_deadline)
  const daysLeft = Math.max(0, Math.ceil((deadline.getTime() - Date.now()) / 86400000))
  const dateText = deadline.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
  return {
    id: o.id,
    name: o.title,
    organizer: o.organizer,
    category: o.category,
    logo: o.organizer_logo,
    url: o.application_url || o.official_url,
    prize: shortPrize(o.prize_pool),
    closingSoon: daysLeft <= 7,
    deadlineLabel: daysLeft === 0 ? 'Closes today' : daysLeft <= 7 ? `Closes in ${daysLeft} day${daysLeft === 1 ? '' : 's'}` : `${o.organizer} · by ${dateText}`,
  }
}

const CACHE_KEY = 'widget_hackathons_v4'

/** Open hackathons from the live opportunities API, most relevant first */
export function UpcomingHackathons() {
  const [items, setItems] = useState<UpcomingItem[] | null>(null)

  useEffect(() => {
    const cached = getCacheEntry<UpcomingItem[]>(CACHE_KEY, 30 * 60 * 1000)
    if (cached) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate from the browser cache after mount
      setItems(cached.data)
      if (!cached.isStale) return
    }
    let alive = true
    fetch('/api/opportunities?category=Hackathons&sort=most-relevant&limit=3')
      .then(r => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((d: { opportunities?: Opportunity[] }) => {
        if (!alive) return
        const next = (d.opportunities || []).map(toItem)
        setItems(next)
        setCacheEntry(CACHE_KEY, next)
      })
      .catch(() => alive && setItems(prev => prev ?? []))
    return () => { alive = false }
  }, [])

  return (
    <div className="bg-white dark:bg-black border border-[#eff3f4] dark:border-[#2f3336] rounded-[18px] overflow-hidden transition-colors">
      {/* Header */}
      <div className="px-[21px] pt-4 pb-1.5 flex items-center justify-between">
        <h3 className="text-[19px] leading-6 font-extrabold tracking-[-0.01em] text-[#0f1419] dark:text-[#e7e9ea]">
          Upcoming Hackathons
        </h3>
      </div>

      {/* List */}
      <div>
        {items === null && [0, 1, 2].map(i => (
          <div key={i} className="h-[62px] px-[21px] py-2.5 flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg skeleton-shimmer" />
            <div className="flex-1 space-y-1.5">
              <div className="h-3.5 w-3/4 rounded skeleton-shimmer" />
              <div className="h-3 w-1/2 rounded skeleton-shimmer" />
            </div>
          </div>
        ))}
        {items !== null && items.length === 0 && (
          <p className="px-[21px] py-2.5 text-[14px] text-[#536471] dark:text-[#71767b]">
            No open hackathons right now. Check the Opportunities tab for internships and more.
          </p>
        )}
        {items?.map((h) => (
          <a
            key={h.id}
            href={h.url}
            target="_blank"
            rel="noopener noreferrer"
            className="px-[21px] py-2.5 hover:bg-black/[0.03] dark:hover:bg-white/[0.03] transition-colors flex items-center justify-between group cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0 pr-2">
              <OpportunityLogo src={h.logo} url={h.url} alt={h.organizer} size="sm" />
              <div className="min-w-0">
                <p className="text-[15px] font-bold text-[#0f1419] dark:text-[#e7e9ea] truncate group-hover:underline">
                  {h.name}
                </p>
                <p className={`text-[13px] font-normal ${h.closingSoon ? 'text-orange-600 dark:text-orange-400' : 'text-[#536471] dark:text-[#71767b]'}`}>
                  {h.deadlineLabel}
                </p>
              </div>
            </div>

            {h.prize && (
              <span className="text-[12px] font-semibold px-2.5 py-0.5 rounded-md bg-purple-50 text-violet-600 dark:bg-purple-950/40 dark:text-purple-300 border border-purple-100 dark:border-purple-800/40 shrink-0 max-w-[110px] truncate">
                {h.prize}
              </span>
            )}
          </a>
        ))}
      </div>

      {/* Footer / Show more */}
      <button
        onClick={() => {
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('switch-feed-tab', { detail: 'opportunities' }))
          }
        }}
        className="w-full text-left px-[21px] py-4 text-[14px] font-semibold text-violet-600 hover:bg-black/[0.03] dark:hover:bg-white/[0.03] block transition-colors cursor-pointer border-t border-[#eff3f4] dark:border-[#2f3336]/60"
      >
        Show all opportunities
      </button>
    </div>
  )
}
