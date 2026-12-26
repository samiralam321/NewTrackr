import "server-only"
import { decode, parsePage, withoutTracking } from "@/lib/opportunities/live/telegram"

/**
 * The AI news of the last days, from official blogs, newsrooms and the public channels in NEWS_SOURCES.
 * Nothing is stored: the feeds are read once a day, when the day's edition is made (see index.ts).
 */
export type Lead = { title: string; text: string; url: string; source: string; at: number; seenIn: number; score: number }

type Feed = { name: string; url: string; /** Everything in it is about AI */ ai?: boolean; /** Added to the score */ plus?: number; /** How long its posts stay news; 2 if not said */ days?: number }

const FEEDS: Feed[] = [
  // Science and "how is that possible"
  { name: "New Scientist", url: "https://www.newscientist.com/subject/technology/feed/", plus: 2, days: 5 },
  { name: "Live Science", url: "https://www.livescience.com/feeds/tag/artificial-intelligence", ai: true, plus: 2, days: 4 },
  { name: "ScienceDaily", url: "https://www.sciencedaily.com/rss/computers_math/artificial_intelligence.xml", ai: true, plus: 2, days: 4 },
  { name: "Tech Xplore", url: "https://techxplore.com/rss-feed/robotics-news/", ai: true, plus: 1, days: 5 },
  { name: "Tech Xplore", url: "https://techxplore.com/rss-feed/machine-learning-ai-news/", ai: true, plus: 0.5, days: 3 },
  { name: "SciTechDaily", url: "https://scitechdaily.com/feed/", plus: 2, days: 4 },
  { name: "Quanta Magazine", url: "https://www.quantamagazine.org/feed/", plus: 1, days: 6 },
  { name: "IEEE Spectrum", url: "https://spectrum.ieee.org/feeds/topic/robotics.rss", ai: true, plus: 0.5, days: 4 },
  { name: "New Atlas", url: "https://newatlas.com/index.rss", plus: 1, days: 3 },
  { name: "Interesting Engineering", url: "https://interestingengineering.com/feed", plus: 1, days: 3 },
  { name: "MIT News", url: "https://news.mit.edu/rss/topic/artificial-intelligence2", plus: 1, days: 4 },
  // Newsrooms
  { name: "BBC News", url: "https://feeds.bbci.co.uk/news/technology/rss.xml", plus: 1, days: 3 },
  { name: "The Guardian", url: "https://www.theguardian.com/technology/artificialintelligenceai/rss", ai: true, days: 3 },
  { name: "Sky News", url: "https://feeds.skynews.com/feeds/rss/technology.xml", days: 3 },
  { name: "WIRED", url: "https://www.wired.com/feed/tag/ai/latest/rss", ai: true, days: 3 },
  { name: "The Verge", url: "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml", ai: true, days: 3 },
  { name: "TechCrunch", url: "https://techcrunch.com/category/artificial-intelligence/feed/", ai: true, days: 3 },
  { name: "Ars Technica", url: "https://arstechnica.com/ai/feed/", ai: true, days: 3 },
  { name: "Gizmodo", url: "https://gizmodo.com/feed", plus: 1, days: 3 },
  { name: "404 Media", url: "https://www.404media.co/rss/", days: 3 },
  { name: "Business Insider", url: "https://www.businessinsider.com/rss", days: 3 },
  { name: "The Decoder", url: "https://the-decoder.com/feed/", ai: true },
  // India and the world outside the US
  { name: "The Indian Express", url: "https://indianexpress.com/section/technology/artificial-intelligence/feed/", ai: true, plus: 0.5, days: 3 },
  { name: "The Hindu", url: "https://www.thehindu.com/sci-tech/technology/feeder/default.rss", plus: 1, days: 3 },
  { name: "Mint", url: "https://www.livemint.com/rss/AI", ai: true, days: 3 },
  { name: "Rest of World", url: "https://restofworld.org/feed/latest/", plus: 1, days: 5 },
  // The companies themselves, for the really big news
  { name: "OpenAI", url: "https://openai.com/news/rss.xml", ai: true, days: 3 },
  { name: "Google DeepMind", url: "https://deepmind.google/blog/rss.xml", ai: true, days: 4 },
]

const HOUR = 3_600_000
const DAY = 24 * HOUR
const MAX_BYTES = 400_000 // some feeds carry years of posts; the newest come first
const UA = "Mozilla/5.0 (compatible; TrackrBot/1.0; +https://trackr-connect.vercel.app)"

const ABOUT_AI = /\b(A\.?I\.?|artificial intelligence|machine learning|deep learning|neural|LLMs?|GPT[\w.-]*|ChatGPT|Gemini|Claude|Copilot|Codex|OpenAI|Anthropic|DeepMind|Mistral|DeepSeek|Qwen|Llama|Grok|Sarvam|Hugging Face|chatbots?|agentic|robots?|robotic|humanoids?)\b/i
/** Not for this place, whatever it says */
/** Readers' letters, opinions and quizzes: "... | Brief letters" */
const NOT_NEWS = /\|\s*(brief )?letters?\b|^(letters?|opinion|editorial|quiz|podcast)\s*[:|]|\|\s*(opinion|editorial|podcast)\b/i
const LEAVE_OUT = /\b(sex\w*|porn\w*|nud(e|es|ity)|rape\w*|suicid\w*|murder\w*|kill(s|ed|ing|er)|epstein|terroris\w*|genocide|cocaine|abus(e|ed|ive)|misogyn\w*|horoscope|casino|betting|crypto\w*|bitcoin)\b/i
/** The same for the article itself: not next to a student's news */
const NOT_IN_TEXT = /\b(molest\w*|rap(e|ed|ist)|suicid\w*|child abuse|porn\w*|sexual\w*)\b/i
/** Useful to someone, but nobody would tell a friend about it */
const DULL = /\b(courses?|tutorials?|certificat\w+|how to|step[- ]by[- ]step|webinars?|cheat ?sheet|tips|guide|best \w+ (for|to|of)|\d+ (best|ways|tools|projects|books|libraries|tips|things)|review:|hands[- ]on|deals?|% off|lifetime|gift|sponsored|newsletter|podcast|in pictures|open thread|year in review|throwback|of 2026|in 2026|summit|conference|benchmarks?|framework|SDK|API|enterprise|workflows?|B2B|SaaS|raises?|raised|funding|valuation|series [a-f]|IPO|shares|stocks?|investors?|acquires?|acquisition|earnings|revenue|quarterly|appoints?|named head)\b/i
const POLITICS = /\b(trump|congress|senate|white house|election|president|parliament|lawsuits?|sues?|sued|court|judge|sanctions?|export controls?|trade war|regulat\w+|federal|oversight)\b/i
/** Words of news that makes people say "wait, what?" */
const WOW = /\b(first|discover\w*|scientists?|researchers?|robots?|robotic|humanoids?|brains?|mind|minds|consciou\w*|dreams?|secret\w*|myster\w*|ancient|space|moon|mars|apollo|alien\w*|planets?|stars?|animals?|dogs?|whales?|dolphins?|insects?|bacteria\w*|cells?|DNA|proteins?|cancer|cure|blind|paraly[sz]ed|language|decod\w+|solv\w+|crack\w*|math\w*|theorem|hypothesis|physics|quantum|nuclear|weird|strange\w*|bizarre|surpris\w+|shock\w*|unexpected\w*|rogue|escap\w+|cheat\w*|li(ed|es|ar)|hid(den|ing)?|fake\w*|clon\w+|voices?|wedding|poet\w*|hack\w*|world's|record|never|human[- ]like|smarter|beats?|teen\w*|year-old|glow\w*|invisible|invent\w*)\b/gi
const INDIA = /\b(India\w*|Bengaluru|Bangalore|Hyderabad|Mumbai|Delhi|IITs?|Sarvam|Infosys|TCS|Wipro|Jio|Reliance)\b/

/** Places that are not a source to send a student to */
const NOT_A_SOURCE = /^https?:\/\/([\w-]+\.)*(t\.me|telegram\.(me|org)|x\.com|twitter\.com|bsky\.app|threads\.(net|com)|instagram\.com|facebook\.com|tiktok\.com|youtube\.com|youtu\.be|reddit\.com|linkedin\.com|whatsapp\.com)\b/i

/** Pages that most students here can't read */
const OTHER_LANGUAGE = /^https?:\/\/([\w-]+\.)+(cn|ru|jp|kr|de|fr|es|it|pl|ua|tr|br|cz|nl|se|ir|vn|id|th)(\/|$)|\/\/(cn|zh|ja|ko|ru|es|de|fr)\./i

const channels = () => [...new Set((process.env.NEWS_SOURCES ?? "").split(",").map(s => s.trim()).filter(s => /^[A-Za-z]\w{3,31}$/.test(s)))]

async function read(url: string): Promise<string> {
  const res = await fetch(url, { headers: { "User-Agent": UA }, cache: "no-store", signal: AbortSignal.timeout(9000) })
  if (!res.ok || !res.body) throw new Error(String(res.status))
  const reader = res.body.getReader()
  const parts: Uint8Array[] = []
  let size = 0
  while (size < MAX_BYTES) {
    const { done, value } = await reader.read()
    if (done) break
    parts.push(value)
    size += value.length
  }
  void reader.cancel().catch(() => {})
  return Buffer.concat(parts).toString("utf8")
}

/** Text from a piece of a feed: tags, CDATA and doubly escaped HTML taken away */
export const plain = (s = "") => decode(decode(s.replace(/<!\[CDATA\[|\]\]>/g, "")).replace(/<(script|style|figure)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " "))
  .replace(/[\u200B-\u200F\u2060\uFEFF]/g, "").replace(/\s+/g, " ").trim()

const tag = (xml: string, name: string) => xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"))?.[1]

type Raw = Omit<Lead, "seenIn" | "score"> & { plus: number; ai: boolean; maxAge: number }

function parseFeed(xml: string, feed: Feed): Raw[] {
  return [...xml.matchAll(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi)].flatMap(([block]) => {
    const link = decode(tag(block, "link")?.replace(/<!\[CDATA\[|\]\]>/g, "").trim() || block.match(/<link[^>]*rel="alternate"[^>]*href="([^"]+)"/i)?.[1] || block.match(/<link[^>]*href="([^"]+)"/i)?.[1] || "")
    const at = Date.parse(plain(tag(block, "pubDate") ?? tag(block, "published") ?? tag(block, "updated") ?? tag(block, "dc:date")))
    const title = plain(tag(block, "title"))
    if (!/^https:\/\//.test(link) || !title || !at) return []
    const text = plain(tag(block, "description") ?? tag(block, "summary") ?? tag(block, "content")).replace(/\s*The (post|article) .{5,200} appeared first on .*$/, "")
    return [{ title, text: text.slice(0, 1200), url: withoutTracking(link).replace(/[?&]at_\w+=[^&]*/g, ""), source: feed.name, at, plus: feed.plus ?? 0, ai: !!feed.ai, maxAge: (feed.days ?? 2) * DAY }]
  })
}

const SITES: Record<string, string> = { "businessinsider.com": "Business Insider", "bbc.com": "BBC News", "bbc.co.uk": "BBC News", "nytimes.com": "The New York Times", "arxiv.org": "arXiv", "github.com": "GitHub", "openai.com": "OpenAI", "anthropic.com": "Anthropic", "ycombinator.com": "Hacker News", "theverge.com": "The Verge", "techcrunch.com": "TechCrunch", "hackaday.io": "Hackaday" }
const siteName = (url: string) => {
  const host = new URL(url).hostname.replace(/^www\./, "")
  return SITES[host] ?? SITES[host.split(".").slice(-2).join(".")] ?? host
}

/** A post in a channel leads to what it is about: the first link in it that is not social media */
function parseChannel(html: string, name: string): Raw[] {
  return parsePage(html, name).flatMap(p => {
    const link = p.links.find(l => /^https:\/\//.test(l) && !NOT_A_SOURCE.test(l) && !OTHER_LANGUAGE.test(l))
    const lines = p.lines.map(l => l.replace(/[\p{Extended_Pictographic}\uFE0F]+/gu, "").trim()).filter(Boolean)
    if (!link || !lines.length) return []
    const title = lines[0].match(/^.{20,140}?[.!?](?=\s|$)/)?.[0] ?? lines[0].slice(0, 140)
    return [{ title, text: lines.join(" ").slice(0, 1500), url: withoutTracking(link), source: siteName(link), at: p.posted.getTime(), plus: 1, ai: false, maxAge: 2 * DAY }]
  })
}

const SMALL = new Set("the and for with from that this into over your their has have are was were will can could more than its his her how why what when who new now says said say all out about after just not but you our first year years 2026 2027 artificial intelligence company companies model models tech using use uses get gets make makes".split(" "))
const words = (s: string) => new Set((s.toLowerCase().match(/[a-z][a-z0-9-]*(?:[ -]?\d+(?:\.\d+)?)?|\d+(?:\.\d+)?/g) ?? []).map(w => w.replace(/'s$/, "")).filter(w => w.length > 2 && !SMALL.has(w)))

/** The same news from two sources: most of the shorter headline's words are in the other one */
export function sameNews(a: string, b: string): boolean {
  const [x, y] = [words(a), words(b)]
  const both = [...x].filter(w => y.has(w)).length
  return both >= 3 && both / Math.min(x.size, y.size) >= 0.5
}

const score = (r: Raw, now: number) => {
  const all = `${r.title} ${r.text}`
  return r.plus
    + 2.5 * Math.max(0, 1 - (now - r.at) / (4 * DAY))
    + 1.5 * Math.min(new Set((r.title.match(WOW) ?? []).map(w => w.toLowerCase())).size, 3)
    + 0.5 * Math.min(new Set((r.text.slice(0, 400).match(WOW) ?? []).map(w => w.toLowerCase())).size, 4)
    + (INDIA.test(all) ? 1 : 0)
    - (DULL.test(r.title) ? 5 : 0)
    - (POLITICS.test(r.title) ? 3 : 0)
}

/** The most useful leads first. `known`: titles and links that were in the last editions. */
export async function collect(known: { title: string; url: string }[], now = Date.now()): Promise<Lead[]> {
  const got = await Promise.allSettled([
    ...FEEDS.map(async f => parseFeed(await read(f.url), f)),
    ...channels().map(async name => parseChannel(await read(`https://t.me/s/${name}`), name)),
  ])
  const raw = got.flatMap(g => (g.status === "fulfilled" ? g.value : []))
    .filter(r => now - r.at < r.maxAge && r.at <= now + HOUR)
    .filter(r => (r.ai || ABOUT_AI.test(r.title) || (r.text.match(new RegExp(ABOUT_AI, "gi"))?.length ?? 0) > 1) && !LEAVE_OUT.test(r.title) && !NOT_NEWS.test(r.title) && !NOT_IN_TEXT.test(r.text))
    .filter(r => !known.some(k => k.url === r.url || sameNews(k.title, r.title)))
    .map(r => ({ ...r, score: score(r, now) }))
    .sort((a, b) => b.score - a.score)

  // News that several of them wrote about is what people talk about: together it counts once, and higher
  const groups: { lead: (typeof raw)[number]; from: Set<string> }[] = []
  for (const r of raw) {
    const g = groups.find(x => x.lead.url === r.url || sameNews(x.lead.title, r.title))
    if (g) g.from.add(r.source)
    else groups.push({ lead: r, from: new Set([r.source]) })
  }
  const perSource = new Map<string, number>()
  return groups
    .map(({ lead: { title, text, url, source, at, score }, from }) => ({ title, text, url, source, at, seenIn: from.size, score: score + 2 * (from.size - 1) }))
    .sort((a, b) => b.score - a.score)
    .filter(l => { const n = (perSource.get(l.source) ?? 0) + 1; perSource.set(l.source, n); return n <= 6 })
}

const MAX_IMAGE = 350_000 // it is for phones, on mobile data

/** Smaller copies of the same picture that the page mentions ("name-770x432.jpg", "/600x338/name.jpg"), the best size for a phone first */
function smaller(src: string, html: string): string[] {
  const [, start, end] = src.match(/^(.*\/)\d{3,4}x\d{3,4}(\/.*)$/) ?? []
  if (start) return [...new Set([...html.matchAll(/\/(\d{3,4})x(\d{3,4})\//g)].map(m => m[0]))].map(x => x.slice(1, -1).split("x").map(Number))
    .filter(([w, h]) => w >= 480 && w <= 1300 && Math.abs(w / h - 16 / 9) < 0.05).sort((x, y) => Math.abs(x[0] - 800) - Math.abs(y[0] - 800)).map(([w, h]) => `${start}${w}x${h}${end}`).slice(0, 2)
  const name = src.split("?")[0].match(/([^/]+?)(?:-\d+x\d+)?\.(jpe?g|png|webp)$/i)
  if (!name) return []
  const found = html.matchAll(new RegExp(`https://[^"'\\s,]*?${name[1].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}-(\\d+)x\\d+\\.${name[2]}`, "gi"))
  return [...new Map([...found].map(m => [m[0], Number(m[1])]))].filter(([, w]) => w >= 480 && w <= 1300).sort((x, y) => Math.abs(x[1] - 800) - Math.abs(y[1] - 800)).map(([u]) => u).slice(0, 2)
}

/** The picture the site itself gives for previews of the article. It is shown from there, never copied. */
async function previewImage(html: string, page: string): Promise<string | undefined> {
  const meta = html.match(/<meta[^>]+(?:property|name)=["'](?:og:image(?::secure_url)?|twitter:image)["'][^>]*>/i)?.[0]
  const src = decode(meta?.match(/content=["']([^"']+)["']/i)?.[1] ?? "")
  if (!src || /logo|default|placeholder|favicon/i.test(src)) return
  for (const candidate of [...smaller(src, html), src]) {
    try {
      const url = new URL(candidate, page).toString()
      if (!url.startsWith("https://")) continue
      const res = await fetch(url, { method: "HEAD", headers: { "User-Agent": UA }, cache: "no-store", signal: AbortSignal.timeout(4000) })
      const size = Number(res.headers.get("content-length") ?? 0)
      if (res.ok && /^image\/(jpe?g|png|webp|avif)/.test(res.headers.get("content-type") ?? "") && size < MAX_IMAGE) return url
    } catch { /* the next one, or no picture */ }
  }
}

/** The first paragraphs of the page itself, so that the summary rests on more than one line of a feed, and its picture */
export async function readPage(lead: Lead): Promise<{ text: string; image?: string } | null> {
  try {
    const html = await read(lead.url).catch(async () => { await new Promise(r => setTimeout(r, 1200)); return read(lead.url) })
    const body = html.match(/<article[\s\S]*?<\/article>/i)?.[0] ?? html
    const text = [...body.matchAll(/<p[\s>][\s\S]*?<\/p>/gi)].map(m => plain(m[0])).filter(p => p.length > 60 && !/cookie|subscribe|newsletter|sign up|all rights reserved|prices are in usd|catch all the|download the .{3,30} app|affiliate|your inbox/i.test(p)).join(" ")
      .replace(/This article has been reviewed according to.{0,250}credibility:/i, "").replace(/This summary was automatically generated using AI\.( Full disclaimer)?/i, "").trim()
    if (NOT_IN_TEXT.test(text)) return null
    return { text: text.length > lead.text.length ? text.slice(0, 1200) : lead.text.slice(0, 1200), image: await previewImage(html, lead.url) }
  } catch {
    return { text: lead.text }
  }
}
