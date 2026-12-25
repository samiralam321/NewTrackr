import { ownLogo } from "./logos"

/**
 * Whose logo belongs to a name. Listings write only "Philips" or "JPMorgan Chase & Co."; the logo comes from the
 * company's own website. A name that is not here is looked up from the job page itself (live/links.ts).
 */

const SITES: Record<string, string> = {
  google: "google.com", "google cloud": "cloud.google.com", youtube: "youtube.com", microsoft: "microsoft.com", github: "github.com", amazon: "amazon.com",
  aws: "aws.amazon.com", "amazon web services": "aws.amazon.com", apple: "apple.com", meta: "meta.com", netflix: "netflix.com", nvidia: "nvidia.com",
  ibm: "ibm.com", oracle: "oracle.com", samsung: "samsung.com", adobe: "adobe.com", visa: "visa.com", mastercard: "mastercard.com", paypal: "paypal.com",
  phonepe: "phonepe.com", flipkart: "flipkart.com", atlassian: "atlassian.com", salesforce: "salesforce.com", intel: "intel.com", amd: "amd.com",
  cisco: "cisco.com", uber: "uber.com", ola: "olacabs.com", zomato: "zomato.com", swiggy: "swiggy.com", blinkit: "blinkit.com", razorpay: "razorpay.com",
  cred: "cred.club", paytm: "paytm.com", deloitte: "deloitte.com", accenture: "accenture.com", infosys: "infosys.com", tcs: "tcs.com",
  "tata consultancy services": "tcs.com", tata: "tata.com", wipro: "wipro.com", hcl: "hcltech.com", hcltech: "hcltech.com", "tech mahindra": "techmahindra.com",
  ltimindtree: "ltimindtree.com", cognizant: "cognizant.com", capgemini: "capgemini.com", persistent: "persistent.com", "persistent systems": "persistent.com",
  goldman: "goldmansachs.com", "goldman sachs": "goldmansachs.com", "jp morgan": "jpmorganchase.com", jpmorgan: "jpmorganchase.com",
  jpmorganchase: "jpmorganchase.com", "jpmorgan chase": "jpmorganchase.com", "jp morgan chase": "jpmorganchase.com", "morgan stanley": "morganstanley.com",
  "bank of america": "bankofamerica.com", citi: "citi.com", citibank: "citi.com", citigroup: "citi.com", "wells fargo": "wellsfargo.com", barclays: "barclays.com",
  hsbc: "hsbc.com", "deutsche bank": "db.com", ubs: "ubs.com", "american express": "americanexpress.com", blackrock: "blackrock.com", "blackrock inc": "blackrock.com",
  fidelity: "fidelity.com", "fidelity investments": "fidelity.com", "state street": "statestreet.com", nomura: "nomura.com", "bny mellon": "bny.com", bny: "bny.com",
  "de shaw": "deshaw.com", "tower research": "tower-research.com", "tower research capital": "tower-research.com", optiver: "optiver.com",
  graviton: "gravitontrading.com", quadeye: "quadeye.com", "jane street": "janestreet.com", worldquant: "worldquant.com",
  walmart: "walmart.com", "walmart global tech": "walmart.com", target: "target.com", tesco: "tesco.com", wayfair: "wayfair.com", ebay: "ebay.com",
  qualcomm: "qualcomm.com", broadcom: "broadcom.com", micron: "micron.com", "texas instruments": "ti.com", nxp: "nxp.com", arm: "arm.com", synopsys: "synopsys.com",
  cadence: "cadence.com", mediatek: "mediatek.com", "western digital": "westerndigital.com", sandisk: "sandisk.com", dell: "dell.com",
  "dell technologies": "dell.com", hp: "hp.com", hpe: "hpe.com", "hewlett packard enterprise": "hpe.com", lenovo: "lenovo.com",
  linkedin: "linkedin.com", servicenow: "servicenow.com", sap: "sap.com", "sap labs": "sap.com", workday: "workday.com", intuit: "intuit.com",
  autodesk: "autodesk.com", vmware: "vmware.com", snowflake: "snowflake.com", databricks: "databricks.com", mongodb: "mongodb.com", stripe: "stripe.com",
  mathworks: "mathworks.com", siemens: "siemens.com", "siemens healthineers": "siemens-healthineers.com", bosch: "bosch.com", honeywell: "honeywell.com",
  philips: "philips.com", harman: "harman.com", ericsson: "ericsson.com", nokia: "nokia.com", abb: "abb.com", "schneider electric": "se.com", ge: "ge.com",
  "ge vernova": "gevernova.com", "ge healthcare": "gehealthcare.com", "ge aerospace": "geaerospace.com", thales: "thalesgroup.com", airbus: "airbus.com",
  boeing: "boeing.com", "rolls royce": "rolls-royce.com", "mercedes benz": "mercedes-benz.com", volvo: "volvogroup.com", caterpillar: "caterpillar.com",
  "john deere": "deere.com", iqvia: "iqvia.com", optum: "optum.com", "unitedhealth group": "unitedhealthgroup.com", novartis: "novartis.com", pfizer: "pfizer.com",
  astrazeneca: "astrazeneca.com", sanofi: "sanofi.com", ey: "ey.com", "ernst young": "ey.com", kpmg: "kpmg.com", pwc: "pwc.com", mckinsey: "mckinsey.com",
  bcg: "bcg.com", bain: "bain.com", zs: "zs.com", "zs associates": "zs.com", mckesson: "mckesson.com", thoughtworks: "thoughtworks.com", epam: "epam.com",
  nagarro: "nagarro.com", publicis: "publicissapient.com", "publicis sapient": "publicissapient.com", fractal: "fractal.ai", "fractal analytics": "fractal.ai",
  "mu sigma": "mu-sigma.com", zoho: "zoho.com", freshworks: "freshworks.com", postman: "postman.com", browserstack: "browserstack.com",
  hackerrank: "hackerrank.com", hackerearth: "hackerearth.com", geeksforgeeks: "geeksforgeeks.org", unstop: "unstop.com", naukri: "naukri.com",
  "naukri campus": "naukri.com", internshala: "internshala.com", acciojob: "acciojob.com", scaler: "scaler.com", devfolio: "devfolio.co",
  fam: "fampay.in", fampay: "fampay.in", juspay: "juspay.in", zepto: "zeptonow.com", groww: "groww.in", zerodha: "zerodha.com", upstox: "upstox.com",
  meesho: "meesho.com", myntra: "myntra.com", nykaa: "nykaa.com", lenskart: "lenskart.com", delhivery: "delhivery.com", dream11: "dream11.com",
  sharechat: "sharechat.com", inmobi: "inmobi.com", makemytrip: "makemytrip.com", oyo: "oyorooms.com", "urban company": "urbancompany.com", jio: "jio.com",
  "reliance jio": "jio.com", reliance: "ril.com", airtel: "airtel.in", "hdfc bank": "hdfcbank.com", "icici bank": "icicibank.com", "axis bank": "axisbank.com",
  sprinklr: "sprinklr.com", sprinto: "sprinto.com", rubrik: "rubrik.com", nutanix: "nutanix.com", zscaler: "zscaler.com", "palo alto networks": "paloaltonetworks.com",
  cloudflare: "cloudflare.com", crowdstrike: "crowdstrike.com", expedia: "expedia.com", "booking com": "booking.com", agoda: "agoda.com", airbnb: "airbnb.com",
  openai: "openai.com", anthropic: "anthropic.com", sarvam: "sarvam.ai", "sarvam ai": "sarvam.ai", "convin ai": "convin.ai", convin: "convin.ai",
  "clo virtual fashion": "clovirtualfashion.com", domyn: "domyn.com", "matrice ai": "matrice.ai", weekday: "weekday.works", weekdayworks: "weekday.works",
  amgen: "amgen.com", labcorp: "labcorp.com", tracelink: "tracelink.com", proofpoint: "proofpoint.com", "electronic arts": "ea.com", ea: "ea.com",
  "zebra technologies": "zebra.com", zebra: "zebra.com", flywire: "flywire.com", nasdaq: "nasdaq.com", truefoundry: "truefoundry.com", "hevo data": "hevodata.com",
  kodo: "kodo.com", temple: "temple.com", coaldev: "coaldev.com", maplecare: "maplecare.ai", rapidclaims: "rapidclaims.ai", isro: "isro.gov.in", drdo: "drdo.gov.in", gitlab: "gitlab.com", codechef: "codechef.com",
  codeforces: "codeforces.com", leetcode: "leetcode.com",
  flex: "flex.com", flextronics: "flex.com", oaknorth: "oaknorth.co.uk", "vistance networks": "vistancenetworks.com", teleperformance: "tp.com", genpact: "genpact.com", exl: "exlservice.com",
  mphasis: "mphasis.com", coforge: "coforge.com", virtusa: "virtusa.com", ust: "ust.com", birlasoft: "birlasoft.com", "standard chartered": "sc.com", "ntt data": "nttdata.com", dxc: "dxc.com",
  kyndryl: "kyndryl.com", unisys: "unisys.com", "syneos health": "syneoshealth.com", gsk: "gsk.com", unilever: "unilever.com", "hindustan unilever": "unilever.com", nestle: "nestle.com", pepsico: "pepsico.com",
  "procter gamble": "pg.com", "p g": "pg.com", ajio: "ajio.com", "tata motors": "tatamotors.com", mahindra: "mahindra.com", "mahindra mahindra": "mahindra.com", "l t": "larsentoubro.com", "larsen toubro": "larsentoubro.com",
  vodafone: "vodafone.com", "bajaj finserv": "bajajfinserv.in", maersk: "maersk.com", fedex: "fedex.com", ups: "ups.com", shell: "shell.com", schlumberger: "slb.com", slb: "slb.com", "thomson reuters": "thomsonreuters.com",
  "s p global": "spglobal.com", moodys: "moodys.com", factset: "factset.com", "northern trust": "northerntrust.com", medtronic: "medtronic.com", stryker: "stryker.com", "eli lilly": "lilly.com", ecolab: "ecolab.com",
  emerson: "emerson.com", cummins: "cummins.com", hitachi: "hitachi.com", panasonic: "panasonic.com", sony: "sony.com", lg: "lg.com", xiaomi: "mi.com", pharmeasy: "pharmeasy.in", practo: "practo.com", upgrad: "upgrad.com",
  "physics wallah": "pw.live", physicswallah: "pw.live", unacademy: "unacademy.com", byjus: "byjus.com", tide: "tide.co", wise: "wise.com", revolut: "revolut.com", highlevel: "gohighlevel.com", turing: "turing.com",
  globallogic: "globallogic.com", "tata elxsi": "tataelxsi.com", "ather energy": "atherenergy.com", natwest: "natwest.com", "bnp paribas": "bnpparibas.com", "r1 rcm": "r1rcm.com", gartner: "gartner.com",
  nielseniq: "nielseniq.com", kantar: "kantar.com", lowes: "lowes.com", ikea: "ikea.com", "h m": "hm.com", decathlon: "decathlon.com",
}

/** Names that are also the start of other companies' names: only the full name counts */
const FULL_NAME_ONLY = new Set(["apple", "meta", "visa", "target", "ola", "arm", "ge", "hp", "citi", "fam", "fidelity", "reliance", "workday", "cadence", "intel", "jio", "tata", "zs", "bain", "abb", "ey", "scaler", "weekday", "publicis", "convin", "graviton", "ea", "zebra", "kodo", "temple", "flex", "tide", "wise", "turing", "shell", "ust", "exl", "lg", "ups", "mahindra", "emerson", "l t", "p g", "h m"])
/** What a company adds to its name */
const EXTRA = /\b(india|pvt|private|ltd|limited|llp|inc|corp|corporation|co|company|technologies|technology|group|labs|solutions|services|software|global|careers?)\b/g

const plain = (name: string) => name.toLowerCase().replace(/&/g, " ").replace(/['’.]/g, "").replace(/[^a-z0-9]+/g, " ").trim()

/** The website of a company by its name, when it is known for sure */
export function siteOf(name: string): string | undefined {
  const key = plain(name)
  if (!key) return undefined
  const short = key.replace(EXTRA, " ").replace(/\s+/g, " ").trim()
  const known = SITES[key] || SITES[short]
  if (known) return known
  // "DRDO – INMAS, Delhi", "Amazon University Talent Acquisition"
  const words = short.split(" ")
  for (let n = Math.min(3, words.length - 1); n > 0; n--) {
    const start = words.slice(0, n).join(" ")
    if (SITES[start] && !FULL_NAME_ONLY.has(start)) return SITES[start]
  }
  return undefined
}

/** How a company writes itself, for the ones that get posted in every spelling */
const SPELLING: Record<string, string> = { paypal: "PayPal", iqvia: "IQVIA", ibm: "IBM", aws: "AWS", ey: "EY", harman: "HARMAN", jpmorgan: "JPMorganChase", linkedin: "LinkedIn", phonepe: "PhonePe", mongodb: "MongoDB", blackrock: "BlackRock", "rolls royce": "Rolls-Royce", hackerrank: "HackerRank", weekdayworks: "Weekday", tata: "Tata", proofpoint: "Proofpoint", truefoundry: "TrueFoundry" }
export const spelled = (name: string) => SPELLING[plain(name)] ?? name

/** The logo of a company by its name */
export function companyLogo(name: string): string | undefined {
  const site = siteOf(name)
  return site && ownLogo(site)
}

/** Where Google has no icon, or one of 16 pixels: the company's own picture. Each of these was looked at. */
const github = (name: string) => `https://github.com/${name}.png?size=128`
export const LOGO_FROM: Record<string, string> = {
  "olacabs.com": github("olacabs"), "harman.com": github("HarmanInternational"), "optum.com": github("optum"), "dream11.com": github("dream11"),
  "paloaltonetworks.com": github("PaloAltoNetworks"), "isro.gov.in": github("isro"), "github.com": github("github"), "salesforce.com": github("salesforce"),
  "oracle.com": github("oracle"), "intel.com": github("intel"), "amd.com": github("amd"), "cisco.com": github("cisco"), "paytm.com": github("paytm"),
  "americanexpress.com": github("americanexpress"), "deshaw.com": github("deshaw"), "janestreet.com": github("janestreet"), "ebay.com": github("eBay"),
  "qualcomm.com": github("qualcomm"), "cadence.com": github("cadence"), "hp.com": github("HPInc"), "lenovo.com": github("lenovo"), "workday.com": github("workday"),
  "autodesk.com": github("autodesk"), "se.com": github("schneider-electric"), "boeing.com": github("boeing"), "deere.com": github("JohnDeere"),
  "zs.com": github("zs"), "meesho.com": github("meesho"), "amgen.com": github("amgen"),
  "vodafone.com": github("vodafone"), "ups.com": github("UPS-API"), "lowes.com": github("lowes"), "tatamotors.com": github("tatamotors"),
  "atherenergy.com": github("atherenergy"), "larsentoubro.com": github("larsentoubro"), "factset.com": github("factset"),
  "iqvia.com": "https://www.iqvia.com/Content/Shotgun/img/favicon/apple-icon-precomposed.png?v=4",
  "ltimindtree.com": "https://www.ltm.com/refresh-images/icons/LTM_favicon.png",
  "gravitontrading.com": "https://www.gravitontrading.com/assets/images/favicon.png",
  "drdo.gov.in": "https://www.drdo.gov.in/drdo/sites/default/files/inline-images/logo_0.png",
}

export const COMPANY_DOMAINS = [...new Set(Object.values(SITES))]
