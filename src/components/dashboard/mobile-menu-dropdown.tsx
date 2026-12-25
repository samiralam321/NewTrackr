'use client'

import { smallImage } from "@/lib/small-image"
import { stillAvatar } from "@/lib/still-avatar"
import { StreakFlame } from "@/components/ui/streak-flame"
import { useState, useRef, useCallback } from "react"
import { SideDrawer } from "@/components/ui/smooth-sheet"
import { ContactCreatorDialog } from "@/components/layout/contact-creator-dialog"
import { Compass, Medal, Bookmark, Bell, MessageSquare, Palette, User, LogOut, X } from "lucide-react"
import { AppearanceSheet } from "@/components/settings/appearance-sheet"
import Link from "next/link"
import { createClient } from "@/lib/supabase/client"
import { turnOffPush } from "@/lib/push/client"
import { clearTrackrClientCaches } from "@/lib/cache/client-cache"
import { TrackyIcon } from "@/components/guide/tracky"
import { askTracky } from "@/lib/guide/open"
import { LogoutModal } from "@/components/auth/logout-modal"
import { VerifiedBadge } from "@/components/ui/verified-badge"
import { getBadgeLevel, getCurrentStreak } from "@/lib/utils/streak"
import { getUserHandle } from "@/lib/utils/user"

export function MobileMenuDropdown({ profile }: { profile?: any }) {
  const [isOpen, setIsOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const [isDisplayOpen, setIsDisplayOpen] = useState(false)

  // Contact States
  const [isContactOpen, setIsContactOpen] = useState(false)

  // Escape and swipe-to-close are handled by SideDrawer; the page behind never scrolls (the feed has its own scroller)
  const closeMenu = useCallback(() => setIsOpen(false), [])

  const [isLogoutOpen, setIsLogoutOpen] = useState(false)
  const confirmLogout = async () => {
    clearTrackrClientCaches()
    try {
      localStorage.removeItem('trackr_opp_bookmarks')
      localStorage.removeItem('trackr_user_reposts')
    } catch {}
    await turnOffPush() // needs the account that is about to be signed out
    try {
      await fetch('/api/auth/signout', { method: 'POST' }).catch(() => {})
    } catch {}
    await createClient().auth.signOut()
    window.location.href = '/'
  }


  return (
    <div className="md:hidden relative" ref={menuRef}>
      <button 
        onClick={() => setIsOpen(true)}
        aria-label="Open menu"
        aria-expanded={isOpen}
        className="block rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-600"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- avatars come from several hosts */}
        <img
          src={stillAvatar(profile?.avatar_url) || `https://ui-avatars.com/api/?name=${encodeURIComponent(profile?.full_name || 'User')}&background=7C3AED&color=fff&size=64`}
          alt=""
          width={32}
          height={32}
          className="w-8 h-8 rounded-full object-cover"
        />
      </button>
      
      {/* X-style side drawer, rendered on <body> so no header blur or transform can hide it */}
      <SideDrawer open={isOpen} onClose={closeMenu} label="Menu">
              <nav className="flex flex-col h-full min-h-0" aria-label="Menu">
                {/* Account */}
                <div className="px-5 pt-5 pb-4">
                  <div className="flex items-start justify-between">
                    <Link href="/profile" onClick={() => setIsOpen(false)} aria-label="Your profile">
                      {/* eslint-disable-next-line @next/next/no-img-element -- avatars come from several hosts */}
                      <img src={smallImage(profile?.avatar_url, 128) || `https://ui-avatars.com/api/?name=${encodeURIComponent(profile?.full_name || 'User')}&background=7C3AED&color=fff&size=128`} alt="" width={44} height={44} className="w-11 h-11 rounded-full object-cover" />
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
                          ? <><span className="inline-flex items-center gap-1 align-[-2px] font-bold text-[#0f1419] dark:text-[#e7e9ea]"><StreakFlame days={streak} className="h-[15px] w-[15px]" />{streak}</span> day streak</>
                          : <>No streak yet</>}
                        {profile?.college && <span> · {profile.college}</span>}
                      </p>
                    )
                  })()}
                </div>

                {/* Destinations */}
                <div className="flex-1 overflow-y-auto">
                  {[
                    { href: '/profile', label: 'Profile', icon: User },
                    { href: '/explore', label: 'Explore', icon: Compass },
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
                    data-offline-ok
                    onClick={() => { setIsOpen(false); askTracky() }}
                    className="w-full flex items-center gap-4 px-5 h-12 text-[16px] font-semibold text-[#0f1419] dark:text-[#e7e9ea] active:bg-black/[0.04] dark:active:bg-white/[0.06]"
                  >
                    <TrackyIcon className="w-5 h-5" />
                    Ask Tracky
                  </button>
                  <button
                    onClick={() => { setIsContactOpen(true); setIsOpen(false) }}
                    className="w-full flex items-center gap-4 px-5 h-12 text-[16px] font-semibold text-[#0f1419] dark:text-[#e7e9ea] active:bg-black/[0.04] dark:active:bg-white/[0.06]"
                  >
                    <MessageSquare className="w-5 h-5" strokeWidth={1.9} />
                    Contact the creator
                  </button>
                  <button
                    onClick={() => { setIsOpen(false); setIsDisplayOpen(true) }}
                    className="w-full flex items-center justify-between px-5 h-12 text-[16px] font-semibold text-[#0f1419] dark:text-[#e7e9ea] active:bg-black/[0.04] dark:active:bg-white/[0.06]"
                  >
                    <span className="flex items-center gap-4">
                      <Palette className="w-5 h-5" strokeWidth={1.9} />
                      Display &amp; theme
                    </span>
                    <span className="w-5 h-5 rounded-full bg-violet-600 ring-2 ring-white dark:ring-black shadow-[0_0_0_1px_rgba(0,0,0,0.08)]" aria-hidden="true" />
                  </button>
                  <button
                    onClick={() => { setIsOpen(false); setIsLogoutOpen(true) }}
                    className="w-full flex items-center gap-4 px-5 h-12 text-[16px] font-semibold text-[#f4212e] active:bg-black/[0.04] dark:active:bg-white/[0.06]"
                  >
                    <LogOut className="w-5 h-5" strokeWidth={1.9} />
                    Log out
                  </button>
                </div>
              </nav>
      </SideDrawer>

      <LogoutModal isOpen={isLogoutOpen} onClose={() => setIsLogoutOpen(false)} onConfirm={confirmLogout} profile={profile} />

      <AppearanceSheet open={isDisplayOpen} onClose={() => setIsDisplayOpen(false)} isPhone />

      <ContactCreatorDialog open={isContactOpen} onClose={() => setIsContactOpen(false)} defaultName={profile?.full_name || ""} />
    </div>
  )
}
