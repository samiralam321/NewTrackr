'use client'

import { layoutWidth, subscribeLayoutWidth } from "@/lib/layout-width"
import { useEffect, useState, useSyncExternalStore } from "react"
import { BottomSheet } from "@/components/ui/smooth-sheet"
import { MoreVertical, Share2, Moon, Sun, HelpCircle, LogOut, Check } from "lucide-react"
import { useTheme } from "@/components/theme-provider"
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"
import { LogoutModal } from "@/components/auth/logout-modal"
import { SupportSheet } from "@/components/profile/support-sheet"

export function ProfileMenu() {
  const [isSheetOpen, setIsSheetOpen] = useState(false)
  const [isConfirmOpen, setIsConfirmOpen] = useState(false)
  const [isHelpOpen, setIsHelpOpen] = useState(false)
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  
  
  const router = useRouter()
  const { theme, setTheme } = useTheme()
  const isDark = theme === 'dark'
  const [copied, setCopied] = useState(false)
  const isPhone = useSyncExternalStore(
    subscribeLayoutWidth,
    () => layoutWidth() < 768,
    () => false
  )

  // Escape closes; the page behind does not scroll while the phone sheet is up
  useEffect(() => {
    if (!isSheetOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setIsSheetOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isSheetOpen])
  const supabase = createClient()

  const handleLogout = async () => {
    setIsLoggingOut(true)
    try {
      await fetch('/api/auth/signout', { method: 'POST' }).catch(() => {})
    } catch {}
    await supabase.auth.signOut()
    window.location.href = '/'
  }

  const handleShare = async () => {
    const url = window.location.href
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Trackr Profile', url })
        setIsSheetOpen(false)
        return
      } catch {
        // cancelled or unsupported: fall through to copying the link
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => { setCopied(false); setIsSheetOpen(false) }, 900)
    } catch {
      setIsSheetOpen(false)
    }
  }

  return (
    <>
      <button
        onClick={() => setIsSheetOpen(!isSheetOpen)}
        aria-label="Profile options"
        aria-expanded={isSheetOpen}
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
            <button onClick={handleShare} className={row}>
              {copied ? <Check className="w-5 h-5 text-[#00ba7c]" /> : <Share2 className={icon} strokeWidth={1.9} />}
              <span className={label}>{copied ? 'Link copied' : 'Share profile'}</span>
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
            <button onClick={() => { setIsSheetOpen(false); setIsHelpOpen(true) }} className={row}>
              <HelpCircle className={icon} strokeWidth={1.9} />
              <span className={label}>Help & support</span>
            </button>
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

        // Phone: action sheet above the tab bar; GPU-smooth slide, swipe down or Cancel to close
        return (
          <BottomSheet open={isSheetOpen} onClose={() => setIsSheetOpen(false)} label="Profile options">
            {items}
            <div className="px-4 pt-1 pb-3">
              <button
                onClick={() => setIsSheetOpen(false)}
                className="w-full h-12 rounded-full border border-[#cfd9de] dark:border-[#536471] text-[16px] font-bold text-[#0f1419] dark:text-[#e7e9ea] active:bg-black/[0.04] dark:active:bg-white/[0.06]"
              >
                Cancel
              </button>
            </div>
          </BottomSheet>
        )
      })()}

      {/* Logout Confirmation Modal */}
      <LogoutModal
        isOpen={isConfirmOpen}
        onClose={() => setIsConfirmOpen(false)}
      />

      <SupportSheet open={isHelpOpen} onClose={() => setIsHelpOpen(false)} isPhone={isPhone} />
    </>
  )
}
