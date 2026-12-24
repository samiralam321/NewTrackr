'use client'

import { useState } from "react"
import { BellRing, Loader2, Settings, X } from "lucide-react"
import { BottomSheet } from "@/components/ui/smooth-sheet"
import { turnOffPush, turnOnPush, usePush } from "@/lib/push/client"
import { showToast } from "@/lib/toast"

const INK = "text-[#0f1419] dark:text-[#e7e9ea]"
const MUTED = "text-[#536471] dark:text-[#8b98a5]"
const CLOSED = "trackr_push_card_closed"

function useSwitch(uid: string | null) {
  const [busy, setBusy] = useState(false)
  const on = async () => {
    if (busy || !uid) return
    setBusy(true)
    const r = await turnOnPush(uid).catch(() => "failed" as const)
    setBusy(false)
    if (r === "on") showToast({ text: "Notifications are on", over: true })
    else if (r === "failed" || r === "missing") showToast({ text: "Couldn't turn on notifications. Please try again later.", tone: "error", over: true })
  }
  const off = async () => {
    if (busy) return
    setBusy(true)
    await turnOffPush()
    setBusy(false)
  }
  return { busy, on, off }
}

/** Offered once, above the list. Closed means closed: the gear in the header stays. */
export function PhoneCard({ uid }: { uid: string | null }) {
  const push = usePush()
  const { busy, on } = useSwitch(uid)
  const [closed, setClosed] = useState(() => { try { return !!localStorage.getItem(CLOSED) } catch { return true } })
  if (closed || !uid || push !== "off") return null
  const close = () => { try { localStorage.setItem(CLOSED, "1") } catch {} setClosed(true) }
  return (
    <div className="relative flex items-start gap-3 border-b border-[#eff3f4] dark:border-[#2f3336] py-4 pl-4 pr-12">
      <BellRing className="mt-0.5 h-6 w-6 shrink-0 text-violet-600 dark:text-violet-400" aria-hidden="true" />
      <div className="min-w-0">
        <p className={`text-[15px] font-bold leading-5 ${INK}`}>Hear about it when Trackr is closed</p>
        <p className={`mt-0.5 text-[14px] leading-[19px] ${MUTED}`}>Likes, comments, new followers and messages.</p>
        <button type="button" onClick={on} className="mt-2.5 grid h-9 min-w-[92px] cursor-pointer place-items-center rounded-full bg-violet-600 px-4 text-[14px] font-bold text-white hover:bg-violet-700">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-label="Turning on" /> : "Turn on"}
        </button>
      </div>
      <button type="button" onClick={close} aria-label="Close" className={`absolute right-1.5 top-2 grid h-11 w-11 cursor-pointer place-items-center rounded-full ${MUTED} hover:bg-black/5 dark:hover:bg-white/10`}><X className="h-4 w-4" /></button>
    </div>
  )
}

/** The gear in the header and the switch behind it */
export function PhoneSettings({ uid }: { uid: string | null }) {
  const push = usePush()
  const { busy, on, off } = useSwitch(uid)
  const [open, setOpen] = useState(false)
  if (!uid || push === "asking" || push === "missing" || push === "unsupported") return null
  const isOn = push === "on"
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label="Notification settings" title="Notification settings" className={`-mr-2 grid h-10 w-10 cursor-pointer place-items-center rounded-full ${INK} hover:bg-black/[0.05] dark:hover:bg-white/[0.08]`}><Settings className="h-5 w-5" /></button>
      <BottomSheet open={open} onClose={() => setOpen(false)} label="Notification settings" zIndex={215} className="sheet-card md:w-[420px] md:mx-auto md:bottom-auto md:top-[18vh] md:rounded-[20px]">
        <div className="px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-2 md:pt-5">
          <div className="flex items-center gap-4">
            <div className="min-w-0 flex-1">
              <h2 id="push-label" className={`text-[17px] font-bold leading-6 ${INK}`}>Notifications on this device</h2>
              <p className={`mt-0.5 text-[14px] leading-[19px] ${MUTED}`}>Likes, comments, replies, new followers and messages.</p>
            </div>
            {(isOn || push === "off") && (
              <button type="button" role="switch" aria-checked={isOn} aria-labelledby="push-label" aria-busy={busy} onClick={isOn ? off : on} className="grid h-11 w-14 shrink-0 cursor-pointer place-items-center">
                <span className={`relative block h-[31px] w-[51px] rounded-full transition-colors duration-200 ${isOn ? "bg-violet-600" : "bg-[#cfd9de] dark:bg-[#3e4347]"} ${busy ? "opacity-60" : ""}`}>
                  <span className={`absolute left-[2px] top-[2px] h-[27px] w-[27px] rounded-full bg-white shadow-sm transition-transform duration-200 ${isOn ? "translate-x-5" : ""}`} />
                </span>
              </button>
            )}
          </div>
          {push === "blocked" && <p className={`mt-4 text-[14px] leading-5 ${INK}`}>Your browser blocks notifications from Trackr. Open the site settings (the icon next to the address, or App info on your phone) and allow Notifications.</p>}
          {push === "install" && <p className={`mt-4 text-[14px] leading-5 ${INK}`}>On iPhone this works from the Home Screen: tap Share in Safari, then &ldquo;Add to Home Screen&rdquo;, and open Trackr from there.</p>}
        </div>
      </BottomSheet>
    </>
  )
}
