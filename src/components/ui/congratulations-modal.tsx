"use client"

import { useCallback, useEffect, useState } from "react"
import { lazyPart } from "@/lib/lazy-part"
import type { Won } from "./tick-card"

const TickCard = lazyPart<{ won: Won | null; close: () => void }>(
  () => import("./tick-card").then(m => m.TickCard),
  p => !!p.won,
  p => p.close(),
)

/** Shown once, at the moment a post completes the days for a tick ('badge-earned', sent by lib/utils/streak) */
export function CongratulationsModal() {
  const [won, setWon] = useState<Won | null>(null)
  const close = useCallback(() => setWon(null), [])

  useEffect(() => {
    let timer = 0
    const onEarned = (e: Event) => {
      const d = (e as CustomEvent).detail
      // The composer is still sliding away
      if (d) timer = window.setTimeout(() => setWon(d), 450)
    }
    window.addEventListener("badge-earned", onEarned)
    return () => { clearTimeout(timer); window.removeEventListener("badge-earned", onEarned) }
  }, [])

  return <TickCard won={won} close={close} />
}
