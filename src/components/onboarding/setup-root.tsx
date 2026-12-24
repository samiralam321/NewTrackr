'use client'

/**
 * Mounted once in the app layout. The setup itself is only downloaded for someone who gets to see it.
 */

import { useEffect, useState, type ComponentType } from "react"
import { useViewer } from "@/components/layout/viewer-context"
import { beginSetup, closeSetup, isUntouched, useSetup } from "@/lib/onboarding"

export function SetupRoot() {
  const viewer = useViewer()
  const { stage, setup } = useSetup()
  const [Flow, setFlow] = useState<ComponentType | null>(null)
  const needed = stage !== "off"

  useEffect(() => { void beginSetup(viewer) }, [viewer])
  useEffect(() => {
    if (!needed || Flow) return
    let alive = true
    import("@/components/onboarding/setup-flow").then(
      m => { if (alive) setFlow(() => m.SetupFlow) },
      () => closeSetup(), // no connection: the app is simply there, and the setup is offered again next time
    )
    return () => { alive = false }
  }, [needed, Flow])

  // Someone new sees the welcome, not a flash of the feed first. It gives up by itself if the welcome never comes.
  const greet = !setup && ((viewer?.onboarding as { status?: string } | undefined)?.status === "new" || isUntouched(viewer))
  return (
    <>
      {(greet || (stage === "welcome" && !Flow)) && <div aria-hidden="true" className="setup-cover fixed inset-0 z-[1190] setup-stage" />}
      {Flow && <Flow />}
    </>
  )
}
