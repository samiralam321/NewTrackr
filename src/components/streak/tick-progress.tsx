"use client"

import { useEffect, useState, useSyncExternalStore } from "react"
import { ChevronRight } from "lucide-react"
import { BottomSheet } from "@/components/ui/smooth-sheet"
import { StreakFlame } from "@/components/ui/streak-flame"
import { VerifiedBadge } from "@/components/ui/verified-badge"
import { TICKS, dayEndsAt, getStreakStatus, plural, type StreakFields } from "@/lib/utils/streak"

/*
 * The road to the ticks: Blue at 5 days in a row, Golden at 30, Diamond at 100.
 * TickCard sits on the profile, StreakNudge on Home (only on a day without a post yet).
 */

// The day ends at a different clock time for everyone, so it is only written in the browser
const never = () => () => {}
const useDayEnd = () => useSyncExternalStore(never, dayEndsAt, () => "")

const writePost = () => window.dispatchEvent(new CustomEvent("trackr:compose", { detail: { text: "" } }))

const POST_BUTTON = "shrink-0 h-9 px-4 rounded-full bg-violet-600 hover:bg-violet-700 text-white text-[14px] font-bold active:scale-[0.97] transition-[background-color,transform] cursor-pointer"

/** Three stretches, each ending in its tick. `held`: the level already owned, for the creator, whose Blue Tick needs no streak */
export function TickTrack({ streak, held = 0 }: { streak: number; held?: number }) {
  return (
    <ol className="flex" aria-label="Progress to the ticks">
      {TICKS.map((t, i) => {
        const before = TICKS[i - 1]
        const from = !before || (held >= before.level && streak < before.days) ? 0 : before.days
        const earned = streak >= t.days || held >= t.level
        const part = earned ? 1 : Math.max(0, (streak - from) / (t.days - from))
        return (
          <li key={t.level} className="flex-1 min-w-0" aria-label={`${t.name}, ${t.days} days, ${earned ? "earned" : `${plural(t.days - streak)} left`}`}>
            <div className="flex items-center gap-1.5">
              <span className={`relative flex-1 h-1.5 rounded-full bg-[#eff3f4] dark:bg-[#2f3336] overflow-hidden ${i ? "ml-1.5" : ""}`}>
                {part > 0 && <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${part * 100}%`, background: t.color }} />}
              </span>
              <VerifiedBadge level={t.level} size="md" muted={!earned} />
            </div>
            <p className={`mt-1 text-right text-[12px] tabular-nums ${earned ? "font-bold text-[#0f1419] dark:text-[#e7e9ea]" : "text-[#536471] dark:text-[#8b98a5]"}`}>{t.days} days</p>
          </li>
        )
      })}
    </ol>
  )
}

export function TickCard({ profile, own }: { profile: StreakFields; own: boolean }) {
  const [open, setOpen] = useState(false)
  const s = getStreakStatus(profile)
  const ends = useDayEnd()
  const title = s.streak ? `${s.streak}-day streak` : own ? "Start your streak" : "No streak right now"
  const line = !own
    ? s.tick ? `${s.tick.name} for ${s.tick.days}+ days in a row` : s.streak ? "Posting every day" : "Hasn't posted in the last day"
    : s.postedToday
      ? `Posted today. Come back tomorrow for day ${s.streak + 1}.`
      : s.streak
        ? `Post ${ends ? `before ${ends}` : "today"} to keep it`
        : s.ended ? `Your ${s.ended}-day streak ended. Post today to begin again.` : "Post today for day 1"

  return (
    <div className="mt-4 rounded-2xl border border-[#eff3f4] dark:border-[#2f3336] p-3.5" data-tick-card="">
      <div className="flex items-center gap-3">
        <span className="grid place-items-center w-10 h-10 rounded-full bg-[#f7f9f9] dark:bg-[#16181c] shrink-0">
          <StreakFlame days={s.streak} className="w-6 h-6" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-bold text-[#0f1419] dark:text-[#e7e9ea] tabular-nums">{title}</p>
          <p className="text-[13px] leading-[18px] text-[#536471] dark:text-[#8b98a5]">{line}</p>
        </div>
        {own && !s.postedToday && <button type="button" onClick={writePost} className={POST_BUTTON}>Post</button>}
      </div>
      {own && (
        <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className="mt-3 block w-full text-left rounded-xl cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-violet-600">
          <TickTrack streak={s.streak} held={s.held} />
          <span className="mt-2 flex items-center justify-between gap-2 text-[13px]">
            <span className="text-[#0f1419] dark:text-[#e7e9ea]">
              {s.next ? <><b className="tabular-nums">{s.left} more day{s.left === 1 ? "" : "s"}</b> to your {s.next.name}</> : "You have every tick. Keep it alive."}
            </span>
            <span className="inline-flex items-center shrink-0 text-violet-600 dark:text-violet-400 font-semibold">How it works<ChevronRight className="w-4 h-4" /></span>
          </span>
        </button>
      )}
      {own && <TickSheet open={open} onClose={() => setOpen(false)} streak={s.streak} held={s.held} ends={ends} />}
    </div>
  )
}

function TickSheet({ open, onClose, streak, held, ends }: { open: boolean; onClose: () => void; streak: number; held: number; ends: string }) {
  const gifted = TICKS.find(t => t.level === held && streak < t.days) // the creator's own Blue Tick
  return (
    <BottomSheet open={open} onClose={onClose} label="How ticks work" zIndex={300} className="md:max-w-[480px] md:mx-auto">
      <div className="px-5 pt-3 pb-6">
        <h2 className="text-[20px] font-extrabold text-[#0f1419] dark:text-[#e7e9ea]">Post every day, earn your tick</h2>
        <ul className="mt-3">
          {TICKS.map(t => {
            const earned = streak >= t.days || held >= t.level
            return (
              <li key={t.level} className="flex items-center gap-3.5 py-2.5">
                <VerifiedBadge level={t.level} className="[&_svg]:w-9 [&_svg]:h-9" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[16px] font-bold text-[#0f1419] dark:text-[#e7e9ea]">{t.name}</span>
                  <span className="block text-[14px] text-[#536471] dark:text-[#8b98a5]">{t.days} days in a row</span>
                </span>
                <span className={`text-[14px] tabular-nums ${earned ? "font-bold text-emerald-700 dark:text-emerald-400" : "text-[#536471] dark:text-[#8b98a5]"}`}>{earned ? "Earned" : `${plural(t.days - streak)} left`}</span>
              </li>
            )
          })}
        </ul>
        <ul className="mt-2 pt-4 border-t border-[#eff3f4] dark:border-[#2f3336] space-y-2 text-[14.5px] leading-5 text-[#536471] dark:text-[#8b98a5]">
          <li>One post or quote a day is enough. Likes, comments and reposts don&apos;t count.</li>
          {ends && <li>Each day ends at <b className="text-[#0f1419] dark:text-[#e7e9ea]">{ends}</b> your time.</li>}
          <li>{gifted ? `You made Trackr, so your ${gifted.name} always stays. The others follow your streak.` : "Miss a day and your streak starts again. Your tick goes away until you earn it back."}</li>
        </ul>
      </div>
    </BottomSheet>
  )
}

/** Home: a streak is running and today's post is still missing */
export function StreakNudge({ profile }: { profile?: StreakFields | null }) {
  const [latest, setLatest] = useState<StreakFields | null>(null)
  useEffect(() => {
    const update = (e: Event) => {
      const d = (e as CustomEvent<StreakFields>).detail
      if (d?.last_post_date) setLatest(d)
    }
    window.addEventListener("profile-updated", update)
    return () => window.removeEventListener("profile-updated", update)
  }, [])
  const ends = useDayEnd()
  const me = latest ? { ...profile, ...latest } : profile
  if (!ends || !me?.last_post_date) return null
  const s = getStreakStatus(me)
  if (!s.streak || s.postedToday) return null
  const wins = s.next && s.left === 1
  return (
    <div data-streak-nudge="" className="flex items-center gap-3 px-4 py-3 border-b border-[#eff3f4] dark:border-[#2f3336]">
      {wins ? <VerifiedBadge level={s.next!.level} className="[&_svg]:w-8 [&_svg]:h-8" /> : <StreakFlame days={s.streak} className="w-8 h-8" />}
      <p className="min-w-0 flex-1 text-[14px] leading-[19px] text-[#536471] dark:text-[#8b98a5]">
        <b className="block text-[15px] text-[#0f1419] dark:text-[#e7e9ea]">{wins ? `Post today to get your ${s.next!.name}` : `Keep your ${s.streak}-day streak`}</b>
        {wins || !s.next ? `Today ends at ${ends}` : `${plural(s.left)} to your ${s.next.name}. Today ends at ${ends}`}
      </p>
      <button type="button" onClick={writePost} className={POST_BUTTON}>Post</button>
    </div>
  )
}
