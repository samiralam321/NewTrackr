import type { SupabaseClient } from '@supabase/supabase-js'
import { getCacheEntry, setCacheEntry } from '@/lib/cache/client-cache'

export type TrendingTag = { tag: string; count: number }

const INTERNAL_TAG = /^(quote|repost|pinned|first):/i

/** Normalises "#dsa", "DSA" or "#DSA" to "DSA" */
export function normaliseTag(raw: string): string {
  return raw.trim().replace(/^#+/, '')
}

/**
 * Counts hashtags on recent posts. Internal tags (quote:/repost:) are ignored
 * and tags are merged case-insensitively, keeping the most common spelling.
 */
export async function fetchTrendingTags(
  supabase: SupabaseClient,
  { days = 30, limit = 8 }: { days?: number; limit?: number } = {}
): Promise<TrendingTag[]> {
  // Counting reads up to 1,000 posts, and what is trending hardly moves within minutes
  const key = `trending_${days}`
  const saved = getCacheEntry<TrendingTag[]>(key, 10 * 60_000)
  if (saved && !saved.isStale) return saved.data.slice(0, limit)
  let tags = await countTags(supabase, days, KEPT)
  // Quiet month: fall back to the most-used tags overall so discovery is never empty
  if (tags.length < 3) tags = await countTags(supabase, null, KEPT)
  if (tags.length) setCacheEntry(key, tags)
  return tags.slice(0, limit)
}

const KEPT = 12

async function countTags(supabase: SupabaseClient, days: number | null, limit: number): Promise<TrendingTag[]> {
  let query = supabase
    .from('posts')
    .select('tags')
    .order('created_at', { ascending: false })
    .limit(1000)
  if (days !== null) {
    query = query.gte('created_at', new Date(Date.now() - days * 86400000).toISOString())
  }
  const { data, error } = await query

  if (error || !data) return []

  const counts = new Map<string, { count: number; spellings: Map<string, number> }>()
  for (const row of data as { tags: string[] | null }[]) {
    const seen = new Set<string>()
    for (const raw of row.tags || []) {
      if (!raw || INTERNAL_TAG.test(raw)) continue
      const tag = normaliseTag(raw)
      if (!tag || tag.length > 40 || isCodeDirective(tag)) continue
      const key = tag.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      const entry = counts.get(key) || { count: 0, spellings: new Map() }
      entry.count += 1
      entry.spellings.set(tag, (entry.spellings.get(tag) || 0) + 1)
      counts.set(key, entry)
    }
  }

  return [...counts.values()]
    .map(e => ({
      tag: [...e.spellings.entries()].sort((a, b) => b[1] - a[1])[0][0],
      count: e.count,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
}

export function formatPostCount(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k posts`
  return `${n} post${n === 1 ? '' : 's'}`
}

/** C/C++ preprocessor words that show up as "#include" etc. inside pasted code */
const CODE_DIRECTIVES = new Set(['include', 'define', 'pragma', 'ifdef', 'ifndef', 'endif', 'undef', 'if', 'else', 'elif', 'error', 'import', 'region', 'endregion'])

export function isCodeDirective(tag: string): boolean {
  return CODE_DIRECTIVES.has(normaliseTag(tag).toLowerCase())
}

/**
 * Pulls hashtags out of post text. Code blocks and inline code are skipped,
 * a tag must start with a letter and follow a space or line start, and
 * duplicates are removed (case-insensitive). At most 10 tags.
 */
export function extractHashtags(content: string): string[] {
  const text = (content || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`\n]*`/g, ' ')
  const seen = new Set<string>()
  const tags: string[] = []
  for (const m of text.matchAll(/(^|\s)#([A-Za-z][\w-]{0,39})/g)) {
    const tag = m[2]
    const key = tag.toLowerCase()
    if (seen.has(key) || CODE_DIRECTIVES.has(key)) continue
    seen.add(key)
    tags.push(`#${tag}`)
    if (tags.length >= 10) break
  }
  return tags
}
