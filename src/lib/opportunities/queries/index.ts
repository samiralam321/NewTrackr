import { Opportunity, OpportunityFilterParams, OpportunityStats } from "../types"
import { VERIFIED_OPPORTUNITIES } from "../data/verified-opportunities"
import { computeDaysRemaining, computeDynamicStatus } from "../validators"
import { deduplicateOpportunities } from "../deduplication"
import { getLiveOpportunities, picksVersion, type SourceReport } from "../live"

const INDIAN_PLACES = /india|bengaluru|bangalore|hyderabad|pune|mumbai|delhi|chennai|kolkata|noida|gurgaon|gurugram|ahmedabad|jaipur|nationwide/i

export type OpportunitiesResult = {
  opportunities: Opportunity[]
  total: number
  stats: OpportunityStats
  page: number
  limit: number
  sources: SourceReport[]
  fetchedAt: number
  /** When this answer was made; the app asks again if it got an old copy */
  servedAt: number
  /** Same value as /api/opportunities/version when this list is up to date */
  version: string
}

/** Higher is better: interest from the source, a bit of urgency, featured events. */
function relevance(o: Opportunity): number {
  const days = computeDaysRemaining(o.registration_deadline)
  const pop = Math.log10(1 + (o.popularity ?? 0)) // 0 .. ~4.5
  const urgency = o.deadline_estimated ? 0.7 : days <= 2 ? 0.6 : days <= 10 ? 1 : days <= 30 ? 0.7 : 0.35
  const paid = o.is_paid ? 0.4 : 0
  return pop + urgency + paid + (o.is_featured ? 0.8 : 0)
}

async function loadDataset(): Promise<{ data: Opportunity[]; sources: SourceReport[]; fetchedAt: number }> {
  const live = await getLiveOpportunities().catch(() => ({ data: [] as Opportunity[], sources: [] as SourceReport[], fetchedAt: Date.now() }))
  // Hand-curated list only fills in when every live source is down
  const base = live.data.length > 0 ? live.data : VERIFIED_OPPORTUNITIES
  const data = deduplicateOpportunities(base)
    .map(o => {
      const status = computeDynamicStatus(o.registration_deadline)
      // A guessed cut-off can hide an old post, but never marks it "closing soon"
      return { ...o, status: o.deadline_estimated && status !== "Expired" ? "Active" as const : status }
    })
    .filter(o => o.status !== "Expired" && Date.parse(o.registration_deadline) > Date.now())
  return { data, sources: live.sources, fetchedAt: live.fetchedAt }
}

export async function getOpportunities(params: OpportunityFilterParams = {}): Promise<OpportunitiesResult> {
  const {
    search = "",
    category = "All",
    mode = "All",
    location = "All",
    isPaidOnly = false,
    closingSoonOnly = false,
    sort = "most-relevant",
    page = 1,
    limit = 20,
  } = params

  const { data, sources, fetchedAt } = await loadDataset()

  const stats: OpportunityStats = {
    totalActive: data.length,
    hackathonsCount: data.filter(o => o.category === "Hackathons").length,
    internshipsCount: data.filter(o => o.category === "Internships").length,
    scholarshipsCount: data.filter(o => o.category === "Scholarships").length,
    codingCompetitionsCount: data.filter(o => o.category === "Coding Competitions").length,
    openSourceCount: data.filter(o => o.category === "Open Source").length,
  }

  let filtered = data
  if (category !== "All") filtered = filtered.filter(o => o.category === category)
  if (mode !== "All") filtered = filtered.filter(o => o.mode === mode)
  if (location !== "All") {
    filtered = filtered.filter(o => {
      const loc = o.location || ""
      if (location === "Remote") return o.mode === "Online"
      if (location === "India") return INDIAN_PLACES.test(loc)
      if (location === "International") return !INDIAN_PLACES.test(loc)
      return true
    })
  }
  if (isPaidOnly) filtered = filtered.filter(o => o.is_paid || !!o.stipend || !!o.prize_pool)
  if (closingSoonOnly) filtered = filtered.filter(o => !o.deadline_estimated && computeDaysRemaining(o.registration_deadline) <= 7)

  const q = search.trim().toLowerCase()
  if (q) {
    filtered = filtered.filter(o =>
      [o.title, o.organizer, o.category, o.description, o.eligibility, o.location, ...o.skills].some(f => (f || "").toLowerCase().includes(q))
    )
  }

  const sorted = [...filtered]
  if (sort === "closing-soon") {
    // Listings without a real deadline go after the ones that have one
    sorted.sort((a, b) => Number(!!a.deadline_estimated) - Number(!!b.deadline_estimated) || new Date(a.registration_deadline).getTime() - new Date(b.registration_deadline).getTime())
  } else if (sort === "latest") {
    sorted.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
  } else {
    sorted.sort((a, b) => relevance(b) - relevance(a))
    // On the mixed view, alternate categories so one source can't fill the page
    if (category === "All" && !q) {
      const buckets = new Map<string, Opportunity[]>()
      for (const o of sorted) buckets.set(o.category, [...(buckets.get(o.category) || []), o])
      const order = [...buckets.keys()]
      const mixed: Opportunity[] = []
      while (mixed.length < sorted.length) {
        for (const key of order) {
          const next = buckets.get(key)!.shift()
          if (next) mixed.push(next)
        }
      }
      sorted.splice(0, sorted.length, ...mixed)
    }
    // The hand-picked channel posts come first, newest on top
    const picked = sorted.filter(o => o.is_curated).sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    sorted.splice(0, sorted.length, ...picked, ...sorted.filter(o => !o.is_curated))
  }

  const start = (page - 1) * limit
  return {
    opportunities: sorted.slice(start, start + limit),
    total: sorted.length,
    stats,
    page,
    limit,
    sources,
    fetchedAt,
    servedAt: Date.now(),
    version: picksVersion(data),
  }
}

export async function getOpportunityById(id: string): Promise<Opportunity | null> {
  const { data } = await loadDataset()
  return data.find(o => o.id === id || o.slug === id) ?? null
}
