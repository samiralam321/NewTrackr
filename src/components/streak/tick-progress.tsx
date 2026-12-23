"use client"

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react"
import { X } from "lucide-react"
import { BottomSheet } from "@/components/ui/smooth-sheet"
import { LiveFlame } from "@/components/streak/live-flame"
import { StreakFlame } from "@/components/ui/streak-flame"
import { VerifiedBadge } from "@/components/ui/verified-badge"
import { nudgeWords, quietNudge, takeNudge } from "@/lib/streak-nudge"
import { TICKS, dayEndsAt, getStreakStatus, plural, type StreakFields } from "@/lib/utils/streak"

/*
 * The road to the ticks: Blue at 5 days in a row, Golden at 30, Diamond at 100.
 * StreakStat sits on the profile, StreakNudge on Home (rarely, on a day without a post yet).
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

/** The streak on a profile: one quiet number next to the followers. On your own profile it opens the details. */
export function StreakStat({ profile, own }: { profile: StreakFields; own: boolean }) {
  const [open, setOpen] = useState(false)
  const s = getStreakStatus(profile)
  if (!own && !s.streak) return null
  const label = s.streak
    ? <><b className="text-[#0f1419] dark:text-[#e7e9ea] tabular-nums">{s.streak}</b> day streak</>
    : "Start a streak"
  const look = "inline-flex items-center gap-1 text-[#536471] dark:text-[#71767b]"
  if (!own) return <span className={look}><StreakFlame days={s.streak} className="w-[17px] h-[17px]" />{label}</span>
  return (
    <>
      <button type="button" data-streak-stat="" onClick={() => setOpen(true)} aria-haspopup="dialog" className={`${look} relative cursor-pointer hover:underline rounded outline-none focus-visible:ring-2 focus-visible:ring-violet-600 before:absolute before:-inset-x-2 before:-inset-y-3`}>
        <StreakFlame days={s.streak} className="w-[17px] h-[17px]" />
        <span>{label}</span>
      </button>
      <StreakSheet open={open} onClose={() => setOpen(false)} profile={profile} />
    </>
  )
}

function StreakSheet({ open, onClose, profile }: { open: boolean; onClose: () => void; profile: StreakFields }) {
  const ends = useDayEnd()
  // A closed sheet stays in the page. The fire goes out once it has slid away, and is lit again the next time.
  const [glowing, setGlowing] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setGlowing(open), open ? 0 : 500)
    return () => clearTimeout(t)
  }, [open])
  const { streak, held, postedToday, ended } = getStreakStatus(profile)
  const gifted = TICKS.find(t => t.level === held && streak < t.days) // the creator's own Blue Tick
  const line = postedToday
    ? `Posted today. Come back tomorrow for day ${streak + 1}.`
    : streak
      ? `Post ${ends ? `before ${ends.replace(/\s/g, "\u00a0")}` : "today"} to keep it.`
      : ended ? `Your ${ended}-day streak ended. Post today to begin again.` : "Post today for day 1."
  return (
    <BottomSheet open={open} onClose={onClose} label="Your streak" zIndex={300} className="md:max-w-[480px] md:mx-auto">
      <div className="px-5 pt-3 pb-6">
        <div className="flex items-center gap-3.5">
          {/* As wide as the ticks below, so all the names start on one line */}
          <span className="flex w-10 shrink-0 justify-center -my-1">{open || glowing ? <LiveFlame days={streak} className="w-14 h-14" /> : <StreakFlame days={streak} className="w-14 h-14" />}</span>
          <div className="min-w-0 flex-1">
            <h2 className="text-[21px] leading-[26px] font-extrabold text-[#0f1419] dark:text-[#e7e9ea]">{streak ? `${streak}-day streak` : "Start your streak"}</h2>
            <p className="mt-0.5 text-[14px] leading-[19px] text-balance text-[#536471] dark:text-[#8b98a5]">{line}</p>
          </div>
          {!postedToday && <button type="button" onClick={() => { onClose(); writePost() }} className={POST_BUTTON}>Post</button>}
        </div>
        <ul className="mt-4 pt-2 border-t border-[#eff3f4] dark:border-[#2f3336]">
          {TICKS.map(t => {
            const earned = streak >= t.days || held >= t.level
            return (
              <li key={t.level} className="flex items-center gap-3.5 py-2.5">
                <span className="flex w-10 shrink-0 justify-center"><VerifiedBadge level={t.level} muted={!earned} className="[&_svg]:w-8 [&_svg]:h-8" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15.5px] font-bold text-[#0f1419] dark:text-[#e7e9ea]">{t.name}</span>
                  <span className="block text-[14px] text-[#536471] dark:text-[#8b98a5]">{t.days} days in a row</span>
                </span>
                <span className={`text-[14px] tabular-nums ${earned ? "font-bold text-emerald-700 dark:text-emerald-400" : "text-[#536471] dark:text-[#8b98a5]"}`}>{earned ? "Earned" : `${plural(t.days - streak)} left`}</span>
              </li>
            )
          })}
        </ul>
        <p className="mt-2 pt-4 border-t border-[#eff3f4] dark:border-[#2f3336] text-[14px] leading-5 text-[#536471] dark:text-[#8b98a5]">
          One post or quote a day keeps it going.{" "}
          {gifted ? `You made Trackr, so your ${gifted.name} always stays. The others follow your streak.` : "Miss a day and it starts again, and the tick goes with it."}
        </p>
      </div>
    </BottomSheet>
  )
}

/** Home, now and then: a reminder of today's post. When it may appear is decided in lib/streak-nudge.ts. */
export function StreakNudge({ profile }: { profile?: StreakFields | null }) {
  const [latest, setLatest] = useState<StreakFields | null>(null)
  const [on, setOn] = useState(false)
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
  const s = getStreakStatus(me)
  const uid = profile?.id

  // Asked when Trackr is opened or comes back to the front, not on every visit to Home. Leaving Home takes it away.
  const status = useRef(s)
  useLayoutEffect(() => { status.current = s })
  const asked = useRef(false)
  useLayoutEffect(() => {
    if (!uid) return
    const ask = () => { if (document.visibilityState === "visible" && takeNudge(uid, status.current)) setOn(true) }
    if (!asked.current) { asked.current = true; ask() }
    document.addEventListener("visibilitychange", ask)
    return () => { document.removeEventListener("visibilitychange", ask); setOn(false) }
  }, [uid])

  if (!on || !ends || !uid || !s.streak || s.postedToday) return null
  const wins = s.next && s.left === 1
  const [title, line] = nudgeWords(s, ends)
  return (
    <div data-streak-nudge="" className="flex items-center gap-3 pl-4 pr-2 py-3 border-b border-[#eff3f4] dark:border-[#2f3336]">
      {wins ? <VerifiedBadge level={s.next!.level} className="[&_svg]:w-8 [&_svg]:h-8" /> : <StreakFlame days={s.streak} className="w-8 h-8" />}
      <p className="min-w-0 flex-1 text-[14px] leading-[19px] text-[#536471] dark:text-[#8b98a5]">
        <b className="block text-[15px] text-[#0f1419] dark:text-[#e7e9ea]">{title}</b>
        {line}
      </p>
      <button type="button" onClick={writePost} className={POST_BUTTON}>Post</button>
      <button
        type="button"
        onClick={() => { quietNudge(uid); setOn(false) }}
        aria-label="Hide reminder"
        className="grid place-items-center w-9 h-9 -ml-1.5 shrink-0 rounded-full text-[#536471] dark:text-[#8b98a5] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] active:bg-black/[0.05] dark:active:bg-white/[0.08] transition-colors cursor-pointer"
      >
        <X className="w-[18px] h-[18px]" />
      </button>
    </div>
  )
}
