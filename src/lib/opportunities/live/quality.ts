import type { Opportunity } from "../types"

/**
 * Trackr is for students building a tech career. The public listing sites mix
 * in sales jobs, paid "internships" sold by course companies, MBA quizzes and
 * college-internal tests. These rules keep what a CS student would act on.
 */

// Roles that are never a tech internship
const NON_TECH_ROLE =
  /\b(sales|marketing|business development|bde?|campus ambassador|ambassador|tele-?call\w*|human resources?|hr|recruit\w*|influencer|reels?|content (creat\w*|writ\w*)|seo|channel partner|travel|relationship (officer|manager)|field|insurance|customer (support|success|service)|document executive|accounts?|accountant|admin\w*|operations executive|graphic design\w*|social media)\b/i

// Words that mark a technical role or event
const TECH =
  /\b(software|develop\w*|engineer\w*|sde|data|machine learning|ml|ai|artificial intelligence|gen ?ai|llm|agentic|full[ -]?stack|front[ -]?end|back[ -]?end|web|android|ios|flutter|react|python|java(script)?|node|devops|cloud|cyber|security|ctf|blockchain|web3|ui ?\/? ?ux|product|research|qa|test(ing)?|embedded|iot|robot\w*|game|analyst|analytics|code|coding|coder|program\w*|hack\w*|algorithm\w*|dsa|tech\w*|innovation|ideathon|startup|build\w*|quant\w*|open source|compet\w* programming)\b/i

// Course sellers that list fee-based "internships" and "programs"
const COURSE_SELLER = /(academy|academi\w*|edu-?tech|\bedu\b|skill(s|umni)?\b|training|learning|masterclass|course|career development)/i

// Events that are not for tech students, or are a college's internal test
const OFF_TOPIC_EVENT =
  /\b(quiz|auction|elocution|anthem|raffle|brand\w*|marketing|sales|crisis|portfolio|equit(y|ies)|stock|olympiad|case (competition|study)|debate|poster|dance|music|photograph\w*|essay|garbage|art and|larp\w*|voice recording|mock|assessment|entrance|admission|drawing|fashion|teens?|high school|school students)\b/i

const MIN_POPULARITY: Record<string, number> = {
  Devpost: 400, // registrations
  Unstop: 90, // registrations x 3 + views / 200
}

// Small events are worth it when a well-known college or community runs them
const KNOWN_HOST = /\b(iit|nit|iiit|bits|indian institute of|national institute of|delhi technological|dtu|nsut|acm|ieee|gdgc?|google|microsoft|army institute)\b/i
// Employers worth showing even when the listing doesn't mention the pay
const KNOWN_EMPLOYER = /\b(google|microsoft|amazon|aws|apple|meta|nvidia|ibm|oracle|samsung|adobe|visa|phonepe|flipkart|atlassian|salesforce|intel|cisco|uber|zomato|swiggy|razorpay|cred|paytm|deloitte|accenture|infosys|tcs|wipro|goldman|jp ?morgan|walmart|qualcomm|rubrik|siemens|thales|paypal|indian army|isro|drdo|tata|reliance|jio|bosch|honeywell|sap|dell|hp|servicenow|zoho|freshworks|meesho|myntra|groww|juspay|zepto)\b/i
const MIN_STIPEND = 5000 // rupees a month

/** Paid properly, or by an employer everyone knows. Unpaid "internships" are mostly certificate sellers. */
function paidInternship(o: Opportunity): boolean {
  if (KNOWN_EMPLOYER.test(o.organizer)) return true
  if (!o.stipend) return false
  const amounts = (o.stipend.match(/\d[\d,]*/g) ?? []).map(n => Number(n.replace(/,/g, "")))
  return !/₹|inr|rs/i.test(o.stipend) || Math.max(0, ...amounts) >= MIN_STIPEND
}

function worthwhile(o: Opportunity): boolean {
  const title = o.title
  // Channel posts are already picked for students; only clearly non-tech jobs are left out
  if (o.is_curated) return !["Jobs", "Internships"].includes(o.category) || !NON_TECH_ROLE.test(title) || TECH.test(title)
  const minPop = MIN_POPULARITY[o.source_name]
  if (minPop !== undefined && (o.popularity ?? 0) < minPop) return false

  switch (o.category) {
    case "Internships":
      return TECH.test(title) && !NON_TECH_ROLE.test(title) && !COURSE_SELLER.test(o.organizer) && paidInternship(o)
    case "Scholarships":
      // Most listed "scholarships" are course promotions; keep only ones with real traction
      return /scholarship|fellowship|grant/i.test(title) && !COURSE_SELLER.test(`${o.organizer} ${title}`) && (o.popularity ?? 0) >= 300
    case "Student Programs":
      return TECH.test(title) && !OFF_TOPIC_EVENT.test(title) && !COURSE_SELLER.test(o.organizer)
    case "Hackathons":
      return !OFF_TOPIC_EVENT.test(title) && !/fashion/i.test(title) && (o.source_name !== "Unstop" || (o.popularity ?? 0) >= 400 || KNOWN_HOST.test(o.organizer))
    default:
      return true
  }
}

export function keepWorthwhile(list: Opportunity[]): Opportunity[] {
  return list.filter(worthwhile)
}

/**
 * One organiser posting a dozen near-identical events should not fill the
 * feed. Contest platforms are the exception: every round is a real contest.
 */
export function capPerOrganizer(list: Opportunity[]): Opportunity[] {
  const sorted = [...list].sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0))
  const counts = new Map<string, number>()
  const keep = new Set<string>()
  for (const o of sorted) {
    if (o.is_curated) { keep.add(o.id); continue }
    const key = o.organizer.trim().toLowerCase()
    const cap = o.category === "Coding Competitions" ? 6 : 2
    const n = counts.get(key) ?? 0
    if (n >= cap) continue
    counts.set(key, n + 1)
    keep.add(o.id)
  }
  return list.filter(o => keep.has(o.id))
}
