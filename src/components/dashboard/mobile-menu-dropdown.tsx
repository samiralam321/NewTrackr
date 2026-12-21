'use client'

import { useState, useRef, useEffect } from "react"
import { createPortal } from "react-dom"
import { AnimatePresence, motion } from "framer-motion"
import { Trophy, Medal, Bookmark, Bell, MessageSquare, Sun, Moon, User, LogOut, X } from "lucide-react"
import Link from "next/link"
import { useTheme } from "@/components/theme-provider"
import { createClient } from "@/lib/supabase/client"
import { clearTrackrClientCaches } from "@/lib/cache/client-cache"
import { LogoutModal } from "@/components/auth/logout-modal"
import { VerifiedBadge } from "@/components/ui/verified-badge"
import { getBadgeLevel, getCurrentStreak } from "@/lib/utils/streak"
import { getUserHandle } from "@/lib/utils/user"

export function MobileMenuDropdown({ profile }: { profile?: any }) {
  const [isOpen, setIsOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const { theme, setTheme } = useTheme()
  const isDark = theme === 'dark'

  // Contact States
  const [isContactOpen, setIsContactOpen] = useState(false)
  const [contactName, setContactName] = useState("")
  const [contactEmail, setContactEmail] = useState("")
  const [contactMessage, setContactMessage] = useState("")
  const [isSendingContact, setIsSendingContact] = useState(false)
  const [contactSent, setContactSent] = useState(false)

  // Auto-fill profile name if loaded
  useEffect(() => {
    if (profile?.full_name) {
      setContactName(profile.full_name)
    }
  }, [profile])

  // Drawer: close on Escape, and stop the page behind it from scrolling
  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setIsOpen(false) }
    document.addEventListener("keydown", onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.removeEventListener("keydown", onKey)
      document.body.style.overflow = prev
    }
  }, [isOpen])

  const [isLogoutOpen, setIsLogoutOpen] = useState(false)
  const confirmLogout = async () => {
    clearTrackrClientCaches()
    try {
      localStorage.removeItem('trackr_opp_bookmarks')
      localStorage.removeItem('trackr_user_reposts')
    } catch {}
    try {
      await fetch('/api/auth/signout', { method: 'POST' }).catch(() => {})
    } catch {}
    await createClient().auth.signOut()
    window.location.href = '/'
  }

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSendingContact(true)
    
    try {
      const res = await fetch('/api/contact', {
        method: "POST",
        headers: { 
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          name: contactName,
          email: contactEmail,
          message: contactMessage
        })
      })

      if (!res.ok) {
        throw new Error("Failed to send message")
      }
      
      setContactSent(true)
      setTimeout(() => {
        setIsContactOpen(false)
        setContactSent(false)
        setContactMessage("")
      }, 2000)
    } catch (error) {
      alert("Failed to send message. Please try again.")
    } finally {
      setIsSendingContact(false)
    }
  }

  return (
    <div className="md:hidden relative" ref={menuRef}>
      <button 
        onClick={() => setIsOpen(true)}
        aria-label="Open menu"
        aria-expanded={isOpen}
        className="block rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- avatars come from several hosts */}
        <img
          src={profile?.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(profile?.full_name || 'User')}&background=7C3AED&color=fff&size=64`}
          alt=""
          width={32}
          height={32}
          className="w-8 h-8 rounded-full object-cover"
        />
      </button>
      
      {/* X-style side drawer, rendered on <body> so no header blur or transform can hide it */}
      {typeof document !== "undefined" && createPortal(
        <AnimatePresence>
          {isOpen && (
            <div className="md:hidden fixed inset-0 z-[200]" role="dialog" aria-modal="true" aria-label="Menu">
              <motion.div
                className="absolute inset-0 bg-black/40 dark:bg-[#5b7083]/30"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                onClick={() => setIsOpen(false)}
              />
              <motion.nav
                className="absolute inset-y-0 left-0 w-[82%] max-w-[300px] bg-white dark:bg-black flex flex-col shadow-2xl pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]"
                initial={{ x: "-100%" }}
                animate={{ x: 0 }}
                exit={{ x: "-100%" }}
                transition={{ type: "spring", stiffness: 420, damping: 40 }}
                drag="x"
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={{ left: 0.6, right: 0 }}
                onDragEnd={(_, info) => { if (info.offset.x < -70 || info.velocity.x < -400) setIsOpen(false) }}
              >
                {/* Account */}
                <div className="px-5 pt-5 pb-4">
                  <div className="flex items-start justify-between">
                    <Link href={profile?.id ? `/profile/${profile.id}` : '/profile'} onClick={() => setIsOpen(false)} aria-label="Your profile">
                      {/* eslint-disable-next-line @next/next/no-img-element -- avatars come from several hosts */}
                      <img src={profile?.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(profile?.full_name || 'User')}&background=7C3AED&color=fff&size=128`} alt="" width={44} height={44} className="w-11 h-11 rounded-full object-cover" />
                    </Link>
                    <button onClick={() => setIsOpen(false)} aria-label="Close menu" className="-mr-2 w-9 h-9 grid place-items-center rounded-full text-[#0f1419] dark:text-[#e7e9ea] active:bg-black/5 dark:active:bg-white/10">
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                  <div className="mt-3 flex items-center gap-1 min-w-0">
                    <span className="text-[17px] font-bold text-[#0f1419] dark:text-[#e7e9ea] truncate">{profile?.full_name || 'Student'}</span>
                    <VerifiedBadge level={getBadgeLevel(profile?.consistency_score, profile)} nameOrHandle={profile} size="xs" />
                  </div>
                  <p className="text-[15px] text-[#536471] dark:text-[#71767b] truncate">{getUserHandle(profile)}</p>
                  {(() => {
                    const streak = getCurrentStreak(profile?.consistency_score, profile?.last_post_date)
                    return (
                      <p className="mt-2.5 text-[14px] text-[#536471] dark:text-[#71767b]">
                        {streak > 0
                          ? <><span className="font-bold text-[#0f1419] dark:text-[#e7e9ea]">🔥 {streak}</span> day streak</>
                          : <>No streak yet</>}
                        {profile?.college && <span> · {profile.college}</span>}
                      </p>
                    )
                  })()}
                </div>

                {/* Destinations */}
                <div className="flex-1 overflow-y-auto">
                  {[
                    { href: profile?.id ? `/profile/${profile.id}` : '/profile', label: 'Profile', icon: User },
                    { href: '/challenges', label: 'Daily Arena', icon: Trophy },
                    { href: '/leaderboard', label: 'Leaderboard', icon: Medal },
                    { href: '/saved', label: 'Saved', icon: Bookmark },
                    { href: '/notifications', label: 'Notifications', icon: Bell },
                  ].map(item => (
                    <Link
                      key={item.label}
                      href={item.href}
                      onClick={() => setIsOpen(false)}
                      className="flex items-center gap-5 px-5 h-14 text-[20px] font-bold text-[#0f1419] dark:text-[#e7e9ea] active:bg-black/[0.04] dark:active:bg-white/[0.06]"
                    >
                      <item.icon className="w-6 h-6" strokeWidth={1.9} />
                      {item.label}
                    </Link>
                  ))}

                  <div className="mx-5 my-2 border-t border-[#eff3f4] dark:border-[#2f3336]" />

                  <button
                    onClick={() => { setIsContactOpen(true); setIsOpen(false) }}
                    className="w-full flex items-center gap-4 px-5 h-12 text-[16px] font-semibold text-[#0f1419] dark:text-[#e7e9ea] active:bg-black/[0.04] dark:active:bg-white/[0.06]"
                  >
                    <MessageSquare className="w-5 h-5" strokeWidth={1.9} />
                    Contact the creator
                  </button>
                  <button
                    onClick={() => setTheme(isDark ? 'light' : 'dark')}
                    className="w-full flex items-center justify-between px-5 h-12 text-[16px] font-semibold text-[#0f1419] dark:text-[#e7e9ea] active:bg-black/[0.04] dark:active:bg-white/[0.06]"
                  >
                    <span className="flex items-center gap-4">
                      {isDark ? <Sun className="w-5 h-5" strokeWidth={1.9} /> : <Moon className="w-5 h-5" strokeWidth={1.9} />}
                      Dark mode
                    </span>
                    <span className={`relative w-10 h-6 rounded-full transition-colors ${isDark ? 'bg-[#7C3AED]' : 'bg-[#cfd9de]'}`}>
                      <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${isDark ? 'left-[18px]' : 'left-0.5'}`} />
                    </span>
                  </button>
                  <button
                    onClick={() => { setIsOpen(false); setIsLogoutOpen(true) }}
                    className="w-full flex items-center gap-4 px-5 h-12 text-[16px] font-semibold text-[#f4212e] active:bg-black/[0.04] dark:active:bg-white/[0.06]"
                  >
                    <LogOut className="w-5 h-5" strokeWidth={1.9} />
                    Log out
                  </button>
                </div>
              </motion.nav>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}

      <LogoutModal isOpen={isLogoutOpen} onClose={() => setIsLogoutOpen(false)} onConfirm={confirmLogout} profile={profile} />

      {/* Contact Creator Modal (Mobile) */}
      {isContactOpen && (
        <>
          <div 
            className="fixed inset-0 bg-black/60 z-[9999] backdrop-blur-[2px] animate-in fade-in duration-200"
            onClick={() => !isSendingContact && setIsContactOpen(false)}
          />
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 pointer-events-none">
            <div className="bg-white dark:bg-[#1A1A24] w-full max-w-sm rounded-3xl p-6 shadow-2xl pointer-events-auto animate-in zoom-in-95 fade-in duration-200 border border-gray-100 dark:border-[#2D2B3B]">
              <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-1">Contact Admin / Creator 💬</h3>
              <p className="text-sm text-gray-500 dark:text-gray-400 mb-6">Have any feedback, issues, or suggestions? Drop the creator a line directly!</p>
              
              {contactSent ? (
                <div className="flex flex-col items-center justify-center py-8 text-center animate-in zoom-in duration-300">
                  <div className="w-16 h-16 bg-green-100 dark:bg-green-900/20 rounded-full flex items-center justify-center mb-4">
                    <svg className="w-8 h-8 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path></svg>
                  </div>
                  <h4 className="text-lg font-bold text-gray-900 dark:text-white mb-1">Message Sent!</h4>
                  <p className="text-sm text-gray-500 dark:text-gray-400 font-medium">Your message is on its way to the creator's inbox.</p>
                </div>
              ) : (
                <form onSubmit={handleContactSubmit} className="flex flex-col gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1">Your Name</label>
                    <input 
                      type="text" 
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      placeholder="Enter your name" 
                      required
                      className="w-full bg-gray-50 dark:bg-[#0B0A10] border border-gray-200 dark:border-[#2D2B3B] text-gray-900 dark:text-white px-4 py-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-violet-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1">Your Email</label>
                    <input 
                      type="email" 
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      placeholder="name@example.com" 
                      required
                      className="w-full bg-gray-50 dark:bg-[#0B0A10] border border-gray-200 dark:border-[#2D2B3B] text-gray-900 dark:text-white px-4 py-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-violet-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1">Message</label>
                    <textarea 
                      value={contactMessage}
                      onChange={(e) => setContactMessage(e.target.value)}
                      placeholder="Type your thoughts here..." 
                      rows={4}
                      required
                      className="w-full bg-gray-50 dark:bg-[#0B0A10] border border-gray-200 dark:border-[#2D2B3B] text-gray-900 dark:text-white px-4 py-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-violet-500 resize-y"
                    />
                  </div>
                  <div className="flex justify-end gap-3 mt-2">
                    <button type="button" onClick={() => setIsContactOpen(false)} disabled={isSendingContact} className="px-5 py-2.5 text-sm font-semibold text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-[#2D2B3B] rounded-xl transition-colors disabled:opacity-50">
                      Cancel
                    </button>
                    <button type="submit" disabled={isSendingContact} className="px-5 py-2.5 text-sm font-semibold text-white bg-violet-600 hover:bg-violet-700 rounded-xl shadow-sm transition-colors flex items-center gap-2 disabled:opacity-50">
                      {isSendingContact ? 'Sending...' : 'Send'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
