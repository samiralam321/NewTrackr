'use client'

import { useCallback, useEffect, useState } from "react"
import dynamic from "next/dynamic"
import { AppearanceSheet } from "@/components/settings/appearance-sheet"
import { ContactCreatorDialog } from "@/components/layout/contact-creator-dialog"
import { useViewer } from "@/components/layout/viewer-context"
import { isPhoneLayout } from "@/lib/layout-width"
import type { Run } from "@/lib/guide/topics"
import { openPage } from "@/lib/overlay-history"

const load = () => import("@/components/guide/guide-chat")
const GuideChat = dynamic(load, { ssr: false })

/** Listens for "ask Tracky" from anywhere (lib/guide/open.ts). His chat is fetched in a quiet moment and stays. */
export function GuideRoot() {
  const profile = useViewer()
  const [used, setUsed] = useState(false)
  const [open, setOpen] = useState(false)
  const [phone, setPhone] = useState(true)
  const [asked, setAsked] = useState<{ id: string; n: number } | null>(null)
  const [sheet, setSheet] = useState<"display" | "contact" | null>(null)

  useEffect(() => {
    let n = 0
    const onAsk = (e: Event) => {
      const id = (e as CustomEvent<string | undefined>).detail
      setPhone(isPhoneLayout())
      if (id) setAsked({ id, n: ++n })
      setUsed(true)
      setOpen(o => (id ? true : !o))
    }
    window.addEventListener("trackr:tracky", onAsk)
    const t = setTimeout(() => { load().catch(() => {}) }, 7000)
    return () => { window.removeEventListener("trackr:tracky", onAsk); clearTimeout(t) }
  }, [])

  const close = useCallback(() => setOpen(false), [])
  const run = useCallback((what: { href?: string; run?: Run }) => {
    // On a computer the chat stays next to the page he leads to
    if (phone) setOpen(false)
    if (what.href) {
      const feed = what.href.match(/^\/dashboard\?feed=([a-z-]+)$/)?.[1]
      if (feed && window.location.pathname === "/dashboard") window.dispatchEvent(new CustomEvent("switch-feed-tab", { detail: feed }))
      else openPage(what.href)
    } else if (what.run === "compose") window.dispatchEvent(new CustomEvent("trackr:compose"))
    else if (what.run === "install") window.dispatchEvent(new Event("trackr:install"))
    else if (what.run) setSheet(what.run)
  }, [phone])

  return (
    <>
      {used && <GuideChat open={open} phone={phone} asked={asked} onClose={close} onRun={run} />}
      <AppearanceSheet open={sheet === "display"} onClose={() => setSheet(null)} isPhone={phone} />
      <ContactCreatorDialog open={sheet === "contact"} onClose={() => setSheet(null)} defaultName={profile?.full_name || ""} />
    </>
  )
}
