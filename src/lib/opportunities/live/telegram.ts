import type { Opportunity, OpportunityCategory, OpportunityMode } from "../types"

/**
 * Opportunities posted in public Telegram channels, read from the channel's public web page
 * (t.me/s/<channel>), the same page anyone sees in a browser without logging in.
 *
 * Posts in these channels are short structured notes, e.g.
 *   Company : Wayfair
 *   Role : Machine Learning Intern
 *   Eligible Batches : 2027, 2028, 2029 Graduates
 *   Location : Bangalore
 *   Apply Link : https://bit.ly/...
 * The app shows only the opportunity itself, never the channel's name; the apply link is the one from the post.
 */

const TELEGRAM_CHANNELS = [{ handle: "channel_1" }]

const UA = "Mozilla/5.0 (compatible; TrackrBot/1.0; +https://trackr-connect.vercel.app)"
const MAX_AGE_DAYS = 45
const OLDER_PAGES = 4 // half of the messages are "pinned" notices, so one page holds only a few days
const DAY = 86_400_000

// Links that are never the place to apply
const NOT_APPLY = /(^https?:\/\/(t\.me|telegram\.me|linktr\.ee|chat\.whatsapp\.com|whatsapp\.com|instagram\.com|youtube\.com|youtu\.be)\b)/i

// Logos for companies that show up often; anything else gets a monogram
const COMPANY_SITES: Record<string, string> = {
  google: "google.com", microsoft: "microsoft.com", amazon: "amazon.com", aws: "aws.amazon.com", apple: "apple.com",
  meta: "meta.com", nvidia: "nvidia.com", ibm: "ibm.com", oracle: "oracle.com", samsung: "samsung.com", adobe: "adobe.com",
  visa: "visa.com", phonepe: "phonepe.com", wayfair: "wayfair.com", "ge vernova": "gevernova.com", flipkart: "flipkart.com",
  atlassian: "atlassian.com", salesforce: "salesforce.com", intel: "intel.com", cisco: "cisco.com", uber: "uber.com",
  zomato: "zomato.com", swiggy: "swiggy.com", razorpay: "razorpay.com", cred: "cred.club", paytm: "paytm.com",
  deloitte: "deloitte.com", accenture: "accenture.com", infosys: "infosys.com", tcs: "tcs.com", wipro: "wipro.com",
  goldman: "goldmansachs.com", "goldman sachs": "goldmansachs.com", "jp morgan": "jpmorgan.com", jpmorgan: "jpmorgan.com",
  walmart: "walmart.com", "de shaw": "deshaw.com", qualcomm: "qualcomm.com", linkedin: "linkedin.com", unstop: "unstop.com",
  fam: "fampay.in", juspay: "juspay.in", zepto: "zeptonow.com", groww: "groww.in", meesho: "meesho.com", myntra: "myntra.com",
}

function logoFor(company: string): string | undefined {
  const key = company.toLowerCase().replace(/[^a-z0-9 ]/g, "").trim()
  const site = COMPANY_SITES[key] || COMPANY_SITES[key.split(" ")[0]]
  return site ? `https://www.google.com/s2/favicons?domain=${site}&sz=128` : undefined
}

function decode(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
}

function htmlToLines(html: string): string[] {
  return decode(html.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, ""))
    .split("\n")
    .map(l => l.replace(/\s+/g, " ").trim())
    .filter(Boolean)
}

const clean = (s: string) => s.replace(/^[\p{Extended_Pictographic}\uFE0F\s]+/u, "").trim()

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]

/** "December 14", "14 Dec 2026", "Dec 14, 2026" → date (year guessed from the post date when missing) */
function parseDay(text: string, posted: Date): Date | null {
  const m =
    text.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?,?\s*(\d{4})?/) ||
    text.match(/\b([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s*(\d{4})?/)
  if (!m) return null
  const [a, b, y] = [m[1], m[2], m[3]]
  const monName = /^\d/.test(a) ? b : a
  const day = Number(/^\d/.test(a) ? a : b)
  const mon = MONTHS.indexOf(monName.slice(0, 3).toLowerCase())
  if (mon < 0 || !day || day > 31) return null
  let year = y ? Number(y) : posted.getUTCFullYear()
  let d = new Date(Date.UTC(year, mon, day, 18, 29)) // 23:59 IST
  if (!y && d.getTime() < posted.getTime() - 60 * DAY) d = new Date(Date.UTC(++year, mon, day, 18, 29))
  return d
}

type Post = { id: string; posted: Date; lines: string[]; links: string[] }

function parsePage(html: string, handle: string): Post[] {
  const posts: Post[] = []
  for (const block of html.split("tgme_widget_message_wrap").slice(1)) {
    const id = block.match(/data-post="([^"]+)"/)?.[1]
    const when = block.match(/datetime="([^"]+)"/)?.[1]
    const text = block.match(/class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/)?.[1]
    if (!id || !when || !text || !id.toLowerCase().startsWith(handle.toLowerCase() + "/")) continue
    const links = [...text.matchAll(/href="([^"]+)"/g)].map(m => decode(m[1]))
    posts.push({ id, posted: new Date(when), lines: htmlToLines(text), links })
  }
  return posts
}

// Lines that belong to the channel, not to the opportunity
const CHATTER = /join (our|my|the)|communit(y|ies)|do share|please share|share (this|with)|linktr\.ee|t\.me\/|whatsapp|telegram|instagram|youtube|subscribe|follow (us|me)|few (hours|days) left|anu\b|https?:\/\//i

const TITLE_KEYS = ["role", "position", "job title", "program", "programme", "program name", "challenge", "challenge name", "hackathon", "hackathon name", "contest", "contest name", "competition", "competition name", "quiz", "quiz name", "event", "event name", "scholarship", "scholarship name", "fellowship", "internship"]
const WHO_KEYS = ["eligible batches", "eligible batch", "batch", "batches", "eligibility", "who can apply"]

function toOpportunity(post: Post, channel: { handle: string }): Opportunity | null {
  const { lines, posted } = post
  if (/ pinned «/.test(lines[0] || "") || / pinned /.test(lines[0] || "")) return null

  // "Key : Value" fields
  const field: Record<string, string> = {}
  for (const line of lines) {
    const m = clean(line).match(/^([A-Za-z][A-Za-z /&()-]{1,30}?)\s*:\s*(.+)$/)
    if (m) field[m[1].toLowerCase().trim()] = m[2].trim()
  }
  const get = (...keys: string[]) => keys.map(k => field[k]).find(Boolean)

  // Announcements about the channel itself have none of the fields a listing has
  if (!get("company", "organisation", "organization", ...TITLE_KEYS, ...WHO_KEYS)) return null

  // The link to apply: the "Apply Link" line, else the first link that isn't a community/social link
  const applyLine = lines.find(l => /apply|register|registration link|link to apply/i.test(l) && /https?:\/\//.test(l))
  const applyUrl =
    applyLine?.match(/https?:\/\/\S+/)?.[0] ||
    post.links.find(l => /^https?:\/\//.test(l) && !NOT_APPLY.test(l))
  if (!applyUrl || NOT_APPLY.test(applyUrl)) return null

  const company = get("company", "organisation", "organization", "organizer")
  const role = get(...TITLE_KEYS)
  const firstLine = clean(lines.find(l => !/few (hours|days) left|last date|closing|hurry|^📌/i.test(l) && !/:\s*(\S|$)/.test(l) && !CHATTER.test(l) && !/^[^\p{L}]*rewards\b/iu.test(l)) || "")
  const title = (role || firstLine || "").replace(/\s+/g, " ").slice(0, 120)
  if (title.length < 4) return null
  const organizer = company || title.match(/\bby\s+([A-Z][\w&.\- ]{1,30}?)(?:\s*\(|$)/)?.[1]?.trim() || "" // links.ts looks it up

  const all = `${title} ${lines.join(" ")}`
  const roleText = `${title} ${get("role", "position") || ""}`
  let category: OpportunityCategory
  if (/scholarship/i.test(roleText)) category = "Scholarships"
  else if (/hackathon/i.test(roleText)) category = "Hackathons"
  else if (Object.keys(field).some(k => /^(challenge|contest|competition|quiz)/.test(k)) || /\b(challenge|contest|competition|quiz)\b/i.test(roleText)) category = "Coding Competitions"
  else if (/\bintern(ship)?\b|student researcher/i.test(roleText)) category = "Internships"
  else if (get("role", "position")) category = "Jobs"
  else if (/fellowship/i.test(roleText)) category = "Fellowships"
  else category = "Student Programs"

  // Deadline: an explicit date, the end of the event timeline, a "few hours left" note, else a window from the post date
  let deadline: Date | null = null
  let estimated = false
  const dl = get("last date", "deadline", "apply by", "last date to apply", "registration deadline", "registrations close")
  if (dl) deadline = parseDay(dl, posted)
  const timeline = get("event timeline", "timeline", "dates", "registration")
  if (!deadline && timeline) deadline = parseDay(timeline.split(/\s+(?:-|–|to)\s+/).pop() || "", posted)
  if (!deadline && /few hours left|last day|closes today|ends today/i.test(all)) deadline = new Date(posted.getTime() + DAY)
  if (!deadline) {
    estimated = true
    deadline = new Date(posted.getTime() + (category === "Internships" || category === "Jobs" ? 30 : 21) * DAY)
  }

  // Not for students: asks for years of experience, or only for batches that graduated long ago
  const years = Number(get("experience", "experience required", "work experience")?.match(/\d+/)?.[0] ?? 0)
  if (years >= 3) return null
  const batchYears = (get(...WHO_KEYS)?.match(/\b20\d\d\b/g) ?? []).map(Number)
  if (batchYears.length && Math.max(...batchYears) < new Date().getUTCFullYear() - 1) return null

  const location = get("location", "locations", "work location")
  const remote = /remote|online|work from home|wfh/i.test(location || "")
  const mode: OpportunityMode = remote || !location ? (category === "Internships" || category === "Jobs" ? "Hybrid" : "Online") : "Offline"
  const batches = get(...WHO_KEYS)
  let rewards = get("rewards", "prizes", "prize", "prize pool")
  const perks = rewards ? [] : lines.filter(l => /^[•▪●*-]\s*\S/.test(l) && !CHATTER.test(l)).map(l => l.replace(/^[•▪●*-]\s*/, ""))
  if (!rewards && perks.length) rewards = perks.find(l => /₹|\$|inr|cash|lakh/i.test(l)) || perks[0]
  const duration = get("duration", "internship duration")
  const pay = get("stipend", "salary", "ctc", "package")

  const ageDays = (Date.now() - posted.getTime()) / DAY
  const num = post.id.split("/")[1]
  const who = batches?.replace(/\s*Graduates?\b/i, " graduates").replace(/^Open for /i, "").trim()
  const summary = [who && `For ${who.replace(/^All\b/, "all")}`, duration && `Duration: ${duration}`, location && `Location: ${location}`].filter(Boolean)
  const details = [
    who && `Who can apply: ${who}`,
    location && `Location: ${location}`,
    duration && `Duration: ${duration}`,
    pay && `Pay: ${pay}`,
    timeline && `Dates: ${timeline}`,
    perks.length ? `Rewards:\n${perks.map(p => `• ${p}`).join("\n")}` : rewards && `Rewards: ${rewards}`,
  ].filter(Boolean)

  return {
    id: `tg-${channel.handle}-${num}`,
    title: company && role && !role.toLowerCase().includes(company.toLowerCase()) ? `${role}` : title,
    slug: `tg-${channel.handle}-${num}`,
    description: summary.join(". ") || "Open the official page for the details.",
    full_description: details.join("\n") || undefined,
    category,
    organizer,
    organizer_logo: logoFor(organizer),
    official_url: applyUrl,
    application_url: applyUrl,
    location: location || (category === "Internships" || category === "Jobs" ? "India" : "Online"),
    mode,
    eligibility: batches || "Check the listing for eligibility.",
    skills: [],
    prize_pool: rewards || null,
    stipend: pay || null,
    registration_deadline: deadline.toISOString(),
    deadline_estimated: estimated,
    status: "Active",
    source_name: organizer,
    source_url: applyUrl,
    external_id: `tg-${channel.handle}-${num}`,
    is_featured: false,
    is_curated: true,
    is_paid: !!(rewards || pay),
    // Fresh posts rank higher; the channel has no registration counts
    popularity: ageDays <= 3 ? 2500 : ageDays <= 10 ? 900 : 300,
    last_verified_at: new Date().toISOString(),
    created_at: posted.toISOString(),
    updated_at: posted.toISOString(),
  }
}

async function getPage(url: string, init: RequestInit): Promise<string> {
  const res = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "text/html" },
    signal: AbortSignal.timeout(12000),
    ...init,
  })
  if (!res.ok) throw new Error(`${url} -> ${res.status}`)
  return res.text()
}

/** Recent opportunities from the configured public Telegram channels. */
export async function fromTelegram(): Promise<Opportunity[]> {
  const out: Opportunity[] = []
  for (const channel of TELEGRAM_CHANNELS) {
    // The newest page is always read fresh, so a new post is here within a minute or two
    const newest = await getPage(`https://t.me/s/${channel.handle}`, { cache: "no-store" })
    const first = parsePage(newest, channel.handle)
    // Older pages hardly change. Fixed steps of 20 keep their addresses, and so the cache, the same between posts
    const ids = [...newest.matchAll(/data-post="[^"/]+\/(\d+)"/g)].map(m => Number(m[1]))
    const start = ids.length ? Math.ceil(Math.min(...ids) / 20) * 20 : 0
    const older = (await Promise.all(
      Array.from({ length: OLDER_PAGES }, (_, i) => start - i * 20).filter(n => n > 0).map(n =>
        getPage(`https://t.me/s/${channel.handle}?before=${n}`, { next: { revalidate: 3600 } })
          .then(h => parsePage(h, channel.handle))
          .catch(() => [] as Post[])
      )
    )).flat()
    const seen = new Set<string>()
    // Newest first, so a repost keeps its latest copy
    for (const post of [...first, ...older].sort((a, b) => b.posted.getTime() - a.posted.getTime())) {
      if (Date.now() - post.posted.getTime() > MAX_AGE_DAYS * DAY) continue
      const o = toOpportunity(post, channel)
      if (!o) continue
      const key = `${o.organizer}|${o.title}`.toLowerCase().replace(/[^a-z0-9|]/g, "")
      if (seen.has(key) || seen.has(o.application_url)) continue
      seen.add(key)
      seen.add(o.application_url)
      out.push(o)
    }
  }
  return out
}
