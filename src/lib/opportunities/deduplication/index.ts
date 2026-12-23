import { siteOf } from "../companies"
import { Opportunity } from "../types"

export function generateCanonicalKey(opp: Partial<Opportunity>): string {
  const normTitle = (opp.title || '').toLowerCase().replace(/[^a-z0-9]/g, '')
  const normOrg = (opp.organizer || '').toLowerCase().replace(/[^a-z0-9]/g, '')
  return `${normOrg}::${normTitle}`
}

export function deduplicateOpportunities(opportunities: Opportunity[]): Opportunity[] {
  const map = new Map<string, Opportunity>()

  for (const opp of opportunities) {
    const key = opp.external_id || generateCanonicalKey(opp)
    if (!map.has(key)) {
      map.set(key, opp)
    } else {
      // Keep whichever has richer data or fresher verification
      const existing = map.get(key)!
      if (new Date(opp.updated_at) > new Date(existing.updated_at)) {
        map.set(key, opp)
      }
    }
  }

  return Array.from(map.values())
}

/**
 * The same opportunity gets posted again and again: by several channels, by the company itself, and by one channel
 * every week. Each writes the title and the link in its own way. Two listings are the same when
 *  - they lead to the same page, or carry the same job number at the same company, or
 *  - the same company offers the same role ("Software Development Engineer Intern, 2028" and "SDE Intern").
 * One card stays. It keeps the first date, so a repost never looks new, and takes over what the others know.
 */

const DAY = 86_400_000

/** Words that don't make it another role: the batch, the season, the city, how it is worked */
const FILLER = new Set(("the a an and for at in of to on with our role roles position opening openings job jobs hiring program programme off drive batch batches passout " +
  "graduate graduates undergrad undergraduate bachelors bachelor masters btech mtech bachelor's student students fresher freshers new grad campus university college early career careers entry level " +
  "summer winter spring autumn fall season month months week weeks jan feb mar apr may jun jul aug sep oct nov dec january february march april june july august september october november december " +
  "remote hybrid onsite office wfh online full time fulltime part paid stipend immediate joiner multiple locations location " +
  "india bengaluru bangalore hyderabad pune mumbai delhi ncr chennai kolkata noida gurgaon gurugram ahmedabad jaipur").split(" "))

/** Words that do: an "SDE Intern" is not the "SDE Intern, AI" */
const SPECIALTY = new Set(("ai ml data frontend backend fullstack android ios mobile web cloud devops security cyber hardware embedded firmware vlsi research applied science scientist analyst analytics test testing qa sdet " +
  "product design ui ux network networking systems system platform infrastructure database blockchain robotics quant quantitative support sales business marketing finance financial operations " +
  "java python golang go react node salesforce sap 2 3 ii iii senior lead").split(" "))

function words(title: string): Set<string> {
  const t = title.toLowerCase()
    .replace(/[’']s\b/g, "").replace(/\bfront[ -]?end\b/g, "frontend").replace(/\bback[ -]?end\b/g, "backend").replace(/\bfull[ -]?stack\b/g, "fullstack")
    .replace(/\bartificial intelligence\b/g, "ai").replace(/\bmachine learning\b/g, "ml").replace(/\bcyber ?security\b/g, "cyber security")
    .replace(/\bsoftware (development|developer|dev)?[ -]*(engineers?|engineering|eng)\b|\bsoftware (developers?|development)\b|\b(swe|sdes)\b/g, " sde ")
    .replace(/\bintern(ship)?s?\b|\binternshipship\b/g, " intern ").replace(/\b(engineer|developer|analyst|scientist|researcher)s\b/g, "$1")
    .replace(/\bengineering\b/g, "engineer").replace(/\bdevelopment\b/g, "developer").replace(/\bapprentice(ship)?s?\b/g, "apprentice")
    .replace(/amazon university talent acquisition/g, " ")
  return new Set(t.split(/[^a-z0-9]+/)
    .map(w => (w === "i" || w === "1" ? "1" : w === "ii" ? "2" : w === "iii" ? "3" : w))
    .filter(w => w && !FILLER.has(w) && !/^20\d\d$|^\d+(st|nd|rd|th)$/.test(w)))
}

const companyOf = (o: Opportunity) => siteOf(o.organizer) ||
  (o.organizer.toLowerCase().replace(/\b(pvt|private|ltd|limited|llp|inc|corp|technologies|technology|labs?|ai|india|solutions)\b/g, "").replace(/[^a-z0-9]/g, "") || o.organizer.toLowerCase())

const isWork = (o: Opportunity) => o.category === "Jobs" || o.category === "Internships"

/** "/careers", "/jobs": a page with all of a company's jobs on it says nothing about which one is meant */
const OVERVIEW = /\/(careers?|jobs?|openings?|vacancies|internships?|opportunities|students?|search|searchjobs|jobdetails?|join(-us)?|work-with-us|university|campus|home|index\.\w+|positions?|job-openings?|current-openings?)$/i
/** Where in an address the number of a job stands when it isn't in the path */
const NUMBER_KEYS = /^(job_?id|jobreq\w*|req(uisition)?_?(id|no)?|gh_jid|jid|pid|id|job|posting_?id|jobposting\w*|opportunity_?id|vacancy\w*)$/i
const UUID = /[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/gi

/** The page a link leads to, and the job numbers in it */
function readLink(link: string): { page?: string; numbers: string[]; host: string } {
  try {
    const u = new URL(link)
    const host = u.hostname.replace(/^www\./, "")
    const path = decodeURIComponent(u.pathname).replace(/\/+$/, "").replace(/\/(apply|application|overview|login|details)$/i, "").toLowerCase()
    const named = [...u.searchParams].filter(([k, v]) => NUMBER_KEYS.test(k) && /\d{4,}/.test(v)).map(([, v]) => v.toLowerCase())
    const text = [path, ...named].join(" ")
    const numbers = [...(text.match(UUID) ?? []), ...(text.replace(UUID, " ").match(/\d{5,}/g) ?? [])].map(n => n.replace(/^0+/, ""))
    const page = path.length > 3 && (named.length || !OVERVIEW.test(path)) ? `${host}${path}?${named.join("&")}` : undefined
    return { page, numbers: [...new Set(numbers)], host }
  } catch {
    return { numbers: [], host: "" }
  }
}

/** Job portals number their own copies, so a number from there can't be held against the company's own */
const PORTAL = /(^|\.)(linkedin\.com|naukri\.com|unstop\.com|internshala\.com|indeed\.com|foundit\.in|wellfound\.com|instahyre\.com|glassdoor\.\w+|binary\.so)$/

type Traits = { o: Opportunity; company: string; keys: string[]; numbers: Set<string>; batches: string[]; words: Set<string>; posted: number }

function traits(o: Opportunity): Traits {
  const company = companyOf(o)
  const links = [...new Set([o.application_url, o.official_url])].map(readLink)
  const numbers = new Set(links.filter(l => !PORTAL.test(l.host)).flatMap(l => l.numbers))
  const keys = links.flatMap(l => [l.page, ...l.numbers.filter(n => n.length > 5).map(n => `${l.host}#${n}`)]).filter(k => k !== undefined)
  for (const n of numbers) keys.push(`${company}#${n}`)
  // One event on two sites, each naming its host in its own way: "INNERVE 11" and "Innerve 11.0"
  if (!isWork(o)) {
    const name = o.title.toLowerCase().split(/\s+[–—|:]\s+|\s+-\s+(?=win\b|₹|\$)/)[0].replace(/\.0\b/g, "").replace(/\b(hackathon|20\d\d)\b/g, "").replace(/[^a-z0-9]+/g, "")
    if (name.length >= 6) keys.push(`event|${name}`)
  }
  return { o, company, keys, numbers, batches: isWork(o) ? o.eligibility.match(/\b20\d\d\b/g) ?? [] : [], words: words(o.title), posted: Date.parse(o.created_at) || 0 }
}

/** The company gave them two numbers: not one post copied, but two openings */
const twoOpenings = (a: Traits, b: Traits) => a.company === b.company && a.numbers.size > 0 && b.numbers.size > 0 && ![...a.numbers].some(n => b.numbers.has(n))

/** The same role at the same company, whatever each post calls it */
function sameRole(a: Traits, b: Traits): boolean {
  if (a.company !== b.company || a.o.category !== b.o.category) return false
  // This year's SDE internship for 2028 is not last season's for 2027
  if (twoOpenings(a, b) && a.batches.length && b.batches.length && !a.batches.some(y => b.batches.includes(y))) return false
  const [few, many] = a.words.size <= b.words.size ? [a.words, b.words] : [b.words, a.words]
  if (![...few].every(w => many.has(w))) return false
  if (few.size === many.size) return few.size > 0 || a.o.title.toLowerCase() === b.o.title.toLowerCase()
  if (!isWork(a.o)) return false
  // One of them says a bit more: another job if the company numbered it so, or if the extra word is a field
  if (twoOpenings(a, b)) return false
  const extra = [...many].filter(w => !few.has(w))
  const real = [...few].some(w => w !== "intern" && w !== "1")
  return real && extra.length <= 3 && !extra.some(w => SPECIALTY.has(w)) && Math.abs(a.posted - b.posted) < 21 * DAY
}

const VAGUE = /^(india|online|remote)?$|^check the /i

/** One card out of all copies: the first one posted, with what the others know and it doesn't */
function together(group: Traits[]): Opportunity {
  // The same role opened once more: the newest opening counts, and only the copies of that one
  const latest = group.reduce((a, b) => (Number(!!b.o.is_curated) - Number(!!a.o.is_curated) || b.posted - a.posted) > 0 ? b : a)
  const copies = group.filter(t => t === latest || !twoOpenings(t, latest)).map(t => t.o)
  const ids = [...new Set(group.flatMap(t => [t.o.id, ...(t.o.copies ?? [])]))]
  const alsoKnownAs = (o: Opportunity) => (ids.length > 1 ? { ...o, copies: ids.filter(id => id !== o.id) } : o)
  if (copies.length === 1) return alsoKnownAs(copies[0])
  const picked = copies.filter(o => o.is_curated)
  const first = (picked.length ? picked : copies.slice(0, 1)).reduce((a, b) => (Date.parse(b.created_at) < Date.parse(a.created_at) ? b : a))
  const others = copies.filter(o => o !== first)
  const know = <K extends "location" | "eligibility" | "stipend" | "prize_pool">(key: K) =>
    VAGUE.test(first[key] ?? "") ? others.find(o => !VAGUE.test(o[key] ?? ""))?.[key] ?? first[key] : first[key]
  const out: Opportunity = { ...first, location: know("location"), eligibility: know("eligibility"), stipend: know("stipend"), prize_pool: know("prize_pool") }
  out.is_paid = !!(first.is_paid || out.stipend || out.prize_pool)
  out.organizer_logo ??= others.find(o => o.organizer_logo)?.organizer_logo
  if (out.location !== first.location) out.mode = others.find(o => o.location === out.location)?.mode ?? first.mode
  // The post that tells the most
  const told = picked.reduce((a, b) => ((b.full_description?.length ?? 0) > (a.full_description?.length ?? 0) ? b : a), first)
  if (told !== first) { out.full_description = told.full_description; out.description = told.description }
  // A real closing date beats a guess; between guesses the latest repost says that it is still open
  const real = picked.filter(o => !o.deadline_estimated)
  const until = (real.length ? real : picked).map(o => o.registration_deadline).sort((a, b) => Date.parse(b) - Date.parse(a))[0]
  if (until) { out.registration_deadline = until; out.deadline_estimated = !real.length }
  return alsoKnownAs(out)
}

/** Every opportunity once */
export function withoutRepeats(list: Opportunity[]): Opportunity[] {
  const groups: Traits[][] = []
  const byKey = new Map<string, Traits[]>()
  const byCompany = new Map<string, Traits[][]>()
  for (const o of list) {
    const t = traits(o)
    const group = t.keys.map(k => byKey.get(k)).find(Boolean) ?? byCompany.get(t.company)?.find(g => g.some(x => sameRole(x, t)))
    const home = group ?? []
    home.push(t)
    if (!group) {
      groups.push(home)
      byCompany.set(t.company, [...(byCompany.get(t.company) ?? []), home])
    }
    for (const k of t.keys) if (!byKey.has(k)) byKey.set(k, home)
  }
  return groups.map(together)
}
