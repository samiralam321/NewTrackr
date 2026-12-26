import "server-only"
import { after } from "next/server"
import { unstable_cache } from "next/cache"
import { aiReady } from "@/lib/ai/model"
import type { AiToday, Edition } from "./types"
import { wordFor } from "./words"
import { writeStories } from "./write"

/**
 * AI Today makes itself: the first visit after 6 in the morning (or the daily call in vercel.json) has the new
 * edition written, while yesterday's is still shown. Each is a few KB in the server's cache, nothing is in the
 * database, and after six days an edition is gone by itself.
 */
const DAY = 86_400_000
const KEEP_DAYS = 6
const KEEP_SECONDS = KEEP_DAYS * 86_400
const START = 5.5 * 3_600_000 - 6 * 3_600_000 // India is 5:30 ahead; the day starts at 6
const REST_MS = 10 * 60_000

const dayAt = (ms: number) => new Date(ms + START).toISOString().slice(0, 10)

class NotMade extends Error {}

/** The edition of a day from the cache. With `make` it is written if it isn't there; without, that is an error (never cached). */
const edition = (day: string, make: (() => Promise<Edition>) | null) =>
  unstable_cache(async () => { if (!make) throw new NotMade(); return make() }, ["ai-today-4", day], { revalidate: KEEP_SECONDS })()

const look = (day: string) => edition(day, null).catch(() => null)

let making: Promise<Edition | null> | null = null
let restUntil = 0

function makeToday(now: number) {
  const day = dayAt(now)
  const write = async () => {
    // Nothing that was in one of the last editions comes back
    const last = await Promise.all(Array.from({ length: KEEP_DAYS - 1 }, (_, i) => look(dayAt(now - (i + 1) * DAY))))
    return edition(day, async () => ({ day, stories: await writeStories(last.flatMap(e => e?.stories ?? [])), word: wordFor(day) }))
  }
  return making ??= write()
    .catch(err => {
      console.warn("AI Today:", err instanceof Error ? err.message : "failed")
      restUntil = Date.now() + REST_MS
      return null
    })
    .finally(() => { making = null })
}

export async function getAiToday(): Promise<AiToday> {
  const now = Date.now()
  const [today, before] = await Promise.all([look(dayAt(now)), look(dayAt(now - DAY))])
  if (today || !aiReady() || now < restUntil) return { today, before }
  const made = makeToday(now)
  if (!before) return { today: await made, before }
  after(() => made) // nobody waits for it: yesterday's is there to read
  return { today: null, before }
}
