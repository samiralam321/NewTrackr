'use client'

import type { getStreakStatus } from "@/lib/utils/streak"

/*
 * When Home may remind someone of today's post. A line that is always there stops being read, so it only comes when
 * it helps:
 *  - for a streak worth keeping (3 days or more) in the last hours of the day, or when today's post earns a tick
 *  - at most twice a day, hours apart, and on no more than 3 days a week (the day of a tick is always allowed)
 *  - closed by hand: not again for 3 days
 */

const HOUR = 3600_000
const DAY = 24 * HOUR
const LAST_HOURS = 10
const A_DAY = 2
const APART = 3 * HOUR
const DAYS_A_WEEK = 3
const QUIET_DAYS = 3

type Seen = { days: Record<string, number>; last: number; quiet: number }
const key = (uid: string) => `trackr_streak_nudge_${uid}`
const dayOf = (t: number) => new Date(t).toISOString().slice(0, 10) // streak days are UTC days

function read(uid: string): Seen {
  try {
    const s = JSON.parse(localStorage.getItem(key(uid)) || "null")
    if (s?.days) return s
  } catch {}
  return { days: {}, last: 0, quiet: 0 }
}
function write(uid: string, s: Seen) {
  try { localStorage.setItem(key(uid), JSON.stringify(s)) } catch {}
}

/** True when the reminder may be shown now; it is counted as shown. */
export function takeNudge(uid: string, s: ReturnType<typeof getStreakStatus>, now = Date.now()): boolean {
  if (!s.streak || s.postedToday) return false
  const earns = !!s.next && s.left === 1
  const left = DAY - (now % DAY)
  if (!earns && (s.streak < 3 || left > LAST_HOURS * HOUR)) return false

  const seen = read(uid)
  if (now < seen.quiet || now - seen.last < APART) return false
  const today = dayOf(now)
  const week = Object.keys(seen.days).filter(d => Date.parse(d) > now - 7 * DAY)
  if ((seen.days[today] ?? 0) >= A_DAY) return false
  if (!earns && week.filter(d => d !== today).length >= DAYS_A_WEEK) return false

  const days = Object.fromEntries(week.map(d => [d, seen.days[d]]))
  days[today] = (days[today] ?? 0) + 1
  write(uid, { ...seen, days, last: now })
  return true
}

export function quietNudge(uid: string, now = Date.now()) {
  write(uid, { ...read(uid), quiet: now + QUIET_DAYS * DAY })
}

/** A different thought every day, about the work instead of the counter */
export function nudgeWords(s: ReturnType<typeof getStreakStatus>, ends: string, now = Date.now()): [string, string] {
  if (s.next && s.left === 1) return [`Today's post earns your ${s.next.name}`, `${s.next.days} days in a row. Post before ${ends}.`]
  const words: [string, string][] = [
    ["What did you learn today?", "One line is enough. Someone here is learning the same thing."],
    ["Stuck on something?", "Write it down. Somebody may have solved it last week."],
    [`${s.streak} days in a row, nice work`, `Post before ${ends} to make it ${s.streak + 1}.`],
    ["Small progress counts too", "Finished a chapter, fixed a bug? Tell people about it."],
    ["How did today go?", "A quick note now is fun to read a month from now."],
  ]
  return words[Math.floor(now / DAY) % words.length]
}
