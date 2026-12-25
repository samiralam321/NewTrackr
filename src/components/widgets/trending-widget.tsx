'use client'

import { useEffect, useState } from "react"
import Link from "next/link"
import { createClient } from "@/lib/supabase/client"
import { fetchTrendingTags, formatPostCount, type TrendingTag } from "@/lib/explore/trending"

// Shown only until the community has enough tagged posts
const STARTER_TOPICS = ["DSA", "WebDev", "Placements", "Hackathon", "AI"]

export function TrendingWidget() {
  const [topics, setTopics] = useState<TrendingTag[] | null>(null)

  useEffect(() => {
    let cancelled = false
    fetchTrendingTags(createClient(), { days: 30, limit: 5 })
      .then(t => { if (!cancelled) setTopics(t) })
      .catch(() => { if (!cancelled) setTopics([]) })
    return () => { cancelled = true }
  }, [])

  const hasRealTopics = !!topics && topics.length >= 3
  const rows: Array<{ tag: string; subtitle: string }> = hasRealTopics
    ? topics!.map(t => ({ tag: t.tag, subtitle: formatPostCount(t.count) }))
    : STARTER_TOPICS.map(tag => ({ tag, subtitle: 'Be the first to post' }))

  return (
    <div className="bg-white dark:bg-black border border-[#eff3f4] dark:border-[#2f3336] rounded-[18px] overflow-hidden transition-colors">
      <div className="px-[21px] pt-4 pb-1.5 flex items-center justify-between">
        <h3 className="text-[19px] leading-6 font-extrabold tracking-[-0.01em] text-[#0f1419] dark:text-[#e7e9ea]">
          {hasRealTopics ? "Trending on Trackr" : "Popular topics"}
        </h3>
      </div>

      <div>
        {topics === null
          ? Array.from({ length: 5 }).map((_, i) => ( // as high as the real rows, so nothing below moves
              <div key={i} className="h-[76px] px-[21px] pt-3.5 space-y-2.5 animate-pulse">
                <div className="h-3 w-24 rounded bg-gray-200 dark:bg-[#2f3336]" />
                <div className="h-4 w-36 rounded bg-gray-200 dark:bg-[#2f3336]" />
              </div>
            ))
          : rows.map((row, i) => (
              <Link
                key={row.tag}
                href={`/explore?tag=${encodeURIComponent(row.tag)}`}
                prefetch={false}
                className="px-[21px] py-2.5 hover:bg-black/[0.03] dark:hover:bg-white/[0.03] transition-colors flex items-center justify-between group cursor-pointer"
              >
                <div className="min-w-0 pr-2">
                  <p className="text-[13px] text-[#536471] dark:text-[#71767b] leading-4">
                    {hasRealTopics ? `#${i + 1} on Trackr` : 'Topic'}
                  </p>
                  <p className="text-[15px] font-bold text-[#0f1419] dark:text-[#e7e9ea] leading-5 mt-0.5 truncate group-hover:underline">
                    #{row.tag}
                  </p>
                  <p className="text-[13px] text-[#536471] dark:text-[#71767b] leading-4 mt-0.5">
                    {row.subtitle}
                  </p>
                </div>
              </Link>
            ))}
      </div>

      <Link
        href="/explore"
        className="px-[21px] py-4 text-[14px] font-semibold text-violet-600 hover:bg-black/[0.03] dark:hover:bg-white/[0.03] block transition-colors"
      >
        Explore more
      </Link>
    </div>
  )
}
