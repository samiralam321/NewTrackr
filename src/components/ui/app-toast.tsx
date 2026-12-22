'use client'

import { useEffect, useState } from "react"
import Link from "next/link"
import { AlertCircle, Check, Repeat2 } from "lucide-react"
import type { Toast } from "@/lib/toast"

const SHOW_MS = 4500

/** Mounted once in the app layout; see lib/toast.ts */
export function AppToast() {
  const [toast, setToast] = useState<(Toast & { key: number }) | null>(null)

  useEffect(() => {
    let n = 0
    const onToast = (e: Event) => setToast({ ...(e as CustomEvent<Toast>).detail, key: ++n })
    window.addEventListener("trackr:toast", onToast)
    return () => window.removeEventListener("trackr:toast", onToast)
  }, [])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), SHOW_MS)
    return () => clearTimeout(t)
  }, [toast])

  if (!toast) return null
  const { action, tone = "done" } = toast
  const button = "h-8 px-3.5 rounded-full bg-white/15 dark:bg-black/10 hover:bg-white/25 dark:hover:bg-black/15 flex items-center font-bold cursor-pointer active:scale-95 transition"
  return (
    <div className={`fixed inset-x-0 flex justify-center pointer-events-none ${toast?.over ? "top-[calc(4rem+env(safe-area-inset-top,0px))] z-[10050] px-4" : "bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:bottom-8 z-[95] pl-4 pr-[5.25rem] md:px-4"}`}>
      <div
        key={toast.key}
        role={tone === "error" ? "alert" : "status"}
        style={{ animationDuration: `${SHOW_MS}ms` }}
        className={`posted-pill pointer-events-auto flex items-center gap-2.5 min-h-11 py-1.5 max-w-full ${tone === "plain" ? "pl-4" : "pl-2.5"} ${action ? "pr-1.5" : "pr-4"} rounded-full bg-[#0f1419] dark:bg-[#e7e9ea] text-white dark:text-[#0f1419] text-[14px] font-semibold shadow-lg`}
      >
        {tone !== "plain" && (
          <span className={`w-6 h-6 shrink-0 rounded-full text-white flex items-center justify-center ${tone === "error" ? "bg-[#f4212e]" : tone === "repost" ? "bg-[#00ba7c]" : "bg-violet-600"}`}>
            {tone === "error" ? <AlertCircle className="w-4 h-4" /> : tone === "repost" ? <Repeat2 className="w-3.5 h-3.5" strokeWidth={2.6} /> : <Check className="w-3.5 h-3.5" strokeWidth={3} />}
          </span>
        )}
        <span>{toast.text}</span>
        {action && (action.href
          ? <Link href={action.href} onClick={() => setToast(null)} className={button}>{action.label}</Link>
          : <button type="button" onClick={() => { setToast(null); action.onClick?.() }} className={button}>{action.label}</button>)}
      </div>
    </div>
  )
}
