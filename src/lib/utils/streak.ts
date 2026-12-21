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
  | { id?: string | null; username?: string | null }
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
  if (!score || !lastPostDate) return score && !lastPostDate ? score : 0
  const todayStr = new Date().toISOString().split('T')[0]
  const [y, m, d] = todayStr.split('-').map(Number)
  const [ly, lm, ld] = String(lastPostDate).split('-').map(Number)
  const diff = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(ly, lm - 1, ld)) / 86400000)
  return diff <= 1 ? score : 0
}

export function getBadgeLevel(
  consistencyScore?: number | null | undefined,
  who?: AdminIdentity
): number {
  // The creator account always shows the verified badge
  if (isUserAdmin(who)) {
    return 1
  }
  const score = consistencyScore || 0
  if (score >= 100) return 3 // Legend Member (100+ days streak)
  if (score >= 30) return 2  // Elite Member (30+ days streak)
  if (score >= 5) return 1   // Verified Blue Tick (5+ consecutive days of posting)
  return 0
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

  const newBadgeLevel = getBadgeLevel(newStreak, profile)
  const oldBadgeLevel = getBadgeLevel(oldScore, profile)
  const isNewBadgeEarned = newBadgeLevel > oldBadgeLevel

  return {
    streak: newStreak,
    badgeLevel: newBadgeLevel,
    isNewBadgeEarned,
    oldBadgeLevel
  }
}
