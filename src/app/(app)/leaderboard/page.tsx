import { createClient } from "@/lib/supabase/server"
import { TimelineLayout, ColumnHeader } from "@/components/layout/timeline-layout"
import { getAuthenticatedUserAndProfile } from "@/lib/auth/get-user-profile"
import { LeaderboardClient } from "@/components/leaderboard/leaderboard-client"

/** The last `count` UTC calendar days, oldest first, ending today */
function recentUtcDays(count: number): string[] {
  const now = Date.now()
  return Array.from({ length: count }, (_, i) =>
    new Date(now - (count - 1 - i) * 86400000).toISOString().split('T')[0]
  )
}

export default async function LeaderboardPage() {
  const [supabase, { user, profile }] = await Promise.all([createClient(), getAuthenticatedUserAndProfile()])

  // Arena days are UTC. Only past days and today can have results, so no future tabs.
  const recentDays = recentUtcDays(3)
  const todayStr = recentDays[recentDays.length - 1]

  // Days that actually had a challenge, newest first
  const { data: challengeRows } = await supabase
    .from('daily_challenges')
    .select('date')
    .lte('date', todayStr)
    .order('date', { ascending: false })
    .limit(5)

  const challengeDates = (challengeRows || []).map((r: { date: string }) => r.date)
  const dates = Array.from(new Set([...challengeDates, ...recentDays]))
    .sort()
    .slice(-6)

  const defaultDate = challengeDates.includes(todayStr) ? todayStr : (challengeDates[0] || todayStr)

  return (
    <TimelineLayout paged profile={profile} currentUserId={user?.id}>
      <ColumnHeader title="Leaderboard" backHref="/dashboard" subtitle="Daily Arena · top 50 by score" />
      <LeaderboardClient dates={dates} defaultDate={defaultDate} />
    </TimelineLayout>
  )
}
