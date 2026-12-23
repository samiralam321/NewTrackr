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

const role = (title: string) => title.toLowerCase()
  .replace(/software (development |dev )?engineer(ing)?/g, "sde").replace(/\b(engineer|developer|intern|analyst|scientist)s\b/g, "$1").replace(/engineering/g, "engineer").replace(/internship/g, "intern")
  .replace(/amazon university talent acquisition|\b(roles?|the|for|at|i|hiring)\b/g, " ").replace(/[^a-z0-9]+/g, "")

/** Everything that says "this is the same listing": the company with the role, the number of the job, its address */
function sameListing(o: Opportunity): string[] {
  const who = siteOf(o.organizer) || o.organizer.toLowerCase().replace(/[^a-z0-9]/g, "")
  const keys = [`${who}|${role(o.title)}`]
  // One hackathon on two sites, each naming its host in its own way: "INNERVE 11" and "Innerve 11.0"
  if (o.category === "Hackathons") {
    const name = o.title.toLowerCase().replace(/\.0\b/g, "").replace(/\bhackathon\b|\b20\d\d\b/g, "").replace(/[^a-z0-9]+/g, "")
    if (name.length >= 6) keys.push(`event|${name}`)
  }
  for (const link of new Set([o.application_url, o.official_url])) {
    try {
      const u = new URL(link)
      const number = u.pathname.match(/\d{6,}/)?.[0]
      if (number) keys.push(`${who}#${number}`)
      if (u.pathname.length > 6) keys.push(`${u.hostname.replace(/^www\./, "")}${u.pathname.replace(/\/$/, "")}${u.search}`)
    } catch {}
  }
  return keys
}

/** The same job shared by two channels, or by a channel and the company itself: the first one stays. */
export function withoutRepeats(list: Opportunity[]): Opportunity[] {
  const seen = new Set<string>()
  return list.filter(o => {
    const keys = sameListing(o)
    const repeat = keys.some(k => seen.has(k))
    keys.forEach(k => seen.add(k))
    return !repeat
  })
}
