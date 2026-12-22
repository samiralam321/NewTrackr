"use client"

import { useState, useEffect, useCallback, useMemo, useRef } from "react"
import Link from "next/link"
import { createClient } from "@/lib/supabase/client"
import { VerifiedBadge } from "@/components/ui/verified-badge"
import { getBadgeLevel } from "@/lib/utils/streak"
import { getCacheEntry, setCacheEntry } from "@/lib/cache/client-cache"

type Row = {
  score: number
  accuracy: number
  time_taken: number
  profiles: { id: string; full_name: string | null; avatar_url: string | null; challenge_rank?: string | null; consistency_score?: number | null } | null
}

const TTL = 180_000

function medal(accuracy: number): { name: string; cls: string } {
  if (accuracy >= 100) return { name: "Diamond", cls: "text-cyan-700 dark:text-cyan-300" }
  if (accuracy >= 80) return { name: "Gold", cls: "text-amber-700 dark:text-amber-300" }
  if (accuracy >= 60) return { name: "Silver", cls: "text-slate-600 dark:text-slate-300" }
  if (accuracy >= 40) return { name: "Bronze", cls: "text-orange-700 dark:text-orange-300" }
  return { name: "No medal", cls: "text-[#536471] dark:text-[#71767b]" }
}

const RANK_RING = ["ring-amber-400", "ring-slate-300", "ring-orange-400"]

function dateLabel(d: string) {
  const today = new Date().toISOString().slice(0, 10)
  if (d === today) return "Today"
  if (d === new Date(Date.now() - 86400000).toISOString().slice(0, 10)) return "Yesterday"
  // Arena days are UTC calendar days
  return new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })
}

export function LeaderboardClient({ dates, defaultDate }: { dates: string[]; defaultDate: string }) {
  const supabase = useMemo(() => createClient(), [])
  const [activeDate, setActiveDate] = useState(defaultDate)
  const [rows, setRows] = useState<Record<string, Row[]>>({})

  const load = useCallback(async (date: string) => {
    const { data } = await supabase
      .from("attempts")
      .select("score, accuracy, time_taken, profiles ( id, full_name, avatar_url, challenge_rank, consistency_score )")
      .eq("challenge_date", date)
      .order("score", { ascending: false })
      .order("time_taken", { ascending: true })
      .limit(50)
    if (data) {
      setRows(prev => ({ ...prev, [date]: data as unknown as Row[] }))
      setCacheEntry(`leaderboard_${date}`, data)
    }
  }, [supabase])

  useEffect(() => {
    const cached = getCacheEntry<Row[]>(`leaderboard_${activeDate}`, TTL)
    if (cached) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- show cached standings instantly
      setRows(prev => ({ ...prev, [activeDate]: cached.data }))
    }
    if (!cached || cached.isStale) load(activeDate)

    const channel = supabase
      .channel(`leaderboard_${activeDate}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "attempts", filter: `challenge_date=eq.${activeDate}` }, () => load(activeDate))
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [activeDate, load, supabase])

  const list = rows[activeDate]
  const tabsRef = useRef<HTMLDivElement>(null)

  // Keep the selected day visible when the strip scrolls on narrow screens
  useEffect(() => {
    const el = tabsRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')
    el?.scrollIntoView({ block: "nearest", inline: "center" })
  }, [activeDate])

  return (
    <>
      {/* Date tabs sit under the sticky header, X style */}
      <div ref={tabsRef} role="tablist" aria-label="Arena day" className="sticky top-[53px] z-20 flex overflow-x-auto no-scrollbar bg-white/85 dark:bg-black/80 backdrop-blur-xl border-b border-[#eff3f4] dark:border-[#2f3336]">
        {dates.map(d => {
          const on = d === activeDate
          return (
            <button
              key={d}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setActiveDate(d)}
              className="relative flex-1 min-w-fit h-12 px-4 text-[15px] whitespace-nowrap hover:bg-black/[0.03] dark:hover:bg-white/[0.04] cursor-pointer"
            >
              <span className={on ? "font-bold text-[#0f1419] dark:text-[#e7e9ea]" : "font-medium text-[#536471] dark:text-[#71767b]"}>{dateLabel(d)}</span>
              {on && <span className="absolute bottom-0 left-1/2 -translate-x-1/2 h-1 w-12 rounded-full bg-violet-600" />}
            </button>
          )
        })}
      </div>

      {!list ? (
        <ul aria-busy="true">
          {[0, 1, 2, 3].map(i => (
            <li key={i} className="flex items-center gap-3 px-4 py-3 border-b border-[#eff3f4] dark:border-[#2f3336]">
              <div className="w-6 h-4 rounded skeleton-shimmer" />
              <div className="w-11 h-11 rounded-full skeleton-shimmer" />
              <div className="flex-1 space-y-1.5"><div className="h-3.5 w-1/3 rounded skeleton-shimmer" /><div className="h-3 w-1/5 rounded skeleton-shimmer" /></div>
              <div className="h-5 w-10 rounded skeleton-shimmer" />
            </li>
          ))}
        </ul>
      ) : list.length === 0 ? (
        <div className="px-8 py-14 text-center">
          <p className="text-[20px] font-extrabold text-[#0f1419] dark:text-[#e7e9ea]">No one has played yet</p>
          <p className="mt-1 text-[15px] text-[#536471] dark:text-[#71767b]">Finish the day&apos;s Arena and your score shows up here.</p>
          <Link href="/challenges" className="mt-5 inline-flex h-10 items-center px-5 rounded-full bg-violet-600 text-white text-[14px] font-bold hover:bg-violet-700">
            Play today&apos;s Arena
          </Link>
        </div>
      ) : (
        <ol>
          {list.map((a, i) => {
            const m = medal(Number(a.accuracy))
            const p = a.profiles
            const mins = Math.floor(a.time_taken / 60)
            return (
              <li key={`${p?.id ?? i}`} className="border-b border-[#eff3f4] dark:border-[#2f3336]">
                <Link href={p?.id ? `/profile/${p.id}` : "#"} className="flex items-center gap-3 px-4 py-3 hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors">
                  <span className={`w-7 text-center text-[15px] font-bold tabular-nums ${i < 3 ? "text-[#0f1419] dark:text-[#e7e9ea]" : "text-[#536471] dark:text-[#71767b]"}`}>{i + 1}</span>
                  {/* eslint-disable-next-line @next/next/no-img-element -- avatars come from several hosts */}
                  <img
                    src={p?.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(p?.full_name || "User")}&background=7C3AED&color=fff`}
                    alt=""
                    className={`w-11 h-11 rounded-full object-cover ${i < 3 ? `ring-2 ring-offset-2 ring-offset-white dark:ring-offset-black ${RANK_RING[i]}` : ""}`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1 text-[15px] font-bold text-[#0f1419] dark:text-[#e7e9ea] min-w-0">
                      <span className="truncate">{p?.full_name || "Student"}</span>
                      <VerifiedBadge level={getBadgeLevel(p?.consistency_score ?? 0, p)} nameOrHandle={p} />
                    </div>
                    <p className="text-[13.5px] text-[#536471] dark:text-[#71767b] tabular-nums">
                      <span className={`font-semibold ${m.cls}`}>{m.name}</span> · {a.accuracy}% · {mins > 0 ? `${mins}m ` : ""}{a.time_taken % 60}s
                    </p>
                  </div>
                  <span className="text-[18px] font-extrabold tabular-nums text-[#0f1419] dark:text-[#e7e9ea]">{a.score}</span>
                </Link>
              </li>
            )
          })}
        </ol>
      )}
    </>
  )
}
