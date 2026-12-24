import "server-only"
import type { SupabaseClient } from "@supabase/supabase-js"

export type ArenaQuestion = { id: string; topic: string; difficulty: string; question: string; options: string[] }
type Day = { ids: string[]; questions: ArenaQuestion[]; at: number }

/**
 * Today's five questions are the same for everyone, and the phone fetches the Arena in advance each time Trackr opens.
 * This server keeps them for ten minutes instead of asking the database twice per student. They never include answers.
 * Only call it for someone who is signed in: the database checks that just for whoever fills the copy.
 */
const KEEP = 10 * 60_000
let kept: (Day & { date: string }) | null = null

/** Null when the database can't say (an older setup without the function, or no questions yet) */
export async function arenaDay(supabase: SupabaseClient, date: string): Promise<Day | null> {
  if (kept?.date === date && Date.now() - kept.at < KEEP) return kept
  const { data: ids, error } = await supabase.rpc("ensure_daily_challenge", { p_date: date })
  if (error || !Array.isArray(ids) || !ids.length) return null
  const { data } = await supabase.from("questions").select("id, topic, difficulty, question, options").in("id", ids)
  const day = { date, ids: ids as string[], questions: (data || []) as ArenaQuestion[], at: Date.now() }
  if (day.questions.length === ids.length) kept = day
  return day
}
