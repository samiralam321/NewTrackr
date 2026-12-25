'use client'

import { useEffect, useRef, useState } from "react"
import type { AuthenticatedUserSession } from "@/lib/auth/get-user-profile"
import { isPhoneLayout } from "@/lib/layout-width"
import { showToast } from "@/lib/toast"

type Part = typeof import("./screens").Screens
let loading: Promise<Part> | null = null
const load = () => (loading ??= import("./screens").then(m => m.Screens, err => { loading = null; throw err }))

/** What the screens listen to. The post box of phones is part of the page and hears "compose" itself. */
const ASKS = ["trackr:quote", "trackr:edit-post", "trackr:comments", "trackr:repost-activity", "trackr:hidden-people", "trackr:tracky", "open-post-modal", "trackr:compose", "badge-earned"]

/**
 * The comments, the post box of computers, Tracky's chat and the other screens that open on top. They are always in the
 * page so that a tap only slides them in, but opening the app doesn't wait for them: they come in the first quiet
 * moment. Something tapped before that is remembered and opens as soon as they are there.
 */
export function LaterScreens({ user, profile }: AuthenticatedUserSession) {
  const [Screens, setScreens] = useState<Part | null>(null)
  const asked = useRef<CustomEvent | null>(null)

  useEffect(() => {
    if (Screens) {
      const e = asked.current
      asked.current = null
      if (!e) return
      const t = setTimeout(() => window.dispatchEvent(new CustomEvent(e.type, { detail: e.detail })), 0)
      return () => clearTimeout(t)
    }
    let gone = false
    const get = () => load().then(part => { if (!gone) setScreens(() => part) })
    const onAsk = (e: Event) => {
      if (e.type === "trackr:compose" && isPhoneLayout()) return
      asked.current = e as CustomEvent
      get().catch(() => { asked.current = null; showToast({ text: "That didn't open. Check your connection and try again.", tone: "error" }) })
    }
    for (const n of ASKS) window.addEventListener(n, onAsk)
    const quietly = () => { get().catch(() => {}) }
    let idle = 0
    const t = setTimeout(() => { if ("requestIdleCallback" in window) idle = requestIdleCallback(quietly, { timeout: 1500 }); else quietly() }, 250)
    window.addEventListener("online", quietly)
    return () => {
      gone = true
      clearTimeout(t)
      if (idle) cancelIdleCallback(idle)
      for (const n of ASKS) window.removeEventListener(n, onAsk)
      window.removeEventListener("online", quietly)
    }
  }, [Screens])

  return Screens ? <Screens user={user} profile={profile} /> : null
}
