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

const OWN = new Set([
  ...TOP,
  ...FLAGSHIP,
  // Companies in the live listings
  "accenture.com", "atlassian.com", "aws.amazon.com", "cisco.com", "cred.club", "deloitte.com", "deshaw.com", "fampay.in",
  "gevernova.com", "groww.in", "infosys.com", "intel.com", "jpmorgan.com", "juspay.in", "linkedin.com", "meesho.com",
  "myntra.com", "paytm.com", "qualcomm.com", "razorpay.com", "salesforce.com", "swiggy.com", "uber.com", "unstop.com",
  "walmart.com", "wayfair.com", "wipro.com", "zeptonow.com", "zomato.com",
])

export const OWN_LOGOS = [...OWN]
export const isOwnLogo = (domain: string) => OWN.has(domain)

/** The same icon, straight from Google */
export const iconFrom = (domain: string) => `https://www.google.com/s2/favicons?domain=${domain === "tcs.com" ? "www.tcs.com" : domain}&sz=128`

/** Google knows no icon for these and would send a grey globe: their initial says more, and is there at once */
const NO_ICON = new Set(["sih.gov.in", "scholarships.gov.in", "outreachy.org"])

export function logoFor(domain: string) {
  if (NO_ICON.has(domain)) return ""
  return OWN.has(domain) ? `/logos/${domain}.png` : iconFrom(domain)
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
