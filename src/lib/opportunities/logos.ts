/**
 * Company logos. The ones that show up all the time come from our own address (app/logos): one short request that is
 * kept on the device, instead of a detour over Google's icon service for every picture.
 */

const TOP = ["google.com", "microsoft.com", "amazon.com", "apple.com", "meta.com", "nvidia.com", "ibm.com", "oracle.com", "samsung.com", "adobe.com", "visa.com", "phonepe.com"]

/** Programs that come back every year (flagship.ts) */
const FLAGSHIP = [
  "adityabirla.com", "amazon.jobs", "daad.de", "devfolio.co", "flipkart.com", "goldmansachs.com", "ias.ac.in", "icpc.global",
  "imaginecup.microsoft.com", "jpmorganchase.com", "linuxfoundation.org", "mitacs.ca", "mlh.io", "reliancefoundation.org",
  "summerofcode.withgoogle.com", "tcs.com",
]

/** Known in the browser too. Listings from the server already carry the address of their logo (companies.ts). */
const OWN = new Set([...TOP, ...FLAGSHIP])

export const TOP_LOGOS = [...OWN]
export const ownLogo = (domain: string) => `/logos/${domain}.png`

/** Google knows these only by their full address */
const WWW = new Set(["tcs.com", "nutanix.com", "hcltech.com", "mckinsey.com", "synopsys.com", "statestreet.com"])

/** The same icon, straight from Google */
export const iconFrom = (domain: string) => `https://www.google.com/s2/favicons?domain=${WWW.has(domain) ? `www.${domain}` : domain}&sz=128`

/** Google knows no icon for these and would send a grey globe: their initial says more, and is there at once */
const NO_ICON = new Set(["sih.gov.in", "scholarships.gov.in", "outreachy.org"])

export function logoFor(domain: string) {
  if (NO_ICON.has(domain)) return ""
  return OWN.has(domain) ? ownLogo(domain) : iconFrom(domain)
}

/** Job portals and link shorteners: their own logo says nothing about who is hiring */
const NOT_THE_COMPANY = /(^|\.)(bit\.ly|lnkd\.in|tinyurl\.com|forms\.gle|rb\.gy|cutt\.ly|t\.ly|shorturl\.at|goo\.gl|is\.gd|ow\.ly|binary\.so|elip\.cc|docs\.google\.com|google\.com|linkedin\.com|naukri\.com|indeed\.com|glassdoor\.[a-z.]+|foundit\.in|wellfound\.com|internshala\.com|instahyre\.com|hirist\.[a-z.]+|cutshort\.io|myworkdayjobs\.com|myworkdaysite\.com|workday\.com|eightfold\.ai|lever\.co|greenhouse\.io|ashbyhq\.com|smartrecruiters\.com|keka\.com|darwinbox\.[a-z]+|zohorecruit\.[a-z]+|zoho\.[a-z]+|freshteam\.com|workable\.com|recruitee\.com|breezy\.hr|bamboohr\.com|icims\.com|taleo\.net|oraclecloud\.com|successfactors\.[a-z]+|jobvite\.com|phenompeople\.com|avature\.net|teamtailor\.com|notion\.(so|site)|airtable\.com|typeform\.com|tally\.so|youtube\.com|instagram\.com|unstop\.com|devpost\.com|devfolio\.co)$/i

/** The company's website behind the address of a page, or nothing when the page belongs to a job portal */
export function companyDomain(url?: string | null): string | undefined {
  if (!url) return undefined
  try {
    const host = new URL(/^https?:/.test(url) ? url : `https://${url}`).hostname.toLowerCase().replace(/^www\./, "")
    if (NOT_THE_COMPANY.test(host) || !/\.[a-z]{2,}$/.test(host)) return undefined
    if (host === "atoz.amazon") return "amazon.com"
    const parts = host.split(".")
    const long = parts.length > 2 && parts.at(-1)!.length === 2 && /^(co|com|org|net|gov|ac|edu|nic)$/.test(parts.at(-2)!)
    return parts.slice(long ? -3 : -2).join(".")
  } catch {
    return undefined
  }
}

/** Listings saved earlier carry Google's address: the same logo from here */
export function nearLogo(src: string) {
  const domain = src.match(/^https:\/\/www\.google\.com\/s2\/favicons\?domain=([a-z0-9.-]+)&/)?.[1]
  return domain && OWN.has(domain) ? logoFor(domain) : src
}

const kept: HTMLImageElement[] = []
/**
 * Gets the logos at the top of Opportunities ready while nothing else is going on, so they are there when it opens.
 * Two at a time: a page you open meanwhile must not have to wait behind them.
 */
export function readyTopLogos() {
  if (kept.length) return
  const queue = [...TOP, ...FLAGSHIP]
  const next = async () => {
    for (let d = queue.shift(); d; d = queue.shift()) {
      const img = new Image()
      kept.push(img) // the browser keeps it drawn as long as someone holds it
      img.fetchPriority = "low"
      img.src = logoFor(d)
      // One that does not answer must not hold up the others
      await Promise.race([img.decode().catch(() => {}), new Promise(r => setTimeout(r, 1500))])
    }
  }
  void next()
  void next()
}
