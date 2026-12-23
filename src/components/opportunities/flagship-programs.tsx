'use client'

import { useMemo, useState } from "react"
import { ArrowUpRight, ChevronDown } from "lucide-react"
import type { OpportunityCategory } from "@/lib/opportunities/types"
import { FLAGSHIP_PROGRAMS, windowStatus, type FlagshipProgram } from "@/lib/opportunities/flagship"
import { logoFor } from "@/lib/opportunities/logos"
import { OpportunityLogo } from "./opportunity-logo"

const COLLAPSED = 4

function matches(p: FlagshipProgram, q: string) {
  const hay = `${p.name} ${p.org} ${p.kind} ${p.summary}`.toLowerCase()
  return q.toLowerCase().split(/\s+/).filter(Boolean).every(w => hay.includes(w))
}

/**
 * Flagship programs that come back every year, shown above the live feed.
 * Ordered so whatever is usually open right now comes first.
 */
export function FlagshipPrograms({ category, query }: { category: OpportunityCategory | 'All'; query: string }) {
  const [expanded, setExpanded] = useState(false)

  const items = useMemo(() => {
    const now = new Date()
    return FLAGSHIP_PROGRAMS
      .filter(p => category === 'All' || p.category === category)
      .filter(p => !query || matches(p, query))
      .map(p => ({ p, w: windowStatus(p, now) }))
      .sort((a, b) =>
        Number(b.w.open && !b.w.rolling) - Number(a.w.open && !a.w.rolling) ||
        Number(b.w.rolling) - Number(a.w.rolling) ||
        a.w.monthsAway - b.w.monthsAway
      )
  }, [category, query])

  if (items.length === 0) return null
  const shown = expanded ? items : items.slice(0, COLLAPSED)

  return (
    <section aria-labelledby="flagship-heading" className="border-b border-[#eff3f4] dark:border-[#2f3336]">
      <div className="px-4 pt-4 pb-1">
        <h3 id="flagship-heading" className="text-[17px] font-extrabold text-[#0f1419] dark:text-[#e7e9ea]">
          Flagship programs
        </h3>
        <p className="text-[13.5px] text-[#536471] dark:text-[#71767b]">
          Run every year by top companies and institutions. Dates change each cycle, so check the official page.
        </p>
      </div>

      <ul className="py-1">
        {shown.map(({ p, w }) => (
          <li key={p.id}>
            <a
              href={p.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex items-center gap-3 px-4 py-2.5 hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors"
            >
              <OpportunityLogo src={logoFor(p.domain)} alt={p.org} size="md" />
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-bold leading-5 text-[#0f1419] dark:text-[#e7e9ea] truncate group-hover:underline decoration-1 underline-offset-2">
                  {p.name}
                </p>
                <p className="text-[13.5px] leading-5 text-[#536471] dark:text-[#71767b] truncate">
                  <span className="font-semibold text-[#0f1419]/80 dark:text-[#e7e9ea]/80">{p.org}</span> · {p.kind}
                </p>
                <p className={`mt-0.5 inline-flex items-center gap-1.5 text-[12.5px] font-semibold ${w.open ? 'text-[#00875a] dark:text-emerald-400' : 'text-[#536471] dark:text-[#71767b]'}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${w.open ? 'bg-emerald-500' : 'bg-[#aab8c2] dark:bg-[#536471]'}`} aria-hidden="true" />
                  {w.label}
                </p>
              </div>
              <span className="sr-only">{p.summary} Eligibility: {p.who}.</span>
              <ArrowUpRight className="w-[18px] h-[18px] shrink-0 text-[#536471] group-hover:text-violet-600 transition-colors" aria-label="Opens the official page" />
            </a>
          </li>
        ))}
      </ul>

      {items.length > COLLAPSED && (
        <button
          type="button"
          onClick={() => setExpanded(e => !e)}
          aria-expanded={expanded}
          className="w-full h-12 px-4 text-left text-[15px] font-medium text-violet-600 hover:bg-black/[0.03] dark:hover:bg-white/[0.04] inline-flex items-center gap-1 cursor-pointer"
        >
          {expanded ? 'Show fewer' : `Show all ${items.length} programs`}
          <ChevronDown className={`w-4 h-4 transition-transform ${expanded ? 'rotate-180' : ''}`} />
        </button>
      )}
    </section>
  )
}
