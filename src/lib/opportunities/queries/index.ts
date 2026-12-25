import { Opportunity, OpportunityFilterParams, OpportunityStats } from "../types"
import { VERIFIED_OPPORTUNITIES } from "../data/verified-opportunities"
import { byClosingDate, matchesFilters } from "../filter"
import { computeDaysRemaining, computeDynamicStatus } from "../validators"
import { deduplicateOpportunities } from "../deduplication"
import { getLiveOpportunities, picksVersion, type SourceReport } from "../live"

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

/** Without repeats, and only what is still open */
function openOnly(list: Opportunity[]): Opportunity[] {
  return deduplicateOpportunities(list)
    .map(o => {
      const status = computeDynamicStatus(o.registration_deadline)
      // A guessed cut-off can hide an old post, but never marks it "closing soon"
      return { ...o, status: o.deadline_estimated && status !== "Expired" ? "Active" as const : status }
    })
    .filter(o => o.status !== "Expired" && Date.parse(o.registration_deadline) > Date.now())
}

const loadLive = () => getLiveOpportunities().catch(() => ({ data: [] as Opportunity[], all: [] as Opportunity[], sources: [] as SourceReport[], fetchedAt: Date.now() }))

async function loadDataset(): Promise<{ data: Opportunity[]; sources: SourceReport[]; fetchedAt: number }> {
  const live = await loadLive()
  // Hand-curated list only fills in when every live source is down
  return { data: openOnly(live.data.length > 0 ? live.data : VERIFIED_OPPORTUNITIES), sources: live.sources, fetchedAt: live.fetchedAt }
}

/** `complete`: every source answered, so an id that is missing here is really gone */
export async function getOpportunitiesByIds(ids: string[]): Promise<{ opportunities: Opportunity[]; complete: boolean }> {
  if (!ids.length) return { opportunities: [], complete: true }
  const live = await loadLive()
  const wanted = new Set(ids)
  const saved = [...live.all, ...VERIFIED_OPPORTUNITIES].filter(o => wanted.has(o.id) || o.copies?.some(id => wanted.has(id)))
  return { opportunities: openOnly(saved), complete: live.sources.length > 0 && live.sources.every(s => s.ok) }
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
  filtered = filtered.filter(o => matchesFilters(o, { search, mode, location, isPaidOnly }))
  if (closingSoonOnly) filtered = filtered.filter(o => !o.deadline_estimated && computeDaysRemaining(o.registration_deadline) <= 7)

  const q = search.trim().toLowerCase()
  const sorted = [...filtered]
  if (sort === "closing-soon") {
    sorted.sort(byClosingDate)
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
