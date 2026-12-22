'use client'

/**
 * "Top companies hiring students": the big names students ask about most, each linking to the company's
 * own student / careers page (internships, new-grad roles, jobs). No made-up deadlines: openings change
 * all year, so the official page is always the source.
 */

import { ArrowUpRight } from "lucide-react"
import { logoFor } from "@/lib/opportunities/flagship"
import { OpportunityLogo } from "./opportunity-logo"

type Company = {
  id: string
  name: string
  domain: string
  /** What students usually apply for there */
  tagline: string
  /** Official student / university page */
  url: string
  /** Official job search */
  jobsUrl?: string
  tint: string
}

export const TOP_COMPANIES: Company[] = [
  { id: "google", name: "Google", domain: "google.com", tagline: "STEP, SWE intern, new grad", url: "https://www.google.com/about/careers/applications/students/", jobsUrl: "https://www.google.com/about/careers/applications/jobs/results/?target_level=INTERN_AND_APPRENTICE", tint: "from-[#e8f0fe] to-white dark:from-[#0d1b33]" },
  { id: "microsoft", name: "Microsoft", domain: "microsoft.com", tagline: "Explore, SWE intern, new grad", url: "https://careers.microsoft.com/v2/global/en/students-and-graduates.html", jobsUrl: "https://jobs.careers.microsoft.com/global/en/search?et=Internship", tint: "from-[#e6f4ea] to-white dark:from-[#0b2416]" },
  { id: "amazon", name: "Amazon", domain: "amazon.com", tagline: "SDE intern, new grad SDE", url: "https://www.amazon.jobs/content/en/career-programs/university", jobsUrl: "https://www.amazon.jobs/en/teams/internships-for-students", tint: "from-[#fff3e0] to-white dark:from-[#2b1a05]" },
  { id: "apple", name: "Apple", domain: "apple.com", tagline: "Internships, grad roles", url: "https://www.apple.com/careers/in/students.html", tint: "from-[#f2f2f7] to-white dark:from-[#1c1c1e]" },
  { id: "meta", name: "Meta", domain: "meta.com", tagline: "SWE intern, university grad", url: "https://www.metacareers.com/careerprograms/students", tint: "from-[#e7f0ff] to-white dark:from-[#0b1730]" },
  { id: "nvidia", name: "NVIDIA", domain: "nvidia.com", tagline: "AI, GPU and systems interns", url: "https://www.nvidia.com/en-us/about-nvidia/careers/university-recruiting/", tint: "from-[#eef8dc] to-white dark:from-[#16240a]" },
  { id: "ibm", name: "IBM", domain: "ibm.com", tagline: "Software, research, consulting", url: "https://www.ibm.com/careers/internships", tint: "from-[#e5effe] to-white dark:from-[#0a1830]" },
  { id: "oracle", name: "Oracle", domain: "oracle.com", tagline: "Intern, graduate programs", url: "https://www.oracle.com/careers/students-grads/", tint: "from-[#fde8e7] to-white dark:from-[#2b0f0d]" },
  { id: "samsung", name: "Samsung", domain: "samsung.com", tagline: "R&D India, PRISM, SWE", url: "https://research.samsung.com/careers", tint: "from-[#e8ecfb] to-white dark:from-[#0d1430]" },
  { id: "adobe", name: "Adobe", domain: "adobe.com", tagline: "Intern, university hires", url: "https://careers.adobe.com/us/en/university", tint: "from-[#fde8e8] to-white dark:from-[#2b0c0c]" },
  { id: "visa", name: "Visa", domain: "visa.com", tagline: "Intern, early careers", url: "https://corporate.visa.com/en/jobs/university.html", tint: "from-[#e8eaf9] to-white dark:from-[#0f1233]" },
  { id: "phonepe", name: "PhonePe", domain: "phonepe.com", tagline: "SDE intern, fresher roles", url: "https://www.phonepe.com/careers/", jobsUrl: "https://www.phonepe.com/careers/job-openings/", tint: "from-[#f1e8fd] to-white dark:from-[#1d0d33]" },
]

function matches(c: Company, q: string) {
  const hay = `${c.name} ${c.tagline} internship job intern fresher new grad`.toLowerCase()
  return q.toLowerCase().split(/\s+/).filter(Boolean).every(w => hay.includes(w))
}

export function TopCompanies({ query = "" }: { query?: string }) {
  const list = query ? TOP_COMPANIES.filter(c => matches(c, query)) : TOP_COMPANIES
  if (list.length === 0) return null

  return (
    <section aria-labelledby="top-companies-heading" className="border-b border-[#eff3f4] dark:border-[#2f3336] pb-4">
      <div className="px-4 pt-1 pb-3 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h3 id="top-companies-heading" className="text-[17px] font-extrabold text-[#0f1419] dark:text-[#e7e9ea]">
            Top companies hiring students
          </h3>
          <p className="text-[13.5px] text-[#536471] dark:text-[#71767b]">Internships and new-grad jobs, straight from each company&rsquo;s careers page.</p>
        </div>
        <span className="hidden sm:inline shrink-0 text-[12.5px] font-semibold text-[#536471] dark:text-[#71767b] tabular-nums">{list.length} companies</span>
      </div>

      <ul className="flex gap-3 overflow-x-auto overscroll-x-contain no-scrollbar snap-x snap-mandatory scroll-px-4 px-4 pb-1">
        {list.map(c => (
          <li key={c.id} className="snap-start shrink-0 w-[168px]">
            <div className={`group relative h-full rounded-2xl border border-[#eff3f4] dark:border-[#2f3336] bg-gradient-to-b ${c.tint} dark:to-black p-3.5 transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_28px_-14px_rgba(15,20,25,0.35)]`}>
              <a href={c.url} target="_blank" rel="noopener noreferrer" className="absolute inset-0 rounded-2xl" aria-label={`${c.name} student careers (opens the official page)`} />
              <div className="flex items-center justify-between">
                <span className="grid place-items-center w-11 h-11 rounded-xl bg-white dark:bg-[#16181c] shadow-[0_2px_8px_rgba(15,20,25,0.08)] border border-black/[0.04] dark:border-white/[0.06]">
                  <OpportunityLogo src={logoFor(c.domain)} alt={c.name} size="sm" />
                </span>
                <ArrowUpRight className="w-[18px] h-[18px] text-[#536471] group-hover:text-violet-600 transition-colors" aria-hidden="true" />
              </div>
              <p className="mt-3 text-[16px] font-extrabold leading-5 text-[#0f1419] dark:text-[#e7e9ea] truncate">{c.name}</p>
              <p className="mt-0.5 text-[12.5px] leading-4 text-[#536471] dark:text-[#71767b] line-clamp-2 min-h-8">{c.tagline}</p>
              <div className="relative mt-3 flex gap-1.5 pointer-events-none">
                <a
                  href={c.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pointer-events-auto h-7 px-2.5 inline-flex items-center rounded-full bg-[#0f1419] dark:bg-white text-white dark:text-black text-[12px] font-bold"
                >
                  Internships
                </a>
                <a
                  href={c.jobsUrl || c.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pointer-events-auto h-7 px-2.5 inline-flex items-center rounded-full border border-[#cfd9de] dark:border-[#536471] text-[#0f1419] dark:text-[#e7e9ea] text-[12px] font-bold bg-white/70 dark:bg-black/40"
                >
                  Jobs
                </a>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
