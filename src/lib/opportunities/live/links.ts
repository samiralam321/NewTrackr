import { unstable_cache } from "next/cache"
import { after } from "next/server"
import { companyLogo } from "../companies"
import { companyDomain, iconFrom } from "../logos"
import { withoutTracking } from "./telegram"
import type { Opportunity } from "../types"

/**
 * Follows the "apply" link of a channel listing once, to learn what the post itself doesn't say: who runs it,
 * its logo, the real closing date and whether the page is already gone.
 */

const UA = "Mozilla/5.0 (compatible; TrackrBot/1.0; +https://trackr-connect.vercel.app)"
const WAIT_MS = 3500

// What careers sites say on a job that has ended. Some sites keep this text hidden inside open jobs too, so it
// only counts when the page has no job data (the JobPosting block that sites publish for search engines).
const CLOSED = /\b(this )?(job|position|posting|role|requisition|opportunity|vacancy)( you are [\w ]{3,30})? (is|has been|was) (no longer (active|available|open|accepting applications)|closed|filled|expired|removed)|no longer accepting applications|(job|position|posting|page)( that you're trying to view)? (is|are) not available any ?more|(registrations?|applications?) (are|is|have|has)( now| been)? closed/i
const JOB_DATA = /"@type"\s*:\s*\[?\s*"JobPosting"/

type LinkInfo = { url: string; gone: boolean; organizer?: string; logo?: string; deadline?: string; gig?: boolean }

// Sites whose name is worth showing when the post names no organiser
const SITES: Record<string, string> = {
  "unstop.com": "Unstop", "naukri.com": "Naukri Campus", "acciojob.com": "AccioJob", "hackerearth.com": "HackerEarth",
  "hackerrank.com": "HackerRank", "geeksforgeeks.org": "GeeksforGeeks", "devfolio.co": "Devfolio", "linkedin.com": "LinkedIn",
  "internshala.com": "Internshala", "wellfound.com": "Wellfound",
}

/** A link that turns out to lead to a chat group or someone's profile */
const NOT_A_LISTING = /^https?:\/\/(www\.)?((chat\.)?whatsapp\.com|t\.me|telegram\.me|instagram\.com|youtube\.com|linktr\.ee|linkedin\.com\/in\/)/i

function hostOf(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, "") } catch { return "" }
}

/** Only ordinary public websites: never an IP address, a local name or another protocol. */
function isPublic(url: string): boolean {
  try {
    const u = new URL(url)
    return /^https?:$/.test(u.protocol) && !u.port && /\.[a-z]{2,}$/i.test(u.hostname) && !/\.(local|internal|localhost)$/i.test(u.hostname)
  } catch {
    return false
  }
}

/** Referral businesses hidden behind a short link */
const GIG_SITE = /(^|\.)(mercor\.com|micro1\.ai|outlier\.ai|topmate\.io|superprofile\.bio|cosmofeed\.com)$/i

const image = (src: string | undefined, page: string) => {
  try { return src ? new URL(src.replace(/&amp;/g, "&"), page).toString().replace(/^http:/, "https:") : undefined } catch { return undefined }
}

/** The company behind a job page: its own website first, else the logo that the page shows */
function logoOf(html: string, page: string): string | undefined {
  let org: { sameAs?: string | string[]; url?: string; logo?: string | { url?: string } } | undefined
  for (const m of html.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const data = JSON.parse(m[1])
      org ??= [data, ...(data["@graph"] ?? [])].flat().find(x => String(x?.["@type"]).includes("JobPosting"))?.hiringOrganization
    } catch {}
  }
  const site = companyDomain([org?.sameAs].flat()[0]) || companyDomain(page) || companyDomain(org?.url)
  if (site) return iconFrom(site)
  const given = typeof org?.logo === "object" ? org.logo?.url : org?.logo
  if (given) return image(given, page)
  // Job portals show the logo of the company that is hiring
  const shown = (html.match(/<img\b[^>]*>/gi) ?? []).find(tag => /logo/i.test(tag) && !/linkedin|footer|powered/i.test(tag.replace(/media\.licdn\.com/g, "")))
  return image(shown?.match(/\b(?:data-delayed-url|data-src|src)=["']((?:https?:|\/)[^"']+)["']/i)?.[1], page)
}

async function inspect(link: string): Promise<LinkInfo> {
  let url = link
  let status = 0
  let html = ""
  // Sent back to the careers search page: that job no longer exists
  const jobId = isPublic(link) ? new URL(link).pathname.match(/\/(\d{5,})\/?$/)?.[1] : undefined
  for (let hop = 0; hop < 6; hop++) {
    if (!isPublic(url)) return { url: link, gone: false }
    const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "text/html" }, redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(8000) })
    status = res.status
    const next = res.headers.get("location")
    if (status < 300 || status >= 400 || !next) {
      if (status === 200 && /html/.test(res.headers.get("content-type") || "")) html = await res.text().catch(() => "")
      else void res.body?.cancel().catch(() => {})
      break
    }
    void res.body?.cancel().catch(() => {})
    url = new URL(next, url).toString()
    if (jobId && hostOf(url) === hostOf(link) && !url.includes(jobId)) return { url: link, gone: true }
  }

  // "Too many requests": says nothing about the job, so don't remember it as an answer
  if (status === 429 || status === 999) throw new Error(`${hostOf(url)} -> ${status}`)
  const hasJobData = JOB_DATA.test(html)
  const visible = hasJobData ? "" : html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ")
  const gone = status === 404 || status === 410 || CLOSED.test(visible)
  const info: LinkInfo = { url, gone, organizer: SITES[hostOf(url)], gig: GIG_SITE.test(hostOf(url)) || NOT_A_LISTING.test(url), logo: logoOf(html, url) }
  const until = hasJobData ? html.match(/"validThrough"\s*:\s*"([^"]+)"/)?.[1] : undefined
  if (until && !Number.isNaN(Date.parse(until))) info.deadline = new Date(until).toISOString()

  const unstopId = hostOf(url) === "unstop.com" ? new URL(url).pathname.match(/-(\d{5,})\/?$/)?.[1] : undefined
  if (unstopId) {
    const res = await fetch(`https://unstop.com/api/public/competition/${unstopId}`, {
      headers: { "User-Agent": UA, Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(8000),
    })
    if (res.ok) {
      const c = (await res.json())?.data?.competition
      const closes = c?.regnRequirements?.end_regn_dt
      if (c?.organisation?.name) info.organizer = c.organisation.name
      info.logo = c?.organisation?.logoUrl2 || c?.logoUrl2 || info.logo
      if (closes && !Number.isNaN(Date.parse(closes))) info.deadline = new Date(closes).toISOString()
    }
  }
  return info
}

const lookUp = unstable_cache(inspect, ["opportunity-link-v6"], { revalidate: 3600 })

export async function withLinkDetails(list: Opportunity[], wait = WAIT_MS): Promise<Opportunity[]> {
  const lookUps = list.map(o => lookUp(o.application_url).catch(() => null))
  // Slow sites finish after the answer is sent, and count from the next refresh on
  try { after(() => Promise.all(lookUps)) } catch {}
  const out = await Promise.all(list.map(async (o, i) => {
    const info = await Promise.race([
      lookUps[i],
      new Promise<null>(r => setTimeout(() => r(null), wait)),
    ])
    if (info?.gone || info?.gig) return null
    // LinkedIn often refuses to be checked, and its jobs close fast: after two weeks an unchecked one is left out
    const age = Date.now() - Date.parse(o.created_at)
    if (!info && /linkedin\.com\/jobs\//.test(o.application_url) && age > 14 * 86_400_000) return null
    const organizer = o.organizer || info?.organizer || "Open to students"
    const site = info ? hostOf(info.url) : ""
    return {
      ...o,
      organizer,
      source_name: organizer,
      organizer_logo: o.organizer_logo || companyLogo(organizer) || info?.logo,
      official_url: info && site && !/linkedin\.com\/posts/.test(info.url) ? withoutTracking(info.url) : o.official_url,
      ...(info?.deadline ? { registration_deadline: info.deadline, deadline_estimated: false } : {}),
    } satisfies Opportunity
  }))
  return out.filter(o => o !== null)
}
