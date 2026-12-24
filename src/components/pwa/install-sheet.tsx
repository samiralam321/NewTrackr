'use client'

import { useEffect, useRef } from "react"
import { Calendar, Camera, Clock, Download, Images, Map as MapIcon, MoreVertical, Music, NotebookPen, Share, SquarePlus, Check, type LucideIcon } from "lucide-react"
import { Berry } from "@/components/profile/profile-banners"
import { BottomSheet } from "@/components/ui/smooth-sheet"

export type InstallView = "offer" | "steps" | "done"

// The home screen around Trackr: column, row, icon, name
const APPS: [number, number, LucideIcon, string][] = [
  [-1, -1, Camera, "Camera"], [1, -1, Images, "Photos"],
  [-1, 0, Music, "Music"], [1, 0, MapIcon, "Maps"],
  [-2, 0, Clock, "Clock"], [2, 0, Clock, "Clock"],
  [-1, 1, Calendar, "Calendar"], [0, 1, NotebookPen, "Notes"], [1, 1, Clock, "Clock"],
]

function Scene({ happy }: { happy: boolean }) {
  return (
    <div aria-hidden="true" className="ins-scene relative h-[212px] overflow-hidden select-none">
      {APPS.map(([c, r, Icon, name]) => (
        <div
          key={`${c}${r}`}
          className="ins-app absolute left-1/2 top-[56px] -ml-[38px] w-[76px]"
          style={{ marginLeft: -38 + c * 112, marginTop: r * 114, "--nx": `${c * 7}px`, "--ny": `${r * 7}px` } as React.CSSProperties}
        >
          <div className="w-[76px] h-[76px] rounded-[20px] bg-white/35 flex items-center justify-center"><Icon className="w-8 h-8 text-white" strokeWidth={1.8} /></div>
          <p className="mt-1.5 text-center text-[13px] leading-4 font-medium text-white [text-shadow:0_1px_3px_rgba(20,30,70,0.6)]">{name}</p>
        </div>
      ))}
      <div className="absolute left-1/2 top-[56px] -ml-[38px] w-[76px]">
        <div className="relative w-[76px] h-[76px]">
          <span className="ins-ring absolute inset-0 rounded-[20px] border-[3px] border-white" />
          <span className="ins-tile absolute inset-0 rounded-[20px] shadow-[0_8px_20px_rgba(20,14,60,0.4)]" />
          <svg key={happy ? "happy" : "drop"} viewBox="-48 -70 96 124" className={`bn-root ins-berry absolute left-[11px] top-[2px] w-[54px] overflow-visible ${happy ? "is-happy" : ""}`}>
            <Berry uid="install" x={0} y={0} look body={["#DDD6FE", "#9F7AF5", "#6D3FD4"]} />
          </svg>
        </div>
        <p className="ins-name mt-1.5 text-center text-[13px] leading-4 font-semibold text-white [text-shadow:0_1px_3px_rgba(20,30,70,0.6)]">Trackr</p>
      </div>
      <span className="absolute left-1/2 top-2.5 -ml-5 w-10 h-1 rounded-full bg-white/80 md:hidden" />
    </div>
  )
}

const STEPS: Record<"ios" | "android" | "computer", [LucideIcon, string, string][]> = {
  ios: [[Share, "Tap Share", "In your browser's toolbar"], [SquarePlus, "Tap Add to Home Screen", "Scroll down a little to find it"], [Check, "Tap Add", "The berry shows up on your home screen"]],
  android: [[MoreVertical, "Open the browser menu", "The three dots, usually at the top right"], [SquarePlus, "Tap Add to Home screen", "Or Install app, if you see that"], [Check, "Tap Install", "The berry shows up on your home screen"]],
  computer: [[MoreVertical, "Open the browser menu", "In Chrome or Edge, the dots at the top right"], [Download, "Choose Install Trackr", "In Chrome it's under Cast, save and share"], [Check, "Click Install", "The berry shows up among your apps"]],
}

const PRIMARY = "h-[52px] w-full rounded-full bg-violet-600 hover:bg-violet-700 active:scale-[0.98] text-white text-[17px] font-bold inline-flex items-center justify-center gap-2 transition-[transform,background-color] cursor-pointer disabled:opacity-70"
const QUIET = "h-11 w-full mt-1 rounded-full text-[15px] font-semibold text-[#536471] dark:text-[#8b98a5] hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"

/** The offer to put Trackr on the home screen: a sheet on phones, a small card in the corner on computers. */
export default function InstallSheet({ open, phone, mobile, view, ios, ready, busy, onInstall, onClose }: {
  open: boolean
  /** The narrow layout: a sheet instead of a card */
  phone: boolean
  /** A phone or a tablet, whatever its width */
  mobile: boolean
  view: InstallView; ios: boolean
  /** The browser can install it right away */
  ready: boolean
  busy: boolean; onInstall: () => void; onClose: () => void
}) {
  const seen = useRef(view)
  const title = useRef<HTMLHeadingElement>(null)
  // The next words are read out
  useEffect(() => { if (view !== seen.current) { seen.current = view; title.current?.focus({ preventScroll: true }) } }, [view])

  const steps = STEPS[ios ? "ios" : mobile ? "android" : "computer"]
  const heading = view === "done" ? "It's on its way" : view === "steps" ? `Three ${mobile ? "taps" : "clicks"} and it's there` : `Trackr belongs on your ${mobile ? "home screen" : "computer"}`
  const body = (
    <>
      <Scene happy={view === "done"} />
      <div key={view} className="ins-text ins-view px-6 pt-5 pb-3">
        <h2 ref={title} tabIndex={-1} className="text-[26px] leading-[30px] font-extrabold tracking-[-0.025em] text-balance text-[#0f1419] dark:text-[#e7e9ea] outline-none">{heading}</h2>
        {view === "steps" ? (
          <ol className="mt-4 mb-5 space-y-4">
            {steps.map(([Icon, what, where]) => (
              <li key={what} className="flex items-center gap-4">
                <Icon aria-hidden="true" className="w-6 h-6 shrink-0 text-violet-600 dark:text-violet-400" />
                <div>
                  <p className="text-[16px] leading-5 font-bold text-[#0f1419] dark:text-[#e7e9ea]">{what}</p>
                  <p className="text-[14px] leading-5 text-[#536471] dark:text-[#8b98a5]">{where}</p>
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-2 mb-5 text-[16px] leading-[23px] text-[#536471] dark:text-[#8b98a5]">
            {view === "done"
              ? `Look for the berry ${mobile ? "on your home screen" : "among your apps"}.`
              : mobile ? "Open it with one tap, full screen like your other apps. It's free." : "It opens in its own window, without the browser around it. It's free."}
          </p>
        )}
        {view === "offer" || (view === "steps" && ready) ? (
          <>
            <button type="button" onClick={onInstall} disabled={busy} className={PRIMARY}>
              {!ios && <Download aria-hidden="true" className="w-5 h-5" />}
              {ios ? "Show me how" : busy ? "One moment" : "Install Trackr"}
            </button>
            <button type="button" onClick={onClose} className={QUIET}>Not now</button>
          </>
        ) : (
          <button type="button" onClick={onClose} className={PRIMARY}>{view === "done" ? "Done" : "Got it"}</button>
        )}
      </div>
    </>
  )

  if (phone) return (
    <BottomSheet open={open} onClose={onClose} label="Install Trackr" zIndex={300} className="ins-sheet overflow-hidden">{body}</BottomSheet>
  )
  return open ? (
    <aside aria-label="Install Trackr" className="ins-card fixed bottom-6 right-6 z-[90] w-[360px] overflow-hidden rounded-[20px] bg-white dark:bg-[#16181c] shadow-[0_12px_48px_rgba(15,20,25,0.24)]">{body}</aside>
  ) : null
}
