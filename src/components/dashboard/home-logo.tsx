'use client'

import Link from "next/link"
import Image from "next/image"
import { isPlainClick, openMainFeed } from "@/lib/nav/main-feed"
import { scrollToFeedTop } from "@/lib/utils/scroll"

/** The logo in the phone top bar: back to the main feed, or up to its top. */
export function HomeLogo() {
  return (
    <Link
      href="/dashboard"
      aria-label="Trackr home"
      className="justify-self-center"
      onClick={e => {
        if (!isPlainClick(e)) return
        e.preventDefault()
        if (!openMainFeed()) scrollToFeedTop()
      }}
    >
      <Image src="/logo-160.webp" alt="" width={30} height={30} priority />
    </Link>
  )
}
