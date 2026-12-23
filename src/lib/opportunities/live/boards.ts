import { unstable_cache } from "next/cache"
import { companyLogo, siteOf } from "../companies"
import { iconFrom } from "../logos"
import type { Opportunity } from "../types"

/**
 * Jobs straight from the companies: the public job boards that Greenhouse, Lever and Ashby run for them
 * (official, free, no key), and Amazon's student programs. Only what a student or a fresh graduate in India can take:
 * internships, graduate and first-level tech roles. A job the company takes down is gone here with the next refresh.
 */

type Board = { name: string; site?: string }
const GREENHOUSE: Record<string, Board> = {
  rubrik: { name: "Rubrik" }, stripe: { name: "Stripe" }, databricks: { name: "Databricks" }, mongodb: { name: "MongoDB" }, okta: { name: "Okta", site: "okta.com" },
  zscaler: { name: "Zscaler" }, inmobi: { name: "InMobi" }, sigmoid: { name: "Sigmoid", site: "sigmoid.com" }, razorpaysoftwareprivatelimited: { name: "Razorpay" },
  groww: { name: "Groww" }, hackerrank: { name: "HackerRank" }, gitlab: { name: "GitLab" }, druva: { name: "Druva", site: "druva.com" },
  towerresearchcapital: { name: "Tower Research Capital" }, imc: { name: "IMC Trading", site: "imc.com" }, purestorage: { name: "Pure Storage", site: "purestorage.com" },
  twilio: { name: "Twilio", site: "twilio.com" }, newrelic: { name: "New Relic", site: "newrelic.com" }, sumologic: { name: "Sumo Logic", site: "sumologic.com" },
  highradius: { name: "HighRadius", site: "highradius.com" }, fivetran: { name: "Fivetran", site: "fivetran.com" }, commvault: { name: "Commvault", site: "commvault.com" },
}
const LEVER: Record<string, Board> = {
  meesho: { name: "Meesho" }, cred: { name: "CRED" }, paytm: { name: "Paytm" }, fampay: { name: "Fam" }, zeta: { name: "Zeta", site: "zeta.tech" },
  hevodata: { name: "Hevo Data", site: "hevodata.com" }, mindtickle: { name: "Mindtickle", site: "mindtickle.com" }, weekdayworks: { name: "Weekday" },
  jumpcloud: { name: "JumpCloud", site: "jumpcloud.com" }, clovirtualfashion: { name: "CLO Virtual Fashion" }, nium: { name: "Nium", site: "nium.com" },
}
const ASHBY: Record<string, Board> = { sarvam: { name: "Sarvam AI" }, atlan: { name: "Atlan", site: "atlan.com" }, ema: { name: "Ema", site: "ema.co" } }

const INDIA = /\b(india|bengaluru|bangalore|hyderabad|pune|mumbai|delhi|chennai|kolkata|noida|gurgaon|gurugram|ahmedabad)\b/i
const INTERN = /\bintern(ship)?s?\b|\bapprentice(ship)?\b/i
const FIRST_JOB = /\b(new grad|graduate|university|campus|early career|fresher|entry[- ]level|trainee)\b|\bassociate (software|data|ml|machine learning|full|front|back|qa|devops|security) ?\w*|\bjunior\b|\b(sde|swe|engineer|developer|scientist)[ ,-]*(1|i)\b(?![\w/])/i
const TECH_ROLE = /\b(software|develop\w*|engineer\w*|sde|swe|data|machine learning|ml|ai|full[ -]?stack|front[ -]?end|back[ -]?end|web|android|ios|devops|cloud|security|quant\w*|research\w*|programmer|qa|sdet|embedded|hardware|product|analyst|ui|ux)\b/i
const NOT_FOR_STUDENTS = /\b(senior|sr|staff|principal|lead|manager|director|head|architect|ph\.? ?d|sales|marketing|talent|recruit\w*|hr|people|financ\w*|accounting|business development|data entry|operations|salesforce|support)\b/i

/** The least experience the text asks for, in years */
function yearsAsked(text: string): number {
  const asked = [...text.replace(/&nbsp;/g, " ").replace(/<[^>]+>|&lt;.*?&gt;/g, " ").matchAll(/(\d{1,2})\s*(?:\+|(?:-|–|to)\s*\d{1,2})?\s*\+?\s*(?:years?|yrs?)\b/gi)].map(m => Number(m[1])).filter(n => n < 20)
  return asked.length ? Math.min(...asked) : 0
}

const fits = (title: string, place: string) =>
  INDIA.test(place) && TECH_ROLE.test(title) && !NOT_FOR_STUDENTS.test(title) && (INTERN.test(title) || FIRST_JOB.test(title))

async function getJson<T>(url: string): Promise<T> {
  // Big lists: only what is kept of them stays in memory (see the source's own time to live in index.ts)
  const res = await fetch(url, { headers: { Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(15_000) })
  if (!res.ok) throw new Error(`${url} -> ${res.status}`)
  return res.json() as Promise<T>
}

function job(board: Board, j: { id: string; title: string; place: string; url: string; posted?: string | number; pay?: string }): Opportunity {
  const intern = INTERN.test(j.title)
  const now = Date.now()
  const posted = Math.min(j.posted ? new Date(j.posted).getTime() || now : now, now)
  const place = j.place.replace(/\s*;\s*/g, " / ").slice(0, 80)
  const site = siteOf(board.name) || board.site
  const remote = /remote/i.test(place)
  return {
    id: j.id,
    slug: j.id,
    title: j.title.replace(/,? *Amazon University Talent Acquisition/i, "").replace(/\s+/g, " ").trim(),
    description: `${intern ? "Internship" : "Job for fresh graduates"} at ${board.name}. Location: ${place}`,
    category: intern ? "Internships" : "Jobs",
    organizer: board.name,
    organizer_logo: companyLogo(board.name) || (site && iconFrom(site)) || undefined,
    official_url: j.url,
    application_url: j.url,
    location: place,
    mode: remote ? "Online" : "Offline",
    eligibility: intern ? "Students (check the listing for the batch)." : "Final-year students and fresh graduates (check the listing).",
    skills: [],
    prize_pool: null,
    stipend: j.pay || null,
    // The company takes the job down when it is filled; until then it is open
    registration_deadline: new Date(now + 30 * 86_400_000).toISOString(),
    deadline_estimated: true,
    status: "Active",
    source_name: board.name,
    source_url: j.url,
    external_id: j.id,
    is_featured: false,
    is_paid: true,
    popularity: now - posted < 14 * 86_400_000 ? 1500 : 500,
    last_verified_at: new Date().toISOString(),
    created_at: new Date(posted).toISOString(),
    updated_at: new Date(posted).toISOString(),
  }
}

async function greenhouse(token: string, board: Board): Promise<Opportunity[]> {
  type J = { id: number; title: string; absolute_url: string; location?: { name?: string }; first_published?: string; updated_at?: string }
  const { jobs } = await getJson<{ jobs: J[] }>(`https://boards-api.greenhouse.io/v1/boards/${token}/jobs`)
  const found = jobs.filter(j => fits(j.title, j.location?.name ?? "")).slice(0, 6)
  const checked = await Promise.all(found.map(async j => {
    const { content } = await getJson<{ content?: string }>(`https://boards-api.greenhouse.io/v1/boards/${token}/jobs/${j.id}`)
    if (yearsAsked(content ?? "") >= 2) return null
    return job(board, { id: `gh-${j.id}`, title: j.title, place: j.location!.name!, url: j.absolute_url, posted: j.first_published || j.updated_at })
  }))
  return checked.filter(o => o !== null)
}

async function lever(token: string, board: Board): Promise<Opportunity[]> {
  type J = { id: string; text: string; hostedUrl: string; createdAt?: number; country?: string; categories?: { location?: string }; descriptionPlain?: string; lists?: { content: string }[] }
  const jobs = await getJson<J[]>(`https://api.lever.co/v0/postings/${token}?mode=json`)
  return jobs
    .filter(j => fits(j.text, `${j.categories?.location ?? ""} ${j.country === "IN" ? "India" : ""}`))
    .filter(j => yearsAsked(`${j.descriptionPlain ?? ""} ${(j.lists ?? []).map(l => l.content).join(" ")}`) < 2)
    .map(j => job(board, { id: `lv-${j.id}`, title: j.text, place: j.categories?.location || "India", url: j.hostedUrl, posted: j.createdAt }))
}

async function ashby(token: string, board: Board): Promise<Opportunity[]> {
  type J = { id: string; title: string; jobUrl: string; location?: string; publishedAt?: string; descriptionPlain?: string }
  const { jobs } = await getJson<{ jobs: J[] }>(`https://api.ashbyhq.com/posting-api/job-board/${token}`)
  return jobs
    .filter(j => fits(j.title, j.location ?? "") && yearsAsked(j.descriptionPlain ?? "") < 2)
    .map(j => job(board, { id: `as-${j.id}`, title: j.title, place: j.location || "India", url: j.jobUrl, posted: j.publishedAt }))
}

async function amazon(): Promise<Opportunity[]> {
  type J = { id_icims: string; title: string; normalized_location?: string; posted_date?: string; business_category?: string; job_path: string }
  const { jobs } = await getJson<{ jobs: J[] }>("https://www.amazon.jobs/en/search.json?normalized_country_code[]=IND&business_category[]=studentprograms&result_limit=50&sort=recent")
  return jobs
    .filter(j => j.business_category === "studentprograms" && fits(j.title, "India"))
    .map(j => job({ name: "Amazon" }, { id: `amz-${j.id_icims}`, title: j.title, place: (j.normalized_location ?? "India").replace(/, IND$/, ", India"), url: `https://www.amazon.jobs${j.job_path}`, posted: j.posted_date }))
}

const BOARDS: { key: string; run: () => Promise<Opportunity[]> }[] = [
  { key: "amazon", run: amazon },
  ...Object.entries(GREENHOUSE).map(([t, b]) => ({ key: `gh-${t}`, run: () => greenhouse(t, b) })),
  ...Object.entries(LEVER).map(([t, b]) => ({ key: `lv-${t}`, run: () => lever(t, b) })),
  ...Object.entries(ASHBY).map(([t, b]) => ({ key: `as-${t}`, run: () => ashby(t, b) })),
]

const last = new Map<string, Opportunity[]>()

async function readBoards(): Promise<Opportunity[]> {
  const queue = [...BOARDS]
  let answered = 0
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let b = queue.shift(); b; b = queue.shift()) {
      const { key, run } = b
      // A board that can't be reached keeps its last answer; one that answers replaces it, so a closed job goes
      await run().then(list => { last.set(key, list); answered++ }, () => {})
    }
  }))
  // Too few to be the whole picture: the answer from before stays
  if (answered < BOARDS.length / 2) throw new Error(`only ${answered} of ${BOARDS.length} boards answered`)
  // Left standing for half a year: nobody reads those applications any more
  return [...last.values()].flat().filter(o => Date.now() - Date.parse(o.created_at) < 150 * 86_400_000)
}

/** Read once for everyone, every half hour */
export const fromBoards = unstable_cache(readBoards, ["opportunity-boards-v1"], { revalidate: 1800 })
