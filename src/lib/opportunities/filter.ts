import type { Opportunity, OpportunityFilterParams } from "./types"

/** Shared by the server (the whole list) and the app (what someone saved), so a filter means the same in both */

const INDIAN_PLACES = /india|bengaluru|bangalore|hyderabad|pune|mumbai|delhi|chennai|kolkata|noida|gurgaon|gurugram|ahmedabad|jaipur|nationwide/i

type Filters = Pick<OpportunityFilterParams, "search" | "mode" | "location" | "isPaidOnly">

export function matchesFilters(o: Opportunity, { search = "", mode = "All", location = "All", isPaidOnly = false }: Filters): boolean {
  if (mode !== "All" && o.mode !== mode) return false
  if (location === "Remote" && o.mode !== "Online") return false
  if (location === "India" && !INDIAN_PLACES.test(o.location || "")) return false
  if (location === "International" && INDIAN_PLACES.test(o.location || "")) return false
  if (isPaidOnly && !(o.is_paid || o.stipend || o.prize_pool)) return false
  const q = search.trim().toLowerCase()
  return !q || [o.title, o.organizer, o.category, o.description, o.eligibility, o.location, ...o.skills].some(f => (f || "").toLowerCase().includes(q))
}

/** Listings without a real deadline go after the ones that have one */
export const byClosingDate = (a: Opportunity, b: Opportunity) =>
  Number(!!a.deadline_estimated) - Number(!!b.deadline_estimated) || Date.parse(a.registration_deadline) - Date.parse(b.registration_deadline)
