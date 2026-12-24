'use client'

import { StreakFlame } from "@/components/ui/streak-flame"
import { layoutWidth, subscribeLayoutWidth } from "@/lib/layout-width"
import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { createPortal } from "react-dom"
import Image from "next/image"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { BottomSheet } from "@/components/ui/smooth-sheet"
import { Loader2 } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { turnOffPush } from "@/lib/push/client"
import { clearTrackrClientCaches } from "@/lib/cache/client-cache"
import { dayEndsAt, getCurrentStreak } from "@/lib/utils/streak"

export interface LogoutModalProps {
  isOpen: boolean
  onClose: () => void
  onConfirm?: () => Promise<void> | void
  /** The signed-in user's profile, for the name and streak line (optional). */
  profile?: { full_name?: string | null; consistency_score?: number | null; last_post_date?: string | null } | null
}

const subscribeNoop = () => () => {}

/**
 * Log out confirmation, X pattern: one clear question, one primary action, one way back.
 * Phones get a bottom sheet (swipe down to dismiss); wider screens a centred card.
 */
export function LogoutCard({ isOpen, onClose, onConfirm, profile }: LogoutModalProps) {
  const [phase, setPhase] = useState<"ask" | "leaving">("ask")
  const cancelRef = useRef<HTMLButtonElement>(null)
  const reduceMotion = useReducedMotion()
  const mounted = useSyncExternalStore(subscribeNoop, () => true, () => false)
  const isPhone = useSyncExternalStore(subscribeLayoutWidth, () => layoutWidth() < 640, () => false)

  const leaving = phase === "leaving"
  const close = () => { if (!leaving) onClose() }

  // Lock the page behind, focus Cancel (the safe choice), Escape closes
  useEffect(() => {
    if (!isOpen) return
    const original = document.body.style.overflow
    document.body.style.overflow = "hidden"
    const focus = requestAnimationFrame(() => cancelRef.current?.focus())
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close() }
    window.addEventListener("keydown", onKey)
    return () => {
      document.body.style.overflow = original
      cancelAnimationFrame(focus)
      window.removeEventListener("keydown", onKey)
    }
    // close only reads current state; re-subscribing per render is unnecessary
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen])

  const handleLogout = async () => {
    setPhase("leaving")
    // Let the goodbye state show for a beat before the page changes
    const minDelay = new Promise(r => setTimeout(r, reduceMotion ? 0 : 650))
    try {
      if (onConfirm) {
        await Promise.all([onConfirm(), minDelay])
      } else {
        clearTrackrClientCaches()
        try {
          localStorage.removeItem("trackr_opp_bookmarks")
          localStorage.removeItem("trackr_user_reposts")
        } catch {}
        await turnOffPush() // needs the account that is about to be signed out
        await Promise.all([
          fetch("/api/auth/signout", { method: "POST" }).catch(() => {}),
          createClient().auth.signOut(),
          minDelay,
        ])
        window.location.href = "/"
      }
    } catch (err) {
      console.error("Logout failed:", err)
      window.location.href = "/"
    }
  }


  const firstName = profile?.full_name?.split(" ")[0]
  const streak = profile ? getCurrentStreak(profile.consistency_score ?? null, profile.last_post_date ?? null) : 0

  if (!mounted) return null

  const cardMotion = reduceMotion
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
    : { initial: { opacity: 0, scale: 0.94, y: 10 }, animate: { opacity: 1, scale: 1, y: 0 }, exit: { opacity: 0, scale: 0.96, y: 6 } }

  // The inside of the card, shared by the phone sheet and the desktop card
  const body = (
    <>
            {/* Mascot: waves goodbye, then hops off when you confirm */}
            <motion.div
              className="mx-auto w-[72px] h-[108px] -mt-2 origin-bottom"
              animate={
                reduceMotion ? undefined
                  : leaving ? { y: [0, -10, 140], rotate: [0, -6, 8], opacity: [1, 1, 0] }
                  : { rotate: [0, -9, 7, -9, 0] }
              }
              transition={
                leaving ? { duration: 0.6, ease: [0.4, 0, 0.2, 1] }
                  : { duration: 1.1, delay: 0.25, ease: "easeInOut" }
              }
            >
              <Image src="/logo.webp" alt="" width={72} height={108} priority className="w-full h-full object-contain select-none pointer-events-none" draggable={false} />
            </motion.div>

            <AnimatePresence mode="wait" initial={false}>
              {leaving ? (
                <motion.div key="bye" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }}>
                  <h2 id="logout-title" className="mt-4 text-[22px] leading-7 font-extrabold tracking-[-0.01em] text-[#0f1419] dark:text-[#e7e9ea]">
                    See you soon{firstName ? `, ${firstName}` : ""}
                  </h2>
                  <p id="logout-desc" className="mt-2 text-[15px] leading-5 text-[#536471] dark:text-[#71767b]">Logging you out…</p>
                  <div className="mt-7 h-[100px] grid place-items-center" aria-live="polite">
                    <Loader2 className="w-6 h-6 animate-spin text-violet-600" aria-label="Logging out" />
                  </div>
                </motion.div>
              ) : (
                <motion.div key="ask" exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.15 }}>
                  <h2 id="logout-title" className="mt-4 text-[22px] leading-7 font-extrabold tracking-[-0.01em] text-[#0f1419] dark:text-[#e7e9ea]">
                    Log out of Trackr?
                  </h2>
                  <p id="logout-desc" className="mt-2 text-[15px] leading-5 text-[#536471] dark:text-[#71767b]">
                    {streak > 0
                      ? <>Your <span className="inline-flex items-center gap-1 align-[-2px] font-semibold text-[#0f1419] dark:text-[#e7e9ea]"><StreakFlame days={streak} className="h-4 w-4" />{streak}-day streak</span> is saved. Log back in and post before {dayEndsAt()} to keep it going.</>
                      : "You can log back in any time. Your posts and progress stay saved."}
                  </p>
                  <div className="mt-7 flex flex-col gap-3">
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="h-[50px] sm:h-11 rounded-full bg-[#0f1419] dark:bg-[#eff3f4] text-white dark:text-[#0f1419] text-[16px] sm:text-[15px] font-bold hover:bg-[#272c30] dark:hover:bg-[#d7dbdc] active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-violet-600"
                    >
                      Log out
                    </button>
                    <button
                      ref={cancelRef}
                      type="button"
                      onClick={close}
                      className="h-[50px] sm:h-11 rounded-full border border-[#cfd9de] dark:border-[#536471] text-[16px] sm:text-[15px] font-bold text-[#0f1419] dark:text-[#e7e9ea] hover:bg-[#0f1419]/[0.04] dark:hover:bg-white/[0.06] active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-600"
                    >
                      Cancel
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
    </>
  )

  if (isPhone) {
    // Phone: GPU-smooth bottom sheet (see components/ui/smooth-sheet.tsx)
    return (
      <BottomSheet open={isOpen} onClose={close} label="Log out" zIndex={9999}>
        <div
          role="alertdialog"
          aria-labelledby="logout-title"
          aria-describedby="logout-desc"
          className="px-6 pt-3 pb-6 text-center"
        >
          {body}
        </div>
      </BottomSheet>
    )
  }

  return createPortal(
    <AnimatePresence onExitComplete={() => setPhase("ask")}>
      {isOpen && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="logout-title"
          aria-describedby="logout-desc"
        >
          <motion.div
            className="absolute inset-0 bg-[#0f1419]/45 dark:bg-[#5b7083]/35"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={close}
          />

          <motion.div
            {...cardMotion}
            transition={{ type: "spring", stiffness: 520, damping: 34 }}
            className="relative w-[340px] bg-white dark:bg-[#16181c] rounded-[20px] px-8 pt-8 pb-8 shadow-[0_20px_60px_rgba(15,20,25,0.25)] text-center"
          >
            {body}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  )
}
