'use client'

import { layoutWidth, subscribeLayoutWidth } from "@/lib/layout-width"
import { useEffect, useState, useSyncExternalStore } from "react"
import { BottomSheet } from "@/components/ui/smooth-sheet"
import { MoreVertical, Share2, Moon, Sun, HelpCircle, LogOut, ShieldCheck, UserRoundPen, UserX } from "lucide-react"
import { useTheme } from "@/components/theme-provider"
import { createClient } from "@/lib/supabase/client"
import { clearTrackrClientCaches } from "@/lib/cache/client-cache"
import { turnOffPush } from "@/lib/push/client"
import { openHiddenPeople } from "@/lib/post-actions"
import { useRouter } from "next/navigation"
import { openSetup, useSetup } from "@/lib/onboarding"
import { LogoutModal } from "@/components/auth/logout-modal"
import dynamic from "next/dynamic"
import { linkCardIsOld, saveLinkCard } from "@/lib/share-card/link-card"
import { profilePath, type CardProfile } from "@/lib/share-card/profile"
import { getBadgeLevel } from "@/lib/utils/streak"
import { SupportSheet } from "@/components/profile/support-sheet"

const loadShare = () => import("@/components/profile/share-screen").then(m => m.ShareScreen)
const ShareScreen = dynamic(loadShare, { ssr: false })

export function ProfileMenu({ profile, posts, followers }: { profile: CardProfile; posts: number; followers: number }) {
  const [isSheetOpen, setIsSheetOpen] = useState(false)
  const [isConfirmOpen, setIsConfirmOpen] = useState(false)
  const [isHelpOpen, setIsHelpOpen] = useState(false)
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  
  
  const router = useRouter()
  const { setup } = useSetup()
  const { theme, setTheme } = useTheme()
  const isDark = theme === 'dark'
  const [isShareOpen, setIsShareOpen] = useState(false)
  const isPhone = useSyncExternalStore(
    subscribeLayoutWidth,
    () => layoutWidth() < 768,
    () => false
  )

  // The share screen's code is fetched while the menu is read, once the menu has finished sliding in
  useEffect(() => {
    if (!isSheetOpen) return
    const t = setTimeout(() => { import("@/components/profile/share-screen").then(m => m.loadCard()).catch(() => {}) }, 400)
    return () => clearTimeout(t)
  }, [isSheetOpen])

  // Escape closes; the page behind does not scroll while the phone sheet is up
  useEffect(() => {
    if (!isSheetOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setIsSheetOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isSheetOpen])
  const supabase = createClient()

  const [isReviewer, setIsReviewer] = useState(false)
  useEffect(() => {
    let live = true
    createClient().rpc('is_moderator').then(({ data }) => { if (live) setIsReviewer(data === true) })
    return () => { live = false }
  }, [])

  const handleLogout = async () => {
    setIsLoggingOut(true)
    await turnOffPush() // needs the account that is about to be signed out
    clearTrackrClientCaches()
    try {
      await fetch('/api/auth/signout', { method: 'POST' }).catch(() => {})
    } catch {}
    await supabase.auth.signOut()
    window.location.href = '/'
  }

  // The link's preview picture follows changes to the profile, on this device and only for people who shared before
  useEffect(() => {
    if (isShareOpen || !linkCardIsOld(profile)) return
    const t = setTimeout(async () => {
      try {
        const [{ makeArt }, { makeView }] = await Promise.all([import("@/lib/share-card/art"), import("@/lib/share-card/scene")])
        const tick = getBadgeLevel(profile.consistency_score, profile)
        const view = await makeView(makeArt(profile, { posts, followers, streak: 0 }, tick, window.location.origin + profilePath(profile)), { width: 620, height: 630, ratio: 1 })
        try { await saveLinkCard(profile, view) } finally { view.dispose() }
      } catch (error) { console.warn("The link's preview picture was not updated:", error) }
    }, 5000)
    return () => clearTimeout(t)
  }, [profile, posts, followers, isShareOpen])

  return (
    <>
      <button
        onClick={() => { setIsSheetOpen(!isSheetOpen); loadShare().catch(() => {}) }}
        aria-label="Profile options"
        aria-expanded={isSheetOpen}
        data-profile-menu
        className="absolute top-3 right-3 z-20 flex items-center justify-center w-9 h-9 bg-black/40 hover:bg-black/55 rounded-full transition-colors active:scale-95 cursor-pointer"
      >
        <MoreVertical className="w-[18px] h-[18px] text-white" strokeWidth={2.2} />
      </button>

      {(() => {
        const row = "w-full flex items-center gap-4 px-5 md:px-4 h-[52px] md:h-11 text-left active:bg-black/[0.04] dark:active:bg-white/[0.06] md:hover:bg-black/[0.03] md:dark:hover:bg-white/[0.04] transition-colors cursor-pointer"
        const label = "text-[16px] md:text-[15px] font-semibold text-[#0f1419] dark:text-[#e7e9ea]"
        const icon = "w-5 h-5 text-[#0f1419] dark:text-[#e7e9ea]"
        const items = (
          <div className="py-1">
            <button onClick={() => { setIsSheetOpen(false); setIsShareOpen(true) }} className={row}>
              <Share2 className={icon} strokeWidth={1.9} />
              <span className={label}>Share profile</span>
            </button>
            <button onClick={() => setTheme(isDark ? 'light' : 'dark')} className={`${row} justify-between`} role="switch" aria-checked={isDark}>
              <span className="flex items-center gap-4">
                {isDark ? <Sun className={icon} strokeWidth={1.9} /> : <Moon className={icon} strokeWidth={1.9} />}
                <span className={label}>Dark mode</span>
              </span>
              <span className={`relative w-10 h-6 rounded-full transition-colors ${isDark ? 'bg-violet-600' : 'bg-[#cfd9de]'}`}>
                <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${isDark ? 'left-[18px]' : 'left-0.5'}`} />
              </span>
            </button>
            <button onClick={() => { setIsSheetOpen(false); openSetup() }} className={row}>
              <UserRoundPen className={icon} strokeWidth={1.9} />
              <span className={label}>{setup?.status === "skipped" ? "Finish profile setup" : "Guided profile setup"}</span>
            </button>
            <button onClick={() => { setIsSheetOpen(false); setIsHelpOpen(true) }} className={row}>
              <HelpCircle className={icon} strokeWidth={1.9} />
              <span className={label}>Help & support</span>
            </button>
            <button onClick={() => { setIsSheetOpen(false); openHiddenPeople() }} className={row}>
              <UserX className={icon} strokeWidth={1.9} />
              <span className={label}>Muted and blocked</span>
            </button>
            {isReviewer && (
              <button onClick={() => { setIsSheetOpen(false); router.push('/moderation') }} className={row}>
                <ShieldCheck className={icon} strokeWidth={1.9} />
                <span className={label}>Review reports</span>
              </button>
            )}
            <div className="my-1 mx-5 md:mx-4 border-t border-[#eff3f4] dark:border-[#2f3336]" />
            <button onClick={() => { setIsSheetOpen(false); setTimeout(() => setIsConfirmOpen(true), 180) }} className={row}>
              <LogOut className="w-5 h-5 text-[#f4212e]" strokeWidth={1.9} />
              <span className="text-[16px] md:text-[15px] font-semibold text-[#f4212e]">Log out</span>
            </button>
          </div>
        )

        if (!isPhone) {
          // Desktop: small dropdown anchored to the button
          return isSheetOpen ? (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setIsSheetOpen(false)} />
              <div className="absolute right-3 top-14 z-50 w-64 overflow-hidden rounded-2xl bg-white dark:bg-black border border-[#eff3f4] dark:border-[#2f3336] shadow-[0_8px_30px_rgba(15,20,25,0.15)] animate-in fade-in zoom-in-95 duration-150 origin-top-right">
                {items}
              </div>
            </>
          ) : null
        }

        // Phone: action sheet above the tab bar; GPU-smooth slide, swipe down or tap outside to close
        return (
          <BottomSheet open={isSheetOpen} onClose={() => setIsSheetOpen(false)} label="Profile options">
            {items}
          </BottomSheet>
        )
      })()}

      {isShareOpen && <ShareScreen profile={profile} posts={posts} followers={followers} onClose={() => setIsShareOpen(false)} />}

      {/* Logout Confirmation Modal */}
      <LogoutModal
        isOpen={isConfirmOpen}
        onClose={() => setIsConfirmOpen(false)}
      />

      <SupportSheet open={isHelpOpen} onClose={() => setIsHelpOpen(false)} isPhone={isPhone} />
    </>
  )
}
