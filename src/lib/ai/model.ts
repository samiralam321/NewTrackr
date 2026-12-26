import "server-only"
import { checkRateLimit } from "@/lib/security/api-security"

/**
 * The AI behind the writing help and Tracky's harder answers: open models on Groq's free plan (console.groq.com).
 * GROQ_API_KEY is set on the server only. Without it the writing help is hidden and Tracky uses the answers he has.
 *
 * The free plan allows a small number of requests per day for each model, so there is a second and a third one to go
 * to, and one student can't use them all up (allowed()).
 */
const URL = process.env.GROQ_URL || "https://api.groq.com/openai/v1/chat/completions"
const MODELS: { id: string; extra: Record<string, unknown> }[] = [
  { id: "openai/gpt-oss-120b", extra: { reasoning_effort: "low", include_reasoning: false } },
  { id: "qwen/qwen3.8-27b", extra: { reasoning_effort: "none" } },
  { id: "openai/gpt-oss-20b", extra: { reasoning_effort: "low", include_reasoning: false } },
]
const TOTAL_MS = 20_000

export const aiReady = () => !!process.env.GROQ_API_KEY

export class AiBusy extends Error {
  /** How long until a model is free again */
  constructor(readonly waitMs = 60_000) { super("busy") }
}

type Message = { role: "system" | "user" | "assistant"; content: string }

// A model that is used up is left alone until it says it is back
const restUntil = new Map<string, number>()

/** "2m59.56s", "7.66s", "12" -> milliseconds */
function wait(text: string | null): number {
  if (!text) return 0
  if (/^[\d.]+$/.test(text)) return Number(text) * 1000
  const [, h, m, s] = text.match(/^(?:(\d+)h)?(?:(\d+)m(?!s))?(?:([\d.]+)s)?/) ?? []
  return (Number(h || 0) * 3600 + Number(m || 0) * 60 + Number(s || 0)) * 1000
}

/** The answer in plain text, and whether it was cut off for want of room. Throws AiBusy when no model can answer right now. */
export async function askModel(messages: Message[], { maxTokens = 500, temperature = 0.6, json = false } = {}): Promise<{ text: string; cut: boolean }> {
  const until = Date.now() + TOTAL_MS
  for (const { id, extra } of MODELS) {
    if ((restUntil.get(id) ?? 0) > Date.now()) continue
    const left = until - Date.now()
    if (left < 2000) break
    try {
      const res = await fetch(URL, {
        method: "POST",
        cache: "no-store",
        headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, "Content-Type": "application/json" },
        // The limit includes what the model thinks before it writes
        body: JSON.stringify({ model: id, messages, temperature, max_completion_tokens: maxTokens + 400, ...(json && { response_format: { type: "json_object" } }), ...extra }),
        signal: AbortSignal.timeout(Math.min(left, 12_000)),
      })
      if (!res.ok) {
        void res.body?.cancel().catch(() => {})
        // 429: used up for this minute or for today. Anything else: try again in a minute.
        const pause = res.status === 429 ? wait(res.headers.get("retry-after")) || 60_000 : 60_000
        restUntil.set(id, Date.now() + Math.min(Math.max(pause, 5_000), 6 * 3600_000))
        console.warn(`AI ${id}: ${res.status}`)
        continue
      }
      const data = await res.json()
      const text = String(data?.choices?.[0]?.message?.content ?? "").replace(/<think>[\s\S]*?<\/think>/g, "").trim()
      if (text) return { text, cut: data?.choices?.[0]?.finish_reason === "length" }
    } catch (err) {
      console.warn(`AI ${id}:`, err instanceof Error ? err.name : "failed")
    }
  }
  const free = Math.min(...MODELS.map(m => restUntil.get(m.id) ?? 0)) - Date.now()
  throw new AiBusy(free > 0 ? free : undefined)
}

/** A fair share for everyone: some requests a minute, and some a day */
export function overLimit(kind: "write" | "ask", userId: string): "minute" | "day" | null {
  if (!checkRateLimit(`ai:${kind}:m:${userId}`, 6, 60_000).allowed) return "minute"
  return checkRateLimit(`ai:${kind}:d:${userId}`, 25, 24 * 3600_000).allowed ? null : "day"
}
