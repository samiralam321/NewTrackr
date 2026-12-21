import { createClient } from '@supabase/supabase-js'

export type CommunityStats = {
  students: number
  posts: number
  colleges: number
  activeStreaks: number
}

const EMPTY: CommunityStats = { students: 0, posts: 0, colleges: 0, activeStreaks: 0 }

/**
 * Real, public community numbers for the landing page. Uses the anon key with
 * no cookies so the page can stay statically rendered (revalidated hourly).
 */
export async function getCommunityStats(): Promise<CommunityStats> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return EMPTY

  try {
    const supabase = createClient(url, key, { auth: { persistSession: false } })
    const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0]

    const [students, posts, colleges, active] = await Promise.all([
      supabase.from('profiles').select('id', { count: 'exact', head: true }),
      supabase.from('posts').select('id', { count: 'exact', head: true }),
      supabase.from('profiles').select('college').not('college', 'is', null).limit(5000),
      supabase
        .from('profiles')
        .select('id', { count: 'exact', head: true })
        .gte('last_post_date', yesterday)
        .gt('consistency_score', 0),
    ])

    const distinctColleges = new Set(
      (colleges.data || [])
        .map((r: { college: string | null }) => (r.college || '').trim().toLowerCase())
        .filter(Boolean)
    )

    return {
      students: students.count || 0,
      posts: posts.count || 0,
      colleges: distinctColleges.size,
      activeStreaks: active.count || 0,
    }
  } catch {
    return EMPTY
  }
}

export function formatStat(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1).replace(/\.0$/, '')}M+`
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1).replace(/\.0$/, '')}K+`
  return String(n)
}
