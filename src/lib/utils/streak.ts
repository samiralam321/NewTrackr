/**
 * Admin identity is decided by immutable account identifiers, never by display
 * name: anyone can rename themselves "Samir", but nobody else can own the
 * creator's user id or the unique @samCPer username.
 */
const ADMIN_USER_IDS = new Set(
  (process.env.NEXT_PUBLIC_ADMIN_USER_IDS || '149304fc-ee0a-4980-83ed-9ed88cf48d6d')
    .split(',')
    .map(id => id.trim().toLowerCase())
    .filter(Boolean)
)
const ADMIN_USERNAMES = new Set(
  (process.env.NEXT_PUBLIC_ADMIN_USERNAMES || 'samcper')
    .split(',')
    .map(u => u.trim().replace(/^@/, '').toLowerCase())
    .filter(Boolean)
)

export type AdminIdentity =
  | string
  | { id?: string | null; username?: string | null; last_post_date?: string | null }
  | null
  | undefined

export function isUserAdmin(who: AdminIdentity): boolean {
  if (!who) return false
  if (typeof who === 'string') {
    const clean = who.trim().toLowerCase()
    // Only exact ids or @handles count; free-text display names never do
    return ADMIN_USER_IDS.has(clean) || (clean.startsWith('@') && ADMIN_USERNAMES.has(clean.slice(1)))
  }
  if (who.id && ADMIN_USER_IDS.has(who.id.toLowerCase())) return true
  if (who.username && ADMIN_USERNAMES.has(who.username.replace(/^@/, '').toLowerCase())) return true
  return false
}

/** The ticks and how many days in a row they take. The database uses the same numbers (trackr_badge_level). */
export const TICKS = [
  { level: 1, days: 5, name: 'Blue Tick', color: '#1D9BF0' },
  { level: 2, days: 30, name: 'Golden Tick', color: '#EAB308' },
  { level: 3, days: 100, name: 'Diamond Tick', color: '#8B5CF6' },
] as const

export type StreakFields = { id?: string | null; username?: string | null; consistency_score?: number | null; last_post_date?: string | null }

export const plural = (days: number) => `${days} day${days === 1 ? '' : 's'}`

/** Streak days run from midnight to midnight UTC (5:30 AM in India), the same as in the database */
export const streakToday = () => new Date().toISOString().split('T')[0]

/** The clock time, where the reader is, at which today ends for streaks */
export function dayEndsAt() {
  const end = new Date()
  end.setUTCHours(24, 0, 0, 0)
  return end.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
}

/**
 * A streak only counts as "current" if the user posted today or yesterday (UTC).
 * consistency_score keeps its last value until the next post, so without this
 * check a 40-day streak from last month would still show as active.
 */
export function getCurrentStreak(
  consistencyScore?: number | null,
  lastPostDate?: string | null
): number {
  const score = consistencyScore || 0
  if (!score || !lastPostDate) return score
  return utcDayDiff(String(lastPostDate), streakToday()) <= 1 ? score : 0
}

/** The running streak of a person, 0 once a day was missed */
export const liveStreak = (p?: StreakFields | null) => getCurrentStreak(p?.consistency_score, p?.last_post_date)

const tickFor = (streak: number) => [...TICKS].reverse().find(t => streak >= t.days)

/** Where someone stands: streak, tick held, next tick and the days left to it */
export function getStreakStatus(p?: StreakFields | null) {
  const streak = liveStreak(p)
  // The tick next to the name, so the two always agree: the creator holds Blue without a streak and works towards Golden
  const held = getBadgeLevel(p?.consistency_score, p)
  const next = TICKS.find(t => t.level > held)
  return {
    streak,
    held,
    postedToday: !!streak && p?.last_post_date === streakToday(),
    tick: tickFor(streak),
    next,
    left: next ? next.days - streak : 0,
    /** Length of a streak that was lost */
    ended: !streak && (p?.consistency_score || 0) > 1 ? p!.consistency_score! : 0,
  }
}

/** Said right after the first post of a day. `held`: the level of the tick next to the name */
export function postedNote(streak: number, held: number) {
  const next = TICKS.find(t => t.level > held)
  return next ? `Day ${streak} of ${next.days} to your ${next.name}` : `Day ${streak} of your streak`
}

/** Fresh server data against what this page already knows: the later post wins, then the longer streak */
export function mergeStreak<T extends StreakFields>(server: T, local: StreakFields): T {
  const a = server?.last_post_date || '', b = local?.last_post_date || ''
  const keep = b > a || (b === a && (local?.consistency_score || 0) > (server?.consistency_score || 0))
  return keep ? { ...server, consistency_score: local.consistency_score, last_post_date: local.last_post_date } : server
}

/**
 * The tick next to a name. It lasts as long as the streak does, so pass a profile that includes last_post_date.
 * The creator account is always verified, and still moves up to Golden and Diamond like everyone else.
 */
export function getBadgeLevel(
  consistencyScore?: number | null | undefined,
  who?: AdminIdentity
): number {
  const last = who && typeof who === 'object' ? who.last_post_date : null
  const earned = tickFor(getCurrentStreak(consistencyScore, last))?.level ?? 0
  return isUserAdmin(who) ? Math.max(1, earned) : earned
}

export type StreakSnapshot = {
  consistency_score: number | null
  last_post_date: string | null
}

/** Read the streak fields before creating a post (used to detect new badges). */
export async function getStreakSnapshot(supabase: any, userId: string): Promise<StreakSnapshot | null> {
  const { data } = await supabase
    .from('profiles')
    .select('consistency_score, last_post_date')
    .eq('id', userId)
    .maybeSingle()
  return data ?? null
}

function utcDayDiff(fromDate: string, toDate: string): number {
  const [ty, tm, td] = toDate.split('-').map(Number)
  const [fy, fm, fd] = fromDate.split('-').map(Number)
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86400000)
}

/**
 * Call after a post is created.
 *
 * With migrations/20261220_security_hardening_v2.sql applied, the database
 * computes the streak in an AFTER INSERT trigger and ignores client writes to
 * these columns, so this function just reads the result. On older databases it
 * falls back to computing and writing the streak itself.
 */
export async function updateUserStreakAndBadge(
  supabase: any,
  userId: string,
  before?: StreakSnapshot | null
) {
  const { data: profile, error } = await supabase
    .from('profiles')
    .select('id, username, consistency_score, last_post_date')
    .eq('id', userId)
    .single()

  if (error || !profile) return { error }

  const todayStr = new Date().toISOString().split('T')[0]
  const baseline: StreakSnapshot = before ?? {
    consistency_score: profile.consistency_score,
    last_post_date: profile.last_post_date,
  }
  const oldScore = baseline.consistency_score || 0

  // Expected streak from the pre-post baseline
  let expected = oldScore
  if (!baseline.last_post_date) expected = 1
  else {
    const diff = utcDayDiff(String(baseline.last_post_date), todayStr)
    if (diff === 1) expected = oldScore + 1
    else if (diff > 1) expected = 1
    else expected = Math.max(oldScore, 1)
  }

  let newStreak = profile.consistency_score || 0
  const serverAlreadyUpdated = profile.last_post_date === todayStr && (!before || newStreak !== oldScore || before.last_post_date === todayStr)

  if (!serverAlreadyUpdated) {
    // Legacy database: write the streak from the client
    const { error: updateError } = await supabase
      .from('profiles')
      .update({ consistency_score: expected, last_post_date: todayStr })
      .eq('id', userId)
    if (updateError) return { error: updateError }

    // Re-read: if a protection trigger kept the old values, trust the server
    const { data: after } = await supabase
      .from('profiles')
      .select('consistency_score')
      .eq('id', userId)
      .maybeSingle()
    newStreak = after?.consistency_score ?? expected
  }

  const oldStreak = getCurrentStreak(oldScore, baseline.last_post_date)
  const level = getBadgeLevel(newStreak, { id: profile.id, username: profile.username })
  const isNewBadgeEarned = level > getBadgeLevel(oldStreak, { id: profile.id, username: profile.username })
  if (isNewBadgeEarned && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('badge-earned', { detail: { level, streak: newStreak } }))
  }

  return {
    streak: newStreak,
    badgeLevel: getBadgeLevel(newStreak, { id: profile.id, username: profile.username }),
    isNewBadgeEarned,
    /** This post was the first one of the day */
    isNewDay: baseline.last_post_date !== todayStr,
  }
}
