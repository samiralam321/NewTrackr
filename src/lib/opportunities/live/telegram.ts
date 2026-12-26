import { createHash } from "node:crypto"
import { companyLogo, siteOf, spelled } from "../companies"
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
 * or a headline and a few lines:
 *   Amazon Is Hiring For SDE Intern
 *   Batch: 2028
 *   Link: https://...
 *   HPE Hiring College Intern:
 *   Graduation Year: 2027 / 2028
 *   Apply Link: https://...
 * One post can hold several jobs. Everything else in there (WhatsApp invites, referral gigs, greetings) is left out.
 * The app shows only the opportunity itself, never the channel's name; the apply link is the one from the post.
 */

/**
 * Which channels to read: FEED_SOURCES, comma separated, set on the server only (never NEXT_PUBLIC_).
 * Without it this source is simply left out.
 */
function channels(): string[] {
  const names = (process.env.FEED_SOURCES ?? "").split(",").map(s => s.trim()).filter(s => /^[A-Za-z]\w{3,31}$/.test(s))
  return [...new Set(names)]
}

/** The id the browser gets: always the same for a post, without saying which channel it came from */
const publicId = (handle: string, num: string) =>
  `pick-${createHash("sha256").update(`${handle.toLowerCase()}/${num}`).digest("hex").slice(0, 14)}`

const UA = "Mozilla/5.0 (compatible; TrackrBot/1.0; +https://trackr-connect.vercel.app)"
const MAX_AGE_DAYS = 45
const OLDER_PAGES = 4 // half of the messages are "pinned" notices, so one page holds only a few days
const DAY = 86_400_000

// Links that are never the place to apply
const NOT_APPLY = /^https?:\/\/(www\.)?(t\.me|telegram\.me|linktr\.ee|(chat\.)?whatsapp\.com|instagram\.com|youtube\.com|youtu\.be|x\.com|twitter\.com|forbes\.com|linkedin\.com\/(in|company))\b/i

/** Tracking left in shared links: "?source=...Linkedin", utm tags */
const TRACKING = /^(utm_\w+|source|ref|referral|refid|trk|trackingid|fbclid|gclid|gh_src|lever-source.*)$/i
export function withoutTracking(link: string): string {
  try {
    const u = new URL(link)
    for (const key of [...u.searchParams.keys()]) if (TRACKING.test(key)) u.searchParams.delete(key)
    return u.toString()
  } catch {
    return link
  }
}

export function decode(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
}

function htmlToLines(html: string): string[] {
  return decode(html.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, ""))
    .replace(/[\u{1D400}-\u{1D7FF}]+/gu, t => t.normalize("NFKC")) // letters made to look bold: "𝗥𝗼𝗹𝗲: Intern"
    .split("\n")
    .flatMap(l => l.split(/\s+\|\s+(?=[A-Z][a-z]+\s*:)/)) // "Salary: ... | Location: Remote"
    .map(l => l.replace(/[\u200B-\u200F\u2060\uFEFF]/g, "").replace(/\s+/g, " ").trim())
    .filter(Boolean)
}

const clean = (s: string) => s.replace(/^[\p{Extended_Pictographic}\uFE0F\s]+/u, "").trim()

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]

/** "December 14", "14 Dec 2026", "Dec 14, 2026" → date (year guessed from the post date when missing) */
function parseDay(text: string, posted: Date): Date | null {
  const n = text.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](20\d\d)\b/) // 29/01/2027
  if (n && Number(n[2]) <= 12) return new Date(Date.UTC(Number(n[3]), Number(n[2]) - 1, Number(n[1]), 18, 29))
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

export function parsePage(html: string, handle: string): Post[] {
  const posts: Post[] = []
  for (const block of html.split("tgme_widget_message_wrap").slice(1)) {
    const id = block.match(/data-post="([^"]+)"/)?.[1]
    const when = block.match(/datetime="([^"]+)"/)?.[1]
    const text = block.match(/class="[^"]*js-message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/)?.[1]
    if (!id || !when || !text || !id.toLowerCase().startsWith(handle.toLowerCase() + "/")) continue
    const links = [...text.matchAll(/href="([^"]+)"/g)].map(m => decode(m[1]))
    posts.push({ id, posted: new Date(when), lines: htmlToLines(text), links })
  }
  return posts
}

// Lines that belong to the channel, not to the opportunity
const CHATTER = /^#|^only \d+ days? left|^last \d+ days?|join (our|my|the)|communit(y|ies)|do share|please share|share (this|with)|linktr\.ee|t\.me\/|whatsapp|telegram|instagram|youtube|subscribe|follow (us|me)|few (hours|days) left|https?:\/\//i

// Not a job but a referral business: hourly "AI trainer" gigs shared for the bonus, paid courses, resume services
const GIG = /\b(micro ?1|mercor|outlier|alignerr|data ?annotation)\b|referral link|my referrals|\$\s?\d+[^\n]{0,24}(\/|per)\s*(hour|hr)\b|\b(enroll now|course fee|placement guarantee|resume review|1:1 (session|mentorship)|topmate|mass hiring|groimon|free webinar|complete (your|ur) profile)\b/i
const NOT_ENTRY_LEVEL = /\b(senior|sr|staff|principal|lead|manager|director|architect|ph\.? ?d|post-?doc)\b/i

const TITLE_KEYS = ["role", "position", "job title", "program", "programme", "program name", "challenge", "challenge name", "hackathon", "hackathon name", "contest", "contest name", "competition", "competition name", "quiz", "quiz name", "event", "event name", "scholarship", "scholarship name", "fellowship", "internship"]
const WHO_KEYS = ["graduation year", "year of graduation", "passout year", "passing year", "eligible batches", "batch eligible", "eligible", "eligible batch", "batch", "batches", "eligibility", "who can apply"]

/** "Amazon Is Hiring For SDE Intern", "ML Engineer Hiring At Acme" -> who and what */
function headline(line: string): { company: string; role: string } | null {
  const tidy = (t: string) => t.replace(/[*_]+/g, "").replace(/\s+roles?$/i, "").replace(/[\s,:–-]+$/, "").trim()
  const a = line.match(/^(.{2,60}?)\s+is\s+hiring\b\s*(?:for\b)?\s*(.*)$/i)
  if (a) return { company: tidy(a[1]), role: tidy(a[2]) }
  const b = line.match(/^(.{3,80}?)\s+hiring\s+at\s+(.{2,40})$/i)
  if (b) return { company: tidy(b[2]), role: tidy(b[1]) }
  // "HPE Hiring College Intern:", but not "We're Hiring" or "Companies Mass Hiring ..."
  const c = line.match(/^([A-Z0-9][^:!?]{1,40}?)\s+hiring\s+(?:for\s+)?([^!?]{4,90})$/i)
  return c && !/^(we|we['’]re|who|now|urgent|mass|direct|companies|top|multiple|off|campus|is)\b|\b(mass|companies|now|is|are|has|have|doing|been|your|you)\b/i.test(c[1]) && !/^(campaign|drive|process|season|event|partner|update|alert)\b/i.test(c[2]) ? { company: tidy(c[1]), role: tidy(c[2]) } : null
}

/** "EY Techathon", "TATA Crucible Campus Quiz": the event carries the name of who runs it */
const knownStart = (title: string) => {
  const word = title.split(/\s+/)[0]
  return siteOf(word) ? spelled(word) : ""
}

const HAS_LINK = /https?:\/\/\S+/
/** A post with several jobs becomes one post per job, each with its own link. */
function splitJobs(post: Post): Post[] {
  const jobs: { title: string; url: string }[] = []
  const rest: string[] = []
  post.lines.forEach((raw, i) => {
    const url = raw.match(HAS_LINK)?.[0]
    const label = raw.slice(0, url ? raw.indexOf(url) : undefined).replace(/[\s:–-]+$/, "")
    if (!url || NOT_APPLY.test(url)) return void rest.push(raw)
    const own = /^\W*(join|click|visit)\b/i.test(label) || /^\W*(apply|registration|register|job|direct)?\s*(here|now|link)?\W*(link)?$/i.test(label) || /\b(apply|link)\b/i.test(label)
    const title = own ? (post.lines[i - 1]?.match(/^\d+[.)]\s*(.{4,90})$/)?.[1] ?? "") : label.replace(/^\d+[.)]\s*/, "")
    if (title.length >= 4) jobs.push({ title, url })
    else rest.push(raw)
  })
  if (jobs.length < 2) return [post]
  const shared = rest.filter(l => !/^\d+[.)]\s/.test(l))
  return jobs.map((j, i) => ({ ...post, id: `${post.id}-${i + 1}`, lines: [...shared, `Role: ${j.title}`, `Apply Link: ${j.url}`], links: [j.url] }))
}

function toOpportunity(post: Post, handle: string): Opportunity | null {
  const { lines, posted } = post
  if (/ pinned /.test(lines[0] || "") || GIG.test(lines.join("\n"))) return null
  if (/\b(expired|applications? closed|no longer (open|accepting))\b/i.test(lines.slice(0, 2).join(" "))) return null

  // "Key : Value" fields
  const field: Record<string, string> = {}
  for (const line of lines) {
    const m = clean(line).replace(/^[•▪●*\s-]+/, "").match(/^([A-Za-z][A-Za-z /&()-]{1,30}?)\s*:\s*(.+)$/)
    if (m) field[m[1].toLowerCase().trim()] = m[2].replace(/^[*\s]+/, "").trim()
  }
  const get = (...keys: string[]) => keys.map(k => field[k]).find(Boolean)

  const head = lines.map(l => headline(clean(l))).find(Boolean)
  if (head?.role && !field.role) field.role = head.role
  if (head && !get("company", "company name")) field.company = head.company

  // Announcements about the channel itself have none of the fields a listing has
  if (!get("company", "company name", "organisation", "organization", ...TITLE_KEYS, ...WHO_KEYS)) return null

  // The link to apply: the "Apply Link" line, else the first link that isn't a community/social link
  const applyLine = lines.find(l => /apply|register|registration|link/i.test(l) && !NOT_APPLY.test(l.match(HAS_LINK)?.[0] ?? "") && /https?:\/\//.test(l))
  const found =
    applyLine?.match(/https?:\/\/\S+/)?.[0] ||
    post.links.find(l => /^https?:\/\//.test(l) && !NOT_APPLY.test(l))
  if (!found || NOT_APPLY.test(found)) return null
  const applyUrl = withoutTracking(found)
  // The post says "Software Engineer", the address says for whom: .../software-engineer-phd-early-career
  if (/[-_/]ph-?d[-_/]/i.test(applyUrl)) return null

  const company = spelled(get("company", "company name", "organisation", "organization", "organizer") || "")
  const role = get(...TITLE_KEYS)
  const firstLine = clean(lines.find(l => !/few (hours|days) left|\d+ days? (left|to go)|last date|closing|hurry|^📌/i.test(l) && !/:\s*(\S|$)/.test(l) && !CHATTER.test(l) && !/^[^\p{L}]*rewards\b/iu.test(l)) || "")
  let title = (role || firstLine || "").replace(/\s+/g, " ").replace(/^hiring via\s+/i, "").replace(/\s+roles?(?=\s*(\(|$))/i, "").slice(0, 120).trim()
  if (/^interns?$/i.test(title)) title = "Internship"
  if (title.length < 4 || NOT_ENTRY_LEVEL.test(title)) return null
  const organizer = company || title.match(/\b(?:by|in collab(?:oration)? with)\s+([A-Z][\w&.\- ]{1,30}?)(?:\s*\(|$)/)?.[1]?.trim() || knownStart(title) // else links.ts looks it up

  const all = `${title} ${lines.join(" ")}`
  const roleText = `${title} ${get("role", "position") || ""}`
  let category: OpportunityCategory
  if (/scholarship/i.test(roleText)) category = "Scholarships"
  else if (/hackathon/i.test(roleText)) category = "Hackathons"
  else if (Object.keys(field).some(k => /^(challenge|contest|competition|quiz)/.test(k)) || /\b(challenge|contest|competition|quiz)\b/i.test(roleText)) category = "Coding Competitions"
  else if (/\bintern(ship)?\b|\binterns\b|apprentice(ship)?|student researcher/i.test(roleText)) category = "Internships"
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
  const left = all.match(/\b(\d{1,2}) days? (left|to go)\b/i)?.[1]
  if (!deadline && left) deadline = new Date(posted.getTime() + Number(left) * DAY)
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
  const degree = get("qualification", "qualifications", "education")
  let rewards = get("rewards", "prizes", "prize", "prize pool")
  const perks = rewards ? [] : lines.filter(l => /^[•▪●*-]\s*\S/.test(l) && !CHATTER.test(l)).map(l => l.replace(/^[•▪●*-]\s*/, ""))
  if (!rewards && perks.length) rewards = perks.find(l => /₹|\$|inr|cash|lakh/i.test(l)) || perks[0]
  const duration = get("duration", "internship duration")
  const pay = get("stipend", "expected stipend", "salary", "ctc", "expected ctc", "ctc expectd", "package", "pay", "compensation")

  const ageDays = (Date.now() - posted.getTime()) / DAY
  const id = publicId(handle, post.id.split("/")[1])
  const who = batches?.replace(/\s*Graduates?\b/i, " graduates").replace(/^Open for /i, "").trim()
  const summary = [who && `For ${who.replace(/^All\b/, "all")}`, !who && degree && `Needs: ${degree}`, duration && `Duration: ${duration}`, location && `Location: ${location}`].filter(Boolean)
  const details = [
    who && `Who can apply: ${who}`,
    degree && `Qualification: ${degree}`,
    location && `Location: ${location}`,
    duration && `Duration: ${duration}`,
    pay && `Pay: ${pay}`,
    timeline && `Dates: ${timeline}`,
    perks.length ? `Rewards:\n${perks.map(p => `• ${p}`).join("\n")}` : rewards && `Rewards: ${rewards}`,
  ].filter(Boolean)

  return {
    id,
    title,
    slug: id,
    description: summary.join(". ") || "Open the official page for the details.",
    full_description: details.join("\n") || undefined,
    category,
    organizer,
    organizer_logo: companyLogo(organizer),
    official_url: applyUrl,
    application_url: applyUrl,
    location: location || (category === "Internships" || category === "Jobs" ? "India" : "Online"),
    mode,
    eligibility: batches || degree || "Check the listing for eligibility.",
    skills: [],
    prize_pool: rewards || null,
    stipend: pay || null,
    registration_deadline: deadline.toISOString(),
    deadline_estimated: estimated,
    status: "Active",
    source_name: organizer,
    source_url: applyUrl,
    external_id: id,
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

async function readChannel(handle: string): Promise<Post[]> {
  // The newest page is always read fresh, so a new post is here within a minute or two, and a deleted one is gone
  const newest = await getPage(`https://t.me/s/${handle}`, { cache: "no-store" })
  const first = parsePage(newest, handle)
  // Older pages hardly change. Fixed steps of 20 keep their addresses, and so the cache, the same between posts
  const ids = [...newest.matchAll(/data-post="[^"/]+\/(\d+)"/g)].map(m => Number(m[1]))
  const start = ids.length ? Math.ceil(Math.min(...ids) / 20) * 20 : 0
  // A quiet channel: its newest page already goes back far enough
  const far = first.length > 0 && Date.now() - Math.min(...first.map(p => p.posted.getTime())) > MAX_AGE_DAYS * DAY
  const older = await Promise.all(
    Array.from({ length: far ? 0 : OLDER_PAGES }, (_, i) => start - i * 20).filter(n => n > 0).map(n =>
      getPage(`https://t.me/s/${handle}?before=${n}`, { next: { revalidate: 3600 } })
        .then(h => parsePage(h, handle))
        .catch(() => [] as Post[])
    )
  )
  // The fresh page wins over a saved copy of the same post
  const byId = new Map([...older.flat(), ...first].map(p => [p.id, p]))
  return [...byId.values()]
}

const lastRead = new Map<string, Post[]>()

/** Recent opportunities from the configured public Telegram channels, newest first. */
export async function fromTelegram(): Promise<Opportunity[]> {
  // One channel that can't be reached must not take the others down: its last posts stay
  const handles = channels()
  if (!handles.length) return []
  const read = await Promise.allSettled(handles.map(async handle => {
    const posts = await readChannel(handle)
    if (posts.length) lastRead.set(handle, posts)
  }))
  if (!lastRead.size) throw new Error(String((read.find(r => r.status === "rejected") as PromiseRejectedResult | undefined)?.reason ?? "no posts"))
  return [...lastRead]
    .flatMap(([handle, posts]) => posts
      .filter(p => Date.now() - p.posted.getTime() < MAX_AGE_DAYS * DAY)
      .flatMap(splitJobs)
      .map(p => toOpportunity(p, handle)))
    .filter(o => o !== null)
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
}
