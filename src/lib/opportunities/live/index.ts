import { keepWorthwhile, capPerOrganizer } from "./quality"
import { fromTelegram } from "./telegram"
import { withLinkDetails } from "./links"
import { fromBoards } from "./boards"
import { companyLogo } from "../companies"
import { withoutRepeats } from "../deduplication"
import type { Opportunity, OpportunityCategory, OpportunityMode } from "../types"

/**
 * Live opportunity aggregation from public sources.
 *
 *   Devpost    global hackathons            devpost.com/api/hackathons
 *   Unstop     Indian hackathons, contests,  unstop.com/api/public/opportunity/search-result
 *              internships, fresher jobs, scholarships
 *   Devfolio   student hackathons            api.devfolio.co/api/search/hackathons
 *   Boards     jobs from the companies       Greenhouse, Lever, Ashby, amazon.jobs (see boards.ts)
 *   Codeforces upcoming rated rounds         codeforces.com/api/contest.list
 *   CodeChef   upcoming contests             codechef.com/api/list/contests/all
 *   LeetCode   weekly / biweekly contests    leetcode.com/graphql
 *   Telegram   internships, jobs, contests   t.me/s/<channel> (public channel pages, see telegram.ts)
 *
 * Every source is optional: a slow or failing source is skipped and the rest
 * still render. Responses are cached by Next's data cache for 30 minutes and
 * the merged list in memory for 10 minutes.
 */

export type SourceReport = { name: string; count: number; ok: boolean }

const REVALIDATE_SECONDS = 1800
const MEMORY_TTL_MS = 10 * 60 * 1000
const TELEGRAM_TTL_MS = 15 * 1000 // new posts should show up as soon as they are out
const BOARDS_TTL_MS = 30 * 60 * 1000
const TIMEOUT_MS = 15000 // a slow source keeps loading in the background
const WAIT_MS = 4500 // ...but a request never waits longer than this
const UA = "Mozilla/5.0 (compatible; TrackrBot/1.0; +https://trackr-connect.vercel.app)"

const sourceMemo = new Map<string, { at: number; data: Opportunity[] }>()
const sourceInflight = new Map<string, Promise<Opportunity[]>>()

async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "User-Agent": UA, Accept: "application/json", ...(init?.headers || {}) },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    next: { revalidate: REVALIDATE_SECONDS },
  })
  if (!res.ok) throw new Error(`${url} -> ${res.status}`)
  return res.json() as Promise<T>
}

export function faviconFor(url: string): string | undefined {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "")
    return `https://www.google.com/s2/favicons?domain=${host}&sz=128`
  } catch {
    return undefined
  }
}

function stripHtml(html: string): string {
  return html
    .replace(/<\/(p|li|h\d|div)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&ndash;|&mdash;/g, "–")
    .replace(/&rsquo;|&lsquo;/g, "'")
    .replace(/&rdquo;|&ldquo;|&quot;/g, '"')
    .replace(/&#?\w+;/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim()
}

function firstSentences(text: string, max = 220): string {
  const flat = text.replace(/\s+/g, " ").trim()
  if (flat.length <= max) return flat
  const cut = flat.slice(0, max)
  const lastStop = cut.lastIndexOf(". ")
  return (lastStop > 80 ? cut.slice(0, lastStop + 1) : cut.replace(/\s+\S*$/, "") + "…")
}

function inr(n: number): string {
  return "₹" + Math.round(n).toLocaleString("en-IN")
}

const nowIso = () => new Date().toISOString()
function safeIso(v?: string | null): string {
  if (!v) return nowIso()
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? nowIso() : d.toISOString()
}

// ---------------------------------------------------------------- Devpost

type DevpostHackathon = {
  id: number
  title: string
  url: string
  thumbnail_url?: string
  submission_period_dates: string
  displayed_location?: { location?: string }
  themes?: { name: string }[]
  prize_amount?: string
  registrations_count?: number
  featured?: boolean
  organization_name?: string
  invite_only?: boolean
  open_state?: string
}

const MONTHS: Record<string, number> = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 }

/** "Oct 27 - Dec 22, 2026", "Dec 20 - 27, 2026", "Nov 18, 2026 - Feb 01, 2027" -> end date */
export function parseDevpostEnd(range: string): string | null {
  const parts = range.split(/\s+-\s+/)
  const end = parts[parts.length - 1]
  const start = parts[0]
  const year = end.match(/(\d{4})/)?.[1]
  if (!year) return null
  let mon = end.match(/^([A-Za-z]{3})/)?.[1]
  let day = end.match(/(?:^[A-Za-z]{3}\s+)?(\d{1,2}),/)?.[1]
  if (!mon) mon = start.match(/^([A-Za-z]{3})/)?.[1]
  if (!day) day = end.match(/^(\d{1,2})/)?.[1]
  if (!mon || !day || MONTHS[mon.toLowerCase()] === undefined) return null
  const d = new Date(Date.UTC(Number(year), MONTHS[mon.toLowerCase()], Number(day), 23, 59))
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

/** The day submissions opened, so "New" really means new. */
function devpostStart(range: string, end: string): string {
  const first = range.split(/\s+-\s+/)[0].replace(/,?\s*\d{4}$/, "")
  const year = Number(range.split(/\s+-\s+/)[0].match(/\d{4}/)?.[0]) || new Date(end).getUTCFullYear()
  let d = Date.parse(parseDevpostEnd(`${first}, ${year}`) || end)
  if (d > Date.parse(end)) d = Date.parse(parseDevpostEnd(`${first}, ${year - 1}`) || end)
  return new Date(Math.min(d, Date.now())).toISOString()
}

async function fromDevpost(): Promise<Opportunity[]> {
  const data = await getJson<{ hackathons: DevpostHackathon[] }>(
    "https://devpost.com/api/hackathons?status[]=open&status[]=upcoming&per_page=40"
  )
  const out: Opportunity[] = []
  for (const h of data.hackathons || []) {
    if (h.invite_only) continue
    const deadline = parseDevpostEnd(h.submission_period_dates || "")
    if (!deadline) continue
    const place = h.displayed_location?.location || "Online"
    const online = /online/i.test(place)
    let prize = (h.prize_amount || "").replace(/<[^>]+>/g, "").trim()
    if (/^\$\s*[A-Z]{3}\b/.test(prize)) prize = prize.slice(1).trim() // "$CAD 1,050" -> "CAD 1,050"
    const hasPrize = !!prize && !/^\$?0$/.test(prize.replace(/[,\s]/g, ""))
    const themes = (h.themes || []).map(t => t.name)
    const org = h.organization_name || "Devpost"
    out.push({
      id: `devpost-${h.id}`,
      title: h.title,
      slug: `devpost-${h.id}`,
      description: `${online ? "Online" : place} hackathon${themes.length ? ` on ${themes.slice(0, 3).join(", ")}` : ""}, hosted by ${org}. Runs ${h.submission_period_dates}.`,
      category: "Hackathons",
      organizer: org,
      organizer_logo: companyLogo(org) || (h.thumbnail_url ? h.thumbnail_url.replace(/^\/\//, "https://") : faviconFor(h.url)),
      official_url: h.url,
      application_url: h.url,
      location: online ? "Online · Worldwide" : place,
      mode: online ? "Online" : "Offline",
      eligibility: "Open to participants worldwide (check the hackathon rules for age and country limits).",
      skills: themes,
      prize_pool: hasPrize ? `${prize} in prizes` : null,
      stipend: null,
      registration_deadline: deadline,
      status: "Active",
      source_name: "Devpost",
      source_url: h.url,
      external_id: `devpost-${h.id}`,
      is_featured: !!h.featured || (h.registrations_count ?? 0) >= 3000,
      is_paid: hasPrize,
      popularity: h.registrations_count ?? 0,
      last_verified_at: nowIso(),
      created_at: devpostStart(h.submission_period_dates || "", deadline),
      updated_at: nowIso(),
    })
  }
  return out
}

// ---------------------------------------------------------------- Unstop

type UnstopItem = {
  id: number
  title: string
  type: string
  subtype?: string
  region?: string
  details?: string
  seo_url?: string
  logoUrl2?: string
  organisation?: { name?: string; logoUrl?: string }
  prizes?: { cash?: number | null; others?: string | null }[]
  address_with_country_logo?: { city?: string; state?: string; country?: { name?: string } } | null
  filters?: { name: string; type: string }[]
  required_skills?: { skill_name?: string; skill?: string }[]
  regnRequirements?: { end_regn_dt?: string }
  end_date?: string
  registerCount?: number
  viewsCount?: number
  updated_at?: string
  approved_date?: string
  jobDetail?: { locations?: string[] | null; min_salary?: number | null; max_salary?: number | null; pay_in?: string | null; type?: string | null } | null
  isPaid?: boolean
}

const UNSTOP_TYPES: { type: string; search?: string; category: (i: UnstopItem) => OpportunityCategory }[] = [
  { type: "hackathons", category: () => "Hackathons" },
  { type: "competitions", category: i => (/coding|hackathon/i.test(i.subtype || "") ? "Coding Competitions" : "Student Programs") },
  // The plain internship list is mostly sales and ambassador roles: ask for tech roles directly
  { type: "internships", search: "software", category: () => "Internships" },
  { type: "internships", search: "developer", category: () => "Internships" },
  { type: "internships", search: "data", category: () => "Internships" },
  { type: "internships", search: "machine learning", category: () => "Internships" },
  { type: "internships", search: "web", category: () => "Internships" },
  { type: "jobs", search: "software", category: () => "Jobs" },
  { type: "jobs", search: "developer", category: () => "Jobs" },
  { type: "jobs", search: "data", category: () => "Jobs" },
  { type: "scholarships", category: () => "Scholarships" },
]

function unstopMode(region?: string): OpportunityMode {
  if (region === "offline") return "Offline"
  if (region === "hybrid") return "Hybrid"
  return "Online"
}

async function fromUnstop(): Promise<Opportunity[]> {
  const pages = await Promise.allSettled(
    UNSTOP_TYPES.map(t =>
      getJson<{ data: { data: UnstopItem[] } }>(
        `https://unstop.com/api/public/opportunity/search-result?opportunity=${t.type}&page=1&per_page=${t.search ? 20 : 40}&oppstatus=open${t.search ? `&searchTerm=${encodeURIComponent(t.search)}` : ""}`
      ).then(r => ({ t, items: r.data?.data || [] }))
    )
  )
  const out: Opportunity[] = []
  const seen = new Set<number>()
  const now = Date.now()
  for (const page of pages) {
    if (page.status !== "fulfilled") continue
    const { t, items } = page.value
    for (const i of items) {
      if (seen.has(i.id)) continue
      seen.add(i.id)
      const deadline = i.regnRequirements?.end_regn_dt || i.end_date
      if (!deadline || new Date(deadline).getTime() < now) continue
      if (i.isPaid) continue // paid-entry events are not what students look for here
      if (/post-?doc|faculty|professor|ph\.?d\b/i.test(i.title)) continue // not student opportunities
      // Jobs: only the ones a fresh graduate can apply to
      if (t.type === "jobs" && !(i.filters || []).some(f => /^fresher$/i.test(f.name))) continue
      const org = i.organisation?.name?.trim() || "Unstop"
      const text = stripHtml(i.details || "")
      const cash = (i.prizes || []).reduce((s, p) => s + (Number(p.cash) || 0), 0)
      const jd = i.jobDetail
      let stipend: string | null = null
      if (jd && (jd.min_salary || jd.max_salary)) {
        const per = jd.pay_in === "monthly" ? "/month" : jd.pay_in === "annually" ? "/year" : ""
        stipend = jd.min_salary && jd.max_salary && jd.min_salary !== jd.max_salary
          ? `${inr(jd.min_salary)} – ${inr(jd.max_salary)}${per}`
          : `${inr((jd.max_salary || jd.min_salary)!)}${per}`
      }
      const addr = i.address_with_country_logo
      // Jobs say "online" for the application; where the work happens is in the job's own details
      const desk = jd?.type === "in_office" || jd?.type === "hybrid"
      const mode = desk ? (jd!.type === "hybrid" ? "Hybrid" : "Offline") : unstopMode(i.region)
      const cities = desk ? (jd!.locations ?? []).slice(0, 3).join(", ") : ""
      const place = cities ? `${cities}, India` : desk ? "India" : mode === "Online" ? "Online · India" : [addr?.city?.trim(), addr?.country?.name || "India"].filter(Boolean).join(", ")
      const eligible = (i.filters || []).filter(f => f.type === "eligible").map(f => f.name)
      const url = i.seo_url || `https://unstop.com/${t.type}`
      out.push({
        id: `unstop-${i.id}`,
        title: i.title.trim(),
        slug: `unstop-${i.id}`,
        description: firstSentences(text) || `${t.category(i)} by ${org}.`,
        full_description: text.slice(0, 2500),
        category: t.category(i),
        organizer: org,
        organizer_logo: companyLogo(org) || i.logoUrl2 || i.organisation?.logoUrl || faviconFor(url),
        official_url: url,
        application_url: url,
        location: place,
        mode,
        eligibility: eligible.length ? eligible.join(", ") : "Open to students (see listing).",
        skills: (i.required_skills || []).map(s => s.skill_name || s.skill || "").filter(Boolean).slice(0, 6),
        prize_pool: cash > 0 ? `${inr(cash)} in prizes` : null,
        stipend,
        registration_deadline: deadline,
        status: "Active",
        source_name: "Unstop",
        source_url: url,
        external_id: `unstop-${i.id}`,
        is_featured: (i.registerCount ?? 0) >= 500,
        is_paid: cash > 0 || !!stipend,
        popularity: (i.registerCount ?? 0) * 3 + Math.round((i.viewsCount ?? 0) / 200),
        last_verified_at: nowIso(),
        created_at: safeIso(i.approved_date?.replace(/ GMT([+-]\d{2})(\d{2})$/, "$1:$2").replace(" ", "T")),
        updated_at: safeIso(i.updated_at),
      })
    }
  }
  return out
}

// ---------------------------------------------------------------- Devfolio

type DevfolioHackathon = {
  uuid: string
  name: string
  slug: string
  tagline?: string | null
  private?: boolean
  is_online?: boolean
  city?: string | null
  country?: string | null
  starts_at?: string
  ends_at?: string
  participants_count?: number
  themes?: { name: string }[]
  hackathon_setting?: { reg_starts_at?: string; reg_ends_at?: string; logo?: string | null; subdomain?: string }
}

async function fromDevfolio(): Promise<Opportunity[]> {
  const data = await getJson<{ hits: { hits: { _source: DevfolioHackathon }[] } }>("https://api.devfolio.co/api/search/hackathons", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "application_open", from: 0, size: 40 }),
  })
  const day = (v?: string) => v && new Date(v).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })
  return (data.hits?.hits || []).map(h => h._source).filter(h => {
    const closes = Date.parse(h.hackathon_setting?.reg_ends_at || "")
    // Abroad and on site is out of reach for most
    return !h.private && closes > Date.now() && (h.is_online || !h.country || h.country === "India")
  }).map(h => {
    const set = h.hackathon_setting!
    const url = `https://${set.subdomain || h.slug}.devfolio.co/`
    const place = h.is_online ? "Online" : [h.city?.trim(), "India"].filter(Boolean).join(", ")
    const id = `devfolio-${h.uuid.slice(0, 12)}`
    return {
      id,
      title: h.name.trim(),
      slug: id,
      description: [h.tagline?.trim(), `${h.is_online ? "Online hackathon" : `Hackathon in ${place}`}, ${day(h.starts_at)} to ${day(h.ends_at)}`].filter(Boolean).join(". ").replace(/([.!?])\. /g, "$1 "),
      category: "Hackathons",
      organizer: "Devfolio",
      organizer_logo: set.logo || undefined,
      official_url: url,
      application_url: url,
      location: place,
      mode: h.is_online ? "Online" : "Offline",
      eligibility: "Open to students (check the hackathon page for team size and rules).",
      skills: (h.themes || []).map(t => t.name).slice(0, 6),
      prize_pool: null,
      stipend: null,
      registration_deadline: new Date(set.reg_ends_at!).toISOString(),
      start_date: h.starts_at,
      end_date: h.ends_at,
      status: "Active",
      source_name: "Devfolio",
      source_url: url,
      external_id: id,
      is_featured: (h.participants_count ?? 0) >= 1500,
      is_paid: false,
      popularity: h.participants_count ?? 0,
      last_verified_at: nowIso(),
      created_at: safeIso(set.reg_starts_at),
      updated_at: nowIso(),
    }
  })
}

// ---------------------------------------------------------------- Contests

function contest(o: {
  id: string; title: string; org: string; url: string; logo: string; start: Date; durationMin: number; desc: string; skills?: string[]
}): Opportunity {
  return {
    id: o.id,
    title: o.title,
    slug: o.id,
    description: o.desc,
    category: "Coding Competitions",
    organizer: o.org,
    organizer_logo: o.logo,
    official_url: o.url,
    application_url: o.url,
    location: "Online · Worldwide",
    mode: "Online",
    eligibility: "Open to everyone with a free account.",
    skills: o.skills || ["Data Structures", "Algorithms", "Competitive Programming"],
    prize_pool: null,
    stipend: null,
    registration_deadline: o.start.toISOString(),
    start_date: o.start.toISOString(),
    end_date: new Date(o.start.getTime() + o.durationMin * 60000).toISOString(),
    status: "Active",
    source_name: o.org,
    source_url: o.url,
    external_id: o.id,
    is_featured: false,
    is_paid: false,
    popularity: 400,
    last_verified_at: nowIso(),
    // No publish date: well before the start, so contests don't always sit on top of "New"
    created_at: new Date(Math.min(Date.now(), o.start.getTime() - 45 * 86400000)).toISOString(),
    updated_at: nowIso(),
  }
}

const fmtStart = (d: Date) =>
  d.toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }) + " IST"

async function fromCodeforces(): Promise<Opportunity[]> {
  const data = await getJson<{ result: { id: number; name: string; phase: string; startTimeSeconds?: number; durationSeconds: number }[] }>(
    "https://codeforces.com/api/contest.list?gym=false"
  )
  const horizon = Date.now() + 21 * 86400000
  return (data.result || [])
    .filter(c => c.phase === "BEFORE" && c.startTimeSeconds && c.startTimeSeconds * 1000 < horizon)
    .map(c => {
      const start = new Date(c.startTimeSeconds! * 1000)
      return contest({
        id: `cf-${c.id}`,
        title: c.name,
        org: "Codeforces",
        url: `https://codeforces.com/contests/${c.id}`,
        logo: faviconFor("https://codeforces.com")!,
        start,
        durationMin: Math.round(c.durationSeconds / 60),
        desc: `Rated Codeforces round, ${Math.round(c.durationSeconds / 60)} minutes. Starts ${fmtStart(start)}. Register on Codeforces before it begins.`,
      })
    })
}

async function fromCodeChef(): Promise<Opportunity[]> {
  const data = await getJson<{ future_contests?: { contest_code: string; contest_name: string; contest_start_date_iso: string; contest_duration: string }[] }>(
    "https://www.codechef.com/api/list/contests/all?sort_by=START&sorting_order=asc&offset=0&mode=all"
  )
  return (data.future_contests || []).slice(0, 6).map(c => {
    const start = new Date(c.contest_start_date_iso)
    const mins = Number(c.contest_duration) || 120
    return contest({
      id: `codechef-${c.contest_code}`,
      title: c.contest_name,
      org: "CodeChef",
      url: `https://www.codechef.com/${c.contest_code}`,
      logo: faviconFor("https://www.codechef.com")!,
      start,
      durationMin: mins,
      desc: `CodeChef contest, ${mins} minutes. Starts ${fmtStart(start)}.`,
    })
  })
}

async function fromLeetCode(): Promise<Opportunity[]> {
  const data = await getJson<{ data?: { upcomingContests?: { title: string; titleSlug: string; startTime: number; duration: number }[] } }>(
    "https://leetcode.com/graphql",
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Referer: "https://leetcode.com/contest/" },
      body: JSON.stringify({ query: "{ upcomingContests { title titleSlug startTime duration } }" }),
    }
  )
  return (data.data?.upcomingContests || []).map(c => {
    const start = new Date(c.startTime * 1000)
    return contest({
      id: `leetcode-${c.titleSlug}`,
      title: `LeetCode ${c.title}`,
      org: "LeetCode",
      url: `https://leetcode.com/contest/${c.titleSlug}`,
      logo: faviconFor("https://leetcode.com")!,
      start,
      durationMin: Math.round(c.duration / 60),
      desc: `LeetCode ${c.title}, ${Math.round(c.duration / 60)} minutes. Starts ${fmtStart(start)}. Counts towards your contest rating.`,
    })
  })
}

// ---------------------------------------------------------------- merge

const SOURCES: { name: string; run: () => Promise<Opportunity[]>; ttl?: number }[] = [
  { name: "Devpost", run: fromDevpost },
  { name: "Unstop", run: fromUnstop },
  { name: "Devfolio", run: fromDevfolio },
  { name: "Boards", run: fromBoards, ttl: BOARDS_TTL_MS },
  { name: "Codeforces", run: fromCodeforces },
  { name: "CodeChef", run: fromCodeChef },
  { name: "LeetCode", run: fromLeetCode },
  { name: "Picks", run: () => fromTelegram().then(withLinkDetails).then(withoutRepeats), ttl: TELEGRAM_TTL_MS },
]

function refresh(name: string, run: () => Promise<Opportunity[]>): Promise<Opportunity[]> {
  let p = sourceInflight.get(name)
  if (!p) {
    p = run()
      .then(data => {
        // Keep the last good result if a source suddenly returns nothing
        if (data.length > 0 || !sourceMemo.has(name)) sourceMemo.set(name, { at: Date.now(), data })
        return data
      })
      .finally(() => sourceInflight.delete(name))
    sourceInflight.set(name, p)
  }
  return p
}

/** Live opportunities from every source that answered in time. */
export async function getLiveOpportunities(): Promise<{ data: Opportunity[]; all: Opportunity[]; sources: SourceReport[]; fetchedAt: number }> {
  const results = await Promise.all(
    SOURCES.map(async ({ name, run, ttl = MEMORY_TTL_MS }) => {
      const cached = sourceMemo.get(name)
      if (cached && Date.now() - cached.at < ttl) return { name, data: cached.data, ok: true, at: cached.at }
      const pending = refresh(name, run)
      try {
        const data = await Promise.race([
          pending,
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error("slow")), WAIT_MS)),
        ])
        return { name, data, ok: true, at: Date.now() }
      } catch (err) {
        pending.catch(e => console.warn(`[opportunities] ${name} unavailable:`, e instanceof Error ? e.message : e))
        if (err instanceof Error && err.message !== "slow") console.warn(`[opportunities] ${name} unavailable:`, err.message)
        // Serve the previous result while the source recovers
        return { name, data: cached?.data ?? [], ok: !!cached, at: cached?.at ?? Date.now() }
      }
    })
  )
  // The same Unstop event found twice: keep the channel's copy
  const picked = new Set(results.flatMap(r => r.data).filter(o => o.is_curated).map(o => o.official_url.match(/unstop\.com\/.*-(\d{5,})/)?.[1]).filter(Boolean))
  const kept = results.map(r => ({ ...r, data: keepWorthwhile(r.data).filter(o => o.is_curated || !picked.has(o.id.replace("unstop-", ""))) }))
  // A channel's copy first, then the company's own, so what stays is the one with the most to say
  const all = withoutRepeats(kept.flatMap(r => r.data).sort((a, b) => Number(!!b.is_curated) - Number(!!a.is_curated)))
  return {
    data: capPerOrganizer(all),
    all, // before the limit per company: something that was saved can have dropped out of the list since
    sources: kept.map(r => ({ name: r.name, count: r.data.length, ok: r.ok })),
    fetchedAt: Math.min(...results.map(r => r.at)),
  }
}

/** Changes whenever a channel listing is added or taken away. */
export async function getPicksVersion(): Promise<string | null> {
  const source = SOURCES.find(s => s.name === "Picks")!
  const cached = sourceMemo.get(source.name)
  const list = cached && Date.now() - cached.at < TELEGRAM_TTL_MS ? cached.data : await refresh(source.name, source.run)
  return list.length ? picksVersion(keepWorthwhile(list)) : null
}

export function picksVersion(list: Opportunity[]): string {
  const open = list.filter(o => o.is_curated && Date.parse(o.registration_deadline) > Date.now())
  let hash = 0
  for (const ch of open.map(o => o.id).sort().join()) hash = (hash * 31 + ch.charCodeAt(0)) | 0
  return `${open.length}-${(hash >>> 0).toString(36)}`
}
