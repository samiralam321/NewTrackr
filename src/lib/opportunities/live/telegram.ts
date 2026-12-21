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
 * Every listing links back to the original post, so the channel gets the credit.
 */

export const TELEGRAM_CHANNELS = [{ handle: "channel_1", name: "Learn with Anu" }]

const UA = "Mozilla/5.0 (compatible; TrackrBot/1.0; +https://trackr-connect.vercel.app)"
const REVALIDATE_SECONDS = 900
const MAX_AGE_DAYS = 45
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

function toOpportunity(post: Post, channel: { handle: string; name: string }): Opportunity | null {
  const { lines, posted } = post
  if (/ pinned «/.test(lines[0] || "") || / pinned /.test(lines[0] || "")) return null

  // "Key : Value" fields
  const field: Record<string, string> = {}
  for (const line of lines) {
    const m = clean(line).match(/^([A-Za-z][A-Za-z /&()-]{1,30}?)\s*:\s*(.+)$/)
    if (m) field[m[1].toLowerCase().trim()] = m[2].trim()
  }
  const get = (...keys: string[]) => keys.map(k => field[k]).find(Boolean)

  // The link to apply: the "Apply Link" line, else the first link that isn't a community/social link
  const applyLine = lines.find(l => /apply|register|registration link|link to apply/i.test(l) && /https?:\/\//.test(l))
  const applyUrl =
    applyLine?.match(/https?:\/\/\S+/)?.[0] ||
    post.links.find(l => /^https?:\/\//.test(l) && !NOT_APPLY.test(l))
  if (!applyUrl || NOT_APPLY.test(applyUrl)) return null

  const company = get("company", "organisation", "organization", "organizer")
  const role = get("role", "position", "program", "programme", "challenge", "hackathon", "contest", "event", "scholarship")
  const firstLine = clean(lines.find(l => !/few (hours|days) left|last date|closing|hurry|^📌/i.test(l) && !/:\s*\S/.test(l)) || "")
  const title = (role || firstLine || "").replace(/\s+/g, " ").slice(0, 120)
  if (title.length < 4) return null
  const organizer = company || title.match(/\bby\s+([A-Z][\w&.\- ]{1,30}?)(?:\s*\(|$)/)?.[1]?.trim() || channel.name

  const all = `${title} ${lines.join(" ")}`
  const roleText = `${title} ${get("role", "position") || ""}`
  let category: OpportunityCategory
  if (/scholarship/i.test(roleText)) category = "Scholarships"
  else if (/hackathon/i.test(roleText)) category = "Hackathons"
  else if (field["challenge"] || field["contest"] || /\b(challenge|contest|competition)\b/i.test(roleText)) category = "Coding Competitions"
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
    deadline = new Date(posted.getTime() + (category === "Internships" || category === "Jobs" ? 21 : 14) * DAY)
  }

  const location = get("location", "locations", "work location")
  const remote = /remote|online|work from home|wfh/i.test(location || "")
  const mode: OpportunityMode = remote || !location ? (category === "Internships" || category === "Jobs" ? "Hybrid" : "Online") : "Offline"
  const batches = get("eligible batches", "eligible batch", "batch", "batches", "eligibility")
  const rewards = get("rewards", "prizes", "prize", "prize pool")
  const pay = get("stipend", "salary", "ctc", "package")

  const ageDays = (Date.now() - posted.getTime()) / DAY
  const num = post.id.split("/")[1]
  const parts = [
    batches && `Eligible: ${batches.replace(/\s*Graduates?\b/i, " graduates").trim()}`,
    location && `Location: ${location}`,
    pay && `Pay: ${pay}`,
  ].filter(Boolean)
  const postedOn = posted.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })

  return {
    id: `tg-${channel.handle}-${num}`,
    title: company && role && !role.toLowerCase().includes(company.toLowerCase()) ? `${role}` : title,
    slug: `tg-${channel.handle}-${num}`,
    description: `${parts.length ? parts.join(" · ") + ". " : ""}Shared by ${channel.name} on Telegram, ${postedOn}.`,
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
    source_name: channel.name,
    source_url: `https://t.me/${post.id}`,
    external_id: `tg-${channel.handle}-${num}`,
    is_featured: false,
    is_paid: !!(rewards || pay),
    // Fresh posts rank higher; the channel has no registration counts
    popularity: ageDays <= 3 ? 2500 : ageDays <= 10 ? 900 : 300,
    last_verified_at: new Date().toISOString(),
    created_at: posted.toISOString(),
    updated_at: posted.toISOString(),
  }
}

async function getPage(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "text/html" },
    signal: AbortSignal.timeout(12000),
    next: { revalidate: REVALIDATE_SECONDS },
  })
  if (!res.ok) throw new Error(`${url} -> ${res.status}`)
  return res.text()
}

/** Recent opportunities from the configured public Telegram channels. */
export async function fromTelegram(): Promise<Opportunity[]> {
  const out: Opportunity[] = []
  for (const channel of TELEGRAM_CHANNELS) {
    const first = parsePage(await getPage(`https://t.me/s/${channel.handle}`), channel.handle)
    // One older page too, so a burst of reposts doesn't push everything else out
    const oldest = Math.min(...first.map(p => Number(p.id.split("/")[1])).filter(Number.isFinite))
    let older: Post[] = []
    if (Number.isFinite(oldest)) {
      older = await getPage(`https://t.me/s/${channel.handle}?before=${oldest}`)
        .then(h => parsePage(h, channel.handle))
        .catch(() => [])
    }
    const seen = new Set<string>()
    // Newest first, so a repost keeps its latest copy
    for (const post of [...first, ...older].sort((a, b) => b.posted.getTime() - a.posted.getTime())) {
      if (Date.now() - post.posted.getTime() > MAX_AGE_DAYS * DAY) continue
      const o = toOpportunity(post, channel)
      if (!o) continue
      const key = `${o.organizer}|${o.title}`.toLowerCase()
      if (seen.has(key) || seen.has(o.application_url)) continue
      seen.add(key)
      seen.add(o.application_url)
      out.push(o)
    }
  }
  return out
}
