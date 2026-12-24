'use client'

import { useEffect } from "react"
import { openPage } from "@/lib/overlay-history"
import { useViewer } from "@/components/layout/viewer-context"
import { checkPush } from "@/lib/push/client"

/** What the signed-in app does once everything is on the screen, and where a tapped notification leads */
export function AfterOpen() {
  const uid = useViewer()?.id
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type !== "OPEN" || typeof e.data.url !== "string" || !/^\/(?!\/)/.test(e.data.url)) return
      e.ports[0]?.postMessage("ok")
      openPage(e.data.url)
    }
    navigator.serviceWorker.addEventListener("message", onMessage)
    navigator.serviceWorker.startMessages?.()
    return () => navigator.serviceWorker.removeEventListener("message", onMessage)
  }, [])
  useEffect(() => {
    if (!uid) return
    const t = setTimeout(() => {
      void checkPush(uid)
      // This device's key for private messages, so that others can write to you encrypted before you open Messages
      void import("@/lib/secret-chat").then(m => m.startSecretChat(uid)).catch(() => {})
    }, 3500)
    return () => clearTimeout(t)
  }, [uid])
  return null
}
