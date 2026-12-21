'use client'

import { useEffect, useState, useSyncExternalStore } from "react"
import { createPortal } from "react-dom"
import { AnimatePresence, motion } from "framer-motion"
import { MoreVertical, Share2, Moon, Sun, HelpCircle, LogOut, Check } from "lucide-react"
import { useTheme } from "@/components/theme-provider"
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"
import { LogoutModal } from "@/components/auth/logout-modal"

export function ProfileMenu() {
  const [isSheetOpen, setIsSheetOpen] = useState(false)
  const [isConfirmOpen, setIsConfirmOpen] = useState(false)
  const [isHelpOpen, setIsHelpOpen] = useState(false)
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  
  const [supportEmail, setSupportEmail] = useState("")
  const [supportMessage, setSupportMessage] = useState("")
  const [isSendingSupport, setIsSendingSupport] = useState(false)
  const [supportSent, setSupportSent] = useState(false)
  
  const router = useRouter()
  const { theme, setTheme } = useTheme()
  const isDark = theme === 'dark'
  const [copied, setCopied] = useState(false)
  const isPhone = useSyncExternalStore(
    (cb) => { const mq = window.matchMedia('(max-width: 767px)'); mq.addEventListener('change', cb); return () => mq.removeEventListener('change', cb) },
    () => window.matchMedia('(max-width: 767px)').matches,
    () => false
  )

  // Escape closes; the page behind does not scroll while the phone sheet is up
  useEffect(() => {
    if (!isSheetOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setIsSheetOpen(false) }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    if (isPhone) document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [isSheetOpen, isPhone])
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

  const handleSupportSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSendingSupport(true)
    
    try {
      const res = await fetch('/api/contact', {
        method: "POST",
        headers: { 
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          email: supportEmail,
          message: supportMessage
        })
      })

      if (!res.ok) {
        throw new Error("Failed to send message")
      }
      
      setSupportSent(true)
      setTimeout(() => {
        setIsHelpOpen(false)
        setSupportSent(false)
        setSupportEmail("")
        setSupportMessage("")
      }, 2000)
    } catch (error) {
      alert("Failed to send message. Please try again.")
    } finally {
      setIsSendingSupport(false)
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
              <span className={`relative w-10 h-6 rounded-full transition-colors ${isDark ? 'bg-[#7C3AED]' : 'bg-[#cfd9de]'}`}>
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

        // Phone: action sheet on <body>, above the tab bar, swipe down to close
        return createPortal(
          <AnimatePresence>
            {isSheetOpen && (
              <div className="fixed inset-0 z-[200]" role="dialog" aria-modal="true" aria-label="Profile options">
                <motion.div
                  className="absolute inset-0 bg-[#0f1419]/40 dark:bg-[#5b7083]/30"
                  initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}
                  onClick={() => setIsSheetOpen(false)}
                />
                <motion.div
                  className="absolute inset-x-0 bottom-0 bg-white dark:bg-black rounded-t-[20px] shadow-[0_-8px_40px_rgba(0,0,0,0.12)] pb-[env(safe-area-inset-bottom,0px)]"
                  initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
                  transition={{ type: 'spring', stiffness: 460, damping: 42 }}
                  drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.7 }}
                  onDragEnd={(_, info) => { if (info.offset.y > 70 || info.velocity.y > 450) setIsSheetOpen(false) }}
                >
                  <div className="flex justify-center pt-2.5 pb-1.5" aria-hidden="true">
                    <div className="w-10 h-1 rounded-full bg-[#cfd9de] dark:bg-[#333639]" />
                  </div>
                  {items}
                  <div className="px-4 pt-1 pb-3">
                    <button
                      onClick={() => setIsSheetOpen(false)}
                      className="w-full h-12 rounded-full border border-[#cfd9de] dark:border-[#536471] text-[16px] font-bold text-[#0f1419] dark:text-[#e7e9ea] active:bg-black/[0.04] dark:active:bg-white/[0.06]"
                    >
                      Cancel
                    </button>
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>,
          document.body
        )
      })()}

      {/* Logout Confirmation Modal */}
      <LogoutModal
        isOpen={isConfirmOpen}
        onClose={() => setIsConfirmOpen(false)}
      />

      {/* Help & Support Modal */}
      {isHelpOpen && (
        <>
          <div 
            className="fixed inset-0 bg-black/60 z-[60] animate-in fade-in duration-200"
            onClick={() => setIsHelpOpen(false)}
          />
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 pointer-events-none">
            <div className="bg-white dark:bg-[#1A1A24] w-full max-w-md rounded-3xl p-6 shadow-2xl pointer-events-auto animate-in zoom-in-95 fade-in duration-200">
              <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-2">Help & Support</h3>
              <p className="text-sm text-gray-500 mb-6">Have a question or feedback? Send a message directly to our support team.</p>
              
              {supportSent ? (
                <div className="flex flex-col items-center justify-center py-8 text-center animate-in zoom-in duration-300">
                  <div className="w-16 h-16 bg-green-100 dark:bg-green-900/20 rounded-full flex items-center justify-center mb-4">
                    <svg className="w-8 h-8 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path></svg>
                  </div>
                  <h4 className="text-lg font-bold text-gray-900 dark:text-white mb-1">Message Sent!</h4>
                  <p className="text-sm text-gray-500">We'll get back to you shortly.</p>
                </div>
              ) : (
                <form onSubmit={handleSupportSubmit} className="flex flex-col gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1">Your Email</label>
                    <input 
                      type="email" 
                      value={supportEmail}
                      onChange={(e) => setSupportEmail(e.target.value)}
                      placeholder="name@example.com" 
                      required
                      className="w-full bg-gray-50 dark:bg-[#0B0A10] border border-gray-200 dark:border-[#2D2B3B] text-gray-900 dark:text-white px-4 py-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-violet-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1">Message</label>
                    <textarea 
                      value={supportMessage}
                      onChange={(e) => setSupportMessage(e.target.value)}
                      placeholder="Tell us what's on your mind..." 
                      rows={4}
                      required
                      className="w-full bg-gray-50 dark:bg-[#0B0A10] border border-gray-200 dark:border-[#2D2B3B] text-gray-900 dark:text-white px-4 py-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-violet-500 resize-y"
                    />
                  </div>
                  <div className="flex justify-end gap-3 mt-2">
                    <button type="button" onClick={() => setIsHelpOpen(false)} disabled={isSendingSupport} className="px-5 py-2.5 text-sm font-semibold text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-[#2D2B3B] rounded-xl transition-colors disabled:opacity-50">
                      Cancel
                    </button>
                    <button type="submit" disabled={isSendingSupport} className="px-5 py-2.5 text-sm font-semibold text-white bg-violet-600 hover:bg-violet-700 rounded-xl shadow-sm transition-colors flex items-center gap-2 disabled:opacity-50">
                      {isSendingSupport ? 'Sending...' : 'Send Message'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </>
      )}
    </>
  )
}
