'use client'

import Link from "next/link"
import { useRouter } from "next/navigation"
import { goBack } from "@/lib/nav/back"
import { isPlainClick } from "@/lib/nav/main-feed"

/** The arrow of a page that was opened from another one: back to there, or to `href` when nothing is behind it */
export function BackLink({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  const router = useRouter()
  return (
    <Link href={href} aria-label="Back" className={className} onClick={e => { if (isPlainClick(e)) { e.preventDefault(); goBack(router, href) } }}>
      {children}
    </Link>
  )
}
