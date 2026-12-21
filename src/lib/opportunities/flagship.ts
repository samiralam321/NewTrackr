import type { OpportunityCategory } from "./types"

/**
 * Flagship programs from top companies, foundations and institutions that
 * recur every year. Exact dates change each cycle, so each entry carries the
 * months its applications usually open and links to the official page; the UI
 * never shows a made-up deadline for these.
 */
export type FlagshipProgram = {
  id: string
  name: string
  org: string
  /** Organisation's own domain, used for its real logo */
  domain: string
  category: OpportunityCategory
  /** What it is, in a few words */
  kind: string
  summary: string
  who: string
  url: string
  /** Months (1-12) when applications usually open; empty means rolling */
  opens: number[]
}

export const FLAGSHIP_PROGRAMS: FlagshipProgram[] = [
  // ------------------------------------------------------------ Internships
  {
    id: "google-step",
    name: "STEP Internship",
    org: "Google",
    domain: "google.com",
    category: "Internships",
    kind: "Paid internship",
    summary: "Google's internship for first and second year students, pairing you with engineers on a real project.",
    who: "1st and 2nd year undergraduates in CS or related fields",
    url: "https://buildyourfuture.withgoogle.com/programs/step",
    opens: [9, 10],
  },
  {
    id: "microsoft-intern",
    name: "Software Engineering Internship",
    org: "Microsoft",
    domain: "microsoft.com",
    category: "Internships",
    kind: "Paid internship",
    summary: "Summer internships across Microsoft's India development centres, often leading to full-time offers.",
    who: "Pre-final year engineering students",
    url: "https://careers.microsoft.com/v2/global/en/students",
    opens: [7, 8, 9],
  },
  {
    id: "amazon-sde-intern",
    name: "SDE Internship",
    org: "Amazon",
    domain: "amazon.jobs",
    category: "Internships",
    kind: "Paid internship",
    summary: "Software development internships at Amazon India, posted on Amazon Jobs and through campus drives.",
    who: "Pre-final and final year students",
    url: "https://www.amazon.jobs/en/teams/internships-for-students",
    opens: [],
  },
  {
    id: "goldman-summer-analyst",
    name: "Engineering Summer Analyst",
    org: "Goldman Sachs",
    domain: "goldmansachs.com",
    category: "Internships",
    kind: "Paid internship",
    summary: "A summer internship in Goldman Sachs Engineering in Bengaluru and Hyderabad.",
    who: "Pre-final year students",
    url: "https://www.goldmansachs.com/careers/students/programs-and-internships",
    opens: [7, 8, 9],
  },
  {
    id: "mitacs-globalink",
    name: "Globalink Research Internship",
    org: "Mitacs",
    domain: "mitacs.ca",
    category: "Internships",
    kind: "Funded research internship",
    summary: "A 12-week funded research internship at a Canadian university. Travel and living costs are covered.",
    who: "Undergraduates in their 2nd year or later",
    url: "https://www.mitacs.ca/our-programs/globalink-research-internship-students/",
    opens: [6, 7, 8, 9],
  },
  {
    id: "daad-wise",
    name: "WISE Research Internship",
    org: "DAAD",
    domain: "daad.de",
    category: "Internships",
    kind: "Funded research internship",
    summary: "Working Internships in Science and Engineering: a funded summer research stay at a German university or institute.",
    who: "Pre-final year B.Tech/BE and integrated M.Sc students in India",
    url: "https://www.daad.in/en/",
    opens: [10, 11],
  },
  {
    id: "ias-srfp",
    name: "Summer Research Fellowship",
    org: "Indian Academy of Sciences",
    domain: "ias.ac.in",
    category: "Internships",
    kind: "Research fellowship",
    summary: "Eight weeks of summer research with a scientist at an Indian institute, run by IAS, INSA and NASI.",
    who: "Undergraduate and master's students in science and engineering",
    url: "https://www.ias.ac.in/Fellowships/Summer_Research_Fellowship_Programme/",
    opens: [11, 12],
  },

  // ------------------------------------------------------------ Open source and programs
  {
    id: "gsoc",
    name: "Google Summer of Code",
    org: "Google",
    domain: "summerofcode.withgoogle.com",
    category: "Student Programs",
    kind: "Paid open source",
    summary: "Spend the summer contributing to an open source organisation with a mentor. Contributors receive a stipend.",
    who: "Students and new open source contributors, 18+",
    url: "https://summerofcode.withgoogle.com",
    opens: [3, 4],
  },
  {
    id: "lfx-mentorship",
    name: "LFX Mentorship",
    org: "Linux Foundation",
    domain: "linuxfoundation.org",
    category: "Student Programs",
    kind: "Paid open source",
    summary: "Paid mentorships on Linux Foundation and CNCF projects such as Kubernetes. Three terms a year.",
    who: "Students and early-career developers",
    url: "https://mentorship.linuxfoundation.org",
    opens: [2, 5, 8],
  },
  {
    id: "outreachy",
    name: "Outreachy Internship",
    org: "Outreachy",
    domain: "outreachy.org",
    category: "Student Programs",
    kind: "Paid open source",
    summary: "Paid, remote open source internships for people underrepresented in tech. Two cohorts a year.",
    who: "People facing under-representation or discrimination in tech",
    url: "https://www.outreachy.org",
    opens: [1, 2, 8, 9],
  },
  {
    id: "mlh-fellowship",
    name: "MLH Fellowship",
    org: "Major League Hacking",
    domain: "mlh.io",
    category: "Student Programs",
    kind: "Remote fellowship",
    summary: "A remote program where you build or contribute to real projects in a small pod with a mentor.",
    who: "Students and recent graduates",
    url: "https://fellowship.mlh.com",
    opens: [],
  },
  {
    id: "mlsa",
    name: "Microsoft Learn Student Ambassadors",
    org: "Microsoft",
    domain: "microsoft.com",
    category: "Student Programs",
    kind: "Community program",
    summary: "Lead tech events on your campus with Microsoft's backing and get Azure credits and certification vouchers.",
    who: "Students at an accredited college, 16+",
    url: "https://mvp.microsoft.com/studentambassadors",
    opens: [],
  },

  // ------------------------------------------------------------ Hackathons
  {
    id: "sih",
    name: "Smart India Hackathon",
    org: "Government of India",
    domain: "sih.gov.in",
    category: "Hackathons",
    kind: "National hackathon",
    summary: "India's largest hackathon: solve problem statements from ministries and industry. Teams enter through their college.",
    who: "Teams of 6 from AICTE and UGC colleges",
    url: "https://sih.gov.in",
    opens: [8, 9],
  },
  {
    id: "flipkart-grid",
    name: "Flipkart GRiD",
    org: "Flipkart",
    domain: "flipkart.com",
    category: "Hackathons",
    kind: "Engineering challenge",
    summary: "Flipkart's flagship engineering campus challenge, with pre-placement interview and internship opportunities for top teams.",
    who: "Engineering students in India",
    url: "https://unstop.com/hackathons?search=flipkart%20grid",
    opens: [6, 7],
  },
  {
    id: "imagine-cup",
    name: "Imagine Cup",
    org: "Microsoft",
    domain: "imaginecup.microsoft.com",
    category: "Hackathons",
    kind: "Global startup competition",
    summary: "Build an AI startup idea and compete globally for prizes and mentorship.",
    who: "Student founders, 16+",
    url: "https://imaginecup.microsoft.com",
    opens: [9, 10, 11, 12, 1],
  },
  {
    id: "jpmc-code-for-good",
    name: "Code for Good",
    org: "JPMorgan Chase",
    domain: "jpmorganchase.com",
    category: "Hackathons",
    kind: "Hiring hackathon",
    summary: "A hackathon building software for non-profits. Strong performers are considered for JPMorgan internships.",
    who: "Pre-final year students",
    url: "https://www.jpmorganchase.com/careers/explore-opportunities/programs/tfsg-hackathons",
    opens: [6, 7, 8],
  },
  {
    id: "ethindia",
    name: "ETHIndia",
    org: "Devfolio",
    domain: "devfolio.co",
    category: "Hackathons",
    kind: "In-person hackathon",
    summary: "Asia's largest Ethereum hackathon, held in Bengaluru. Applications are reviewed and travel help is available.",
    who: "Developers and students",
    url: "https://ethindia.co",
    opens: [9, 10, 11],
  },
  {
    id: "mlh-season",
    name: "MLH Season Hackathons",
    org: "Major League Hacking",
    domain: "mlh.io",
    category: "Hackathons",
    kind: "Hackathon calendar",
    summary: "The official calendar of student hackathons that meet MLH's quality bar, online and in person.",
    who: "Students",
    url: "https://www.mlh.com",
    opens: [],
  },

  // ------------------------------------------------------------ Contests
  {
    id: "icpc",
    name: "ICPC Asia Regionals",
    org: "ICPC",
    domain: "icpc.global",
    category: "Coding Competitions",
    kind: "Team contest",
    summary: "The world's most prestigious university programming contest. Indian regionals lead to the World Finals.",
    who: "Teams of 3 university students",
    url: "https://icpc.global",
    opens: [8, 9, 10],
  },
  {
    id: "meta-hacker-cup",
    name: "Hacker Cup",
    org: "Meta",
    domain: "meta.com",
    category: "Coding Competitions",
    kind: "Global contest",
    summary: "Meta's annual worldwide programming competition, with rounds from qualification to finals.",
    who: "Anyone 18+",
    url: "https://www.facebook.com/codingcompetitions/hacker-cup",
    opens: [7, 8, 9],
  },
  {
    id: "tcs-codevita",
    name: "CodeVita",
    org: "TCS",
    domain: "tcs.com",
    category: "Coding Competitions",
    kind: "Global contest",
    summary: "TCS's global coding contest. Top performers get interview opportunities at TCS.",
    who: "Engineering and science students",
    url: "https://codevita.tcsapps.com",
    opens: [6, 7, 8],
  },

  // ------------------------------------------------------------ Scholarships
  {
    id: "nsp",
    name: "National Scholarship Portal",
    org: "Government of India",
    domain: "scholarships.gov.in",
    category: "Scholarships",
    kind: "Government scholarships",
    summary: "One place to apply for central and state scholarships, including AICTE Pragati and Saksham.",
    who: "Indian students, by scheme",
    url: "https://scholarships.gov.in",
    opens: [7, 8, 9, 10],
  },
  {
    id: "reliance-ug",
    name: "Reliance Foundation Undergraduate Scholarships",
    org: "Reliance Foundation",
    domain: "reliancefoundation.org",
    category: "Scholarships",
    kind: "Merit-cum-means scholarship",
    summary: "Support for first year undergraduates across India, selected on an aptitude test and family income.",
    who: "First year undergraduates in India",
    url: "https://www.scholarships.reliancefoundation.org",
    opens: [9, 10, 11],
  },
  {
    id: "aditya-birla",
    name: "Aditya Birla Scholarship",
    org: "Aditya Birla Group",
    domain: "adityabirla.com",
    category: "Scholarships",
    kind: "Merit scholarship",
    summary: "A scholarship for first year students at top engineering, management and law institutes.",
    who: "First year students at participating institutes",
    url: "https://www.adityabirlascholars.net",
    opens: [7, 8],
  },
]

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

export type WindowStatus = { label: string; open: boolean; rolling: boolean; monthsAway: number }

/** Where a program's usual application window is relative to today. */
export function windowStatus(p: FlagshipProgram, now = new Date()): WindowStatus {
  if (p.opens.length === 0) return { label: "Applications open year-round", open: true, rolling: true, monthsAway: 0 }
  const month = now.getMonth() + 1
  if (p.opens.includes(month)) return { label: "Usually open around now", open: true, rolling: false, monthsAway: 0 }
  const away = Math.min(...p.opens.map(m => (m - month + 12) % 12))
  const next = ((month - 1 + away) % 12)
  return { label: `Usually opens in ${MONTHS[next]}`, open: false, rolling: false, monthsAway: away }
}

export function logoFor(domain: string) {
  return `https://www.google.com/s2/favicons?domain=${domain}&sz=128`
}
