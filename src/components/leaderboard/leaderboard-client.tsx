"use client"

import { someoneHere } from "@/lib/someone-here"
import { smallImage } from "@/lib/small-image"
import { memo, useState, useEffect, useCallback, useMemo, useRef } from "react"
import { SwipePager } from "@/components/ui/swipe-pager"
import { TabBar } from "@/components/ui/tab-bar"
import Link from "next/link"
import { createClient } from "@/lib/supabase/client"
import { VerifiedBadge } from "@/components/ui/verified-badge"
import { getBadgeLevel } from "@/lib/utils/streak"
import { getCacheEntry, setCacheEntry } from "@/lib/cache/client-cache"

type Row = {
  score: number
  accuracy: number
  time_taken: number
  profiles: { id: string; full_name: string | null; avatar_url: string | null; challenge_rank?: string | null; consistency_score?: number | null; last_post_date?: string | null } | null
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
      .select("score, accuracy, time_taken, profiles ( id, full_name, avatar_url, challenge_rank, consistency_score, last_post_date )")
      .eq("challenge_date", date)
      .order("score", { ascending: false })
      .order("time_taken", { ascending: true })
      .limit(50)
    if (data) {
      setRows(prev => ({ ...prev, [date]: data as unknown as Row[] }))
      setCacheEntry(`leaderboard_${date}`, data)
    }
  }, [supabase])

  // The open day, and the days next to it so a swipe shows their standings at once
  useEffect(() => {
    const at = dates.indexOf(activeDate)
    for (const d of [activeDate, dates[at - 1], dates[at + 1]]) {
      if (!d) continue
      const cached = getCacheEntry<Row[]>(`leaderboard_${d}`, TTL)
      // eslint-disable-next-line react-hooks/set-state-in-effect -- show cached standings instantly
      if (cached) setRows(prev => ({ ...prev, [d]: cached.data }))
      // Today's: always, you may have just finished it yourself
      if (!cached || cached.isStale || (d === activeDate && d === new Date().toISOString().slice(0, 10))) load(d)
    }
  }, [activeDate, dates, load])

  // Today's standings are read again every 20 to 25 seconds while you look at them. Every viewer used to reload the
  // whole board for each student who finished: 100 students and 100 viewers made 10,000 reloads. The spread keeps
  // phones that opened it together from asking together.
  useEffect(() => {
    if (activeDate !== new Date().toISOString().slice(0, 10)) return // an earlier day is final
    const check = () => { if (document.visibilityState === "visible" && navigator.onLine && someoneHere()) void load(activeDate) }
    const every = setInterval(check, 20_000 + Math.random() * 5_000)
    document.addEventListener("visibilitychange", check)
    return () => { clearInterval(every); document.removeEventListener("visibilitychange", check) }
  }, [activeDate, load])

  const barRef = useRef<HTMLDivElement>(null)
  const tabs = useMemo(() => dates.map(d => ({ id: d, label: dateLabel(d) })), [dates])

  return (
    <>
      {/* Date tabs sit under the header, X style */}
      <TabBar tabs={tabs} value={activeDate} onChange={setActiveDate} label="Arena day" barRef={barRef} className="border-b border-[#eff3f4] dark:border-[#2f3336]" />
      <div className="flex-1 min-h-0">
        <SwipePager index={dates.indexOf(activeDate)} onIndexChange={i => setActiveDate(dates[i])} barRef={barRef} panelClassName="pb-24 md:pb-0">
          {dates.map(d => <Standings key={d} list={rows[d]} />)}
        </SwipePager>
      </div>
    </>
  )
}

const Standings = memo(function Standings({ list }: { list?: Row[] }) {
  return (
    <>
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
                    src={smallImage(p?.avatar_url, 128) || `https://ui-avatars.com/api/?name=${encodeURIComponent(p?.full_name || "User")}&background=7C3AED&color=fff`}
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
})
