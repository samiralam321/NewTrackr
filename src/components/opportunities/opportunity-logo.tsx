'use client'

import { useState } from "react"

interface OpportunityLogoProps {
  /** The organiser's own logo from the source listing */
  src?: string | null
  /** Organiser's website or listing URL, used for the site icon fallback */
  url?: string | null
  alt: string
  category?: string
  className?: string
  size?: 'sm' | 'md' | 'lg'
}

function siteIcon(url?: string | null): string | null {
  if (!url) return null
  try {
    const host = new URL(url).hostname.replace(/^www\./, "")
    // A link shortener's icon says nothing about who is hiring: show the monogram instead
    if (/^(bit\.ly|lnkd\.in|tinyurl\.com|forms\.gle|rb\.gy|cutt\.ly|t\.ly|shorturl\.at|goo\.gl|is\.gd|ow\.ly)$/i.test(host)) return null
    return `https://www.google.com/s2/favicons?domain=${host}&sz=128`
  } catch {
    return null
  }
}

const TINTS = [
  "bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300",
  "bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300",
  "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
  "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
]

/**
 * Real organiser logo: the listing's own image, then the organiser site's
 * icon, then a quiet monogram. Never a drawn imitation of a brand.
 */
export function OpportunityLogo({ src, url, alt, className = "", size = 'md' }: OpportunityLogoProps) {
  const candidates = [src, siteIcon(url)].filter((c, i, a): c is string => !!c && a.indexOf(c) === i)
  const [attempt, setAttempt] = useState(0)
  const current = candidates[attempt]

  const box = {
    sm: "w-8 h-8 rounded-lg",
    md: "w-10 h-10 rounded-xl",
    lg: "w-12 h-12 rounded-2xl",
  }[size]

  if (current) {
    return (
      <div className={`${box} shrink-0 overflow-hidden bg-white ring-1 ring-black/[0.06] dark:ring-white/10 flex items-center justify-center ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- logos come from many external hosts */}
        <img
          src={current}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setAttempt(a => a + 1)}
          className="w-full h-full object-contain"
        />
      </div>
    )
  }

  const initial = alt.trim().charAt(0).toUpperCase() || "O"
  const tint = TINTS[Math.abs([...alt].reduce((n, ch) => n + ch.charCodeAt(0), 0)) % TINTS.length]
  return (
    <div aria-hidden="true" className={`${box} shrink-0 ${tint} font-bold flex items-center justify-center text-sm select-none ${className}`}>
      {initial}
    </div>
  )
}
