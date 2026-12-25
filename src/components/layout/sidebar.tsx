'use client'

import { liveChannel } from "@/lib/live"
import { whileActive } from "@/lib/while-active"
import { stillAvatar } from "@/lib/still-avatar"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { Home, Compass, Trophy, Medal, Bookmark, Mail, Bell, CheckCircle2, LogOut, MessageSquare, User, Palette } from "lucide-react"
import { AppearanceSheet } from "@/components/settings/appearance-sheet"
import { tapTab, useShownPath } from "@/lib/nav/tabs"
import { isPlainClick, openMainFeed } from "@/lib/nav/main-feed"
import { createClient } from "@/lib/supabase/client"
import { useEffect, useState, useSyncExternalStore } from "react"
import { layoutWidth, subscribeLayoutWidth } from "@/lib/layout-width"
import { VerifiedBadge } from "@/components/ui/verified-badge"
import { getBadgeLevel, mergeStreak } from "@/lib/utils/streak"
import { getUserHandle } from "@/lib/utils/user"
import { turnOffPush } from "@/lib/push/client"
import { clearTrackrClientCaches } from "@/lib/cache/client-cache"
import { scrollToFeedTop } from "@/lib/utils/scroll"
import { ContactCreatorDialog } from "@/components/layout/contact-creator-dialog"
import { useUnreadNotifications } from "@/lib/notifications/unread"
import { useUnreadMessages } from "@/lib/unread-messages"
import { prefetchNotifications, warmNotifications } from "@/lib/notifications/notifications-service"
import { TrackyPerch } from "@/components/guide/tracky-perch"
import { LogoutModal } from "@/components/auth/logout-modal"

export function Sidebar({ profile }: { profile?: any }) {
  const pathname = usePathname()
  const shownPath = useShownPath()
  const router = useRouter()
  const [profileState, setProfileState] = useState(profile)
  const unreadCount = useUnreadNotifications(profile?.id)
  const unreadMessagesCount = useUnreadMessages(profile?.id)
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false)
  const supabase = createClient()
  // Phones have this menu in the page too, only hidden: there it must not load anything
  const shown = useSyncExternalStore(subscribeLayoutWidth, () => layoutWidth() >= 768, () => false)

  // Contact Creator states
  const [isContactOpen, setIsContactOpen] = useState(false)
  const [isDisplayOpen, setIsDisplayOpen] = useState(false)

  // Sync state if initial props change (prevent stale server refreshes from overwriting local state)
  useEffect(() => {
    if (profile?.id || profile?.avatar_url) {
      try {
        localStorage.setItem('trackr_current_user_profile', JSON.stringify({
          id: profile.id,
          full_name: profile.full_name,
          username: profile.username,
          avatar_url: profile.avatar_url
        }))
      } catch {}
    }

    setProfileState((prev: any) => {
      if (prev && prev.id === profile?.id) {
        return mergeStreak(profile, prev)
      }
      return profile
    })
  }, [profile])

  // Listen for custom profile-updated event (handles local updates from posts & profile edits)
  useEffect(() => {
    const handleProfileUpdate = (e: Event) => {
      const customEvent = e as CustomEvent
      if (customEvent.detail) {
        setProfileState((prev: any) => {
          const next = {
            ...prev,
            ...customEvent.detail
          }
          try {
            localStorage.setItem('trackr_current_user_profile', JSON.stringify(next))
          } catch {}
          return next
        })
      }
    }

    window.addEventListener('profile-updated', handleProfileUpdate)
    return () => {
      window.removeEventListener('profile-updated', handleProfileUpdate)
    }
  }, [])

  // Eagerly prefetch primary application routes in background for instant 0ms navigation
  useEffect(() => {
    if (!shown) return
    const primaryRoutes = [
      '/dashboard',
      '/profile',
      '/explore',
      '/challenges',
      '/leaderboard',
      '/saved',
      '/messages',
      '/notifications'
    ]
    // After the current page has loaded, so prefetching never slows down what you opened
    const run = () => primaryRoutes.forEach(route => { try { router.prefetch(route) } catch {} })
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }
    const t = setTimeout(() => (w.requestIdleCallback ? w.requestIdleCallback(run, { timeout: 3000 }) : run()), 1200)
    return () => clearTimeout(t)
  }, [router, shown])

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
    await supabase.auth.signOut()
    window.location.href = '/'
  }


  useEffect(() => {
    if (!shown || !profileState?.id) return

    return whileActive(() => liveChannel(`sidebar-updates:${profileState.id}`, c => c
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'profiles',
        filter: `id=eq.${profileState.id}`
      }, (payload) => {
        if (payload.new) setProfileState(payload.new)
      })).stop)
  }, [profileState?.id, shown])

  // Read the list in idle time so that Notifications opens at once
  const news = unreadCount > 0
  useEffect(() => {
    if (!shown || !profileState?.id) return
    const t = setTimeout(() => warmNotifications(profileState.id, news ? 1 : 0), news ? 300 : 2000)
    return () => clearTimeout(t)
  }, [profileState?.id, shown, news])

  const navItems = [
    { name: 'Home', href: '/dashboard', icon: Home },
    { name: 'Explore', href: '/explore', icon: Compass },
    { name: 'Daily Arena', href: '/challenges', icon: Trophy },
    { name: 'Leaderboard', href: '/leaderboard', icon: Medal },
    { name: 'Saved', href: '/saved', icon: Bookmark },
    { name: 'Messages', href: '/messages', icon: Mail },
    { name: 'Notifications', href: '/notifications', icon: Bell },
    { name: 'Profile', href: '/profile', icon: User },
  ]

  const handlePostClick = () => {
    window.dispatchEvent(new CustomEvent('open-post-modal'))
  }

  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    const changedTab = href === '/dashboard' && isPlainClick(e) && openMainFeed()
    if (shownPath === href && pathname === href) {
      e.preventDefault()
      if (changedTab) return
      scrollToFeedTop()
      return
    }
    tapTab(e, href)
  }

  return (
    <aside className="w-[240px] xl:w-[275px] h-screen sticky top-0 z-30 border-r border-[#eff3f4] dark:border-[#2f3336] bg-white dark:bg-[#000000] flex flex-col pt-2 pb-2 pl-1.5 pr-3.5 shrink-0 overflow-hidden transition-colors select-none">
      {/* Logo */}
      <Link 
        href="/dashboard" 
        prefetch={false} 
        onClick={(e) => handleNavClick(e, '/dashboard')}
        onMouseEnter={() => { try { router.prefetch('/dashboard') } catch {} }}
        className="flex items-center gap-[17px] pl-1.5 pr-4 py-1 mb-3 shrink-0 rounded-full hover:bg-violet-50 dark:hover:bg-violet-950/30 transition-colors w-fit group"
      >
        <img src="/logo-160.webp" alt="Trackr Logo" className="w-10 h-10 object-contain drop-shadow-xs group-hover:scale-105 transition-transform" />
        <span className="text-2xl font-black tracking-tight text-gray-900 dark:text-white">Trackr</span>
      </Link>

      {/* Nav Items - Twitter Navigation Rhythm (20-21px bold typography, 24px icons, rounded-full hover) */}
      <nav className="side-nav flex flex-col my-1 min-h-0 overflow-y-auto no-scrollbar">
        {navItems.map((item) => {
          const isActive = shownPath === item.href
          return (
            <Link
              key={item.name}
              href={item.href}
              prefetch={false}
              onClick={(e) => handleNavClick(e, item.href)}
              onMouseEnter={() => { 
                try { 
                  router.prefetch(item.href) 
                  if (item.href === '/notifications' && profileState?.id) {
                    prefetchNotifications(profileState.id)
                  }
                } catch {} 
              }}
              onTouchStart={() => { 
                try { 
                  router.prefetch(item.href) 
                  if (item.href === '/notifications' && profileState?.id) {
                    prefetchNotifications(profileState.id)
                  }
                } catch {} 
              }}
              className={`side-item flex items-center gap-[23px] pl-[13px] pr-7 rounded-full transition-colors duration-150 relative select-none w-fit group ${
                isActive 
                  ? 'text-violet-600 dark:text-violet-400 font-bold hover:bg-violet-600/[0.07] dark:hover:bg-violet-400/[0.12]' 
                  : 'text-[#0f1419] dark:text-[#e7e9ea] font-medium hover:bg-black/[0.05] dark:hover:bg-white/[0.07]'
              }`}
            >
              <div className="relative flex items-center justify-center shrink-0">
                <item.icon className={`w-[26px] h-[26px] transition-transform group-hover:scale-105 ${isActive ? 'stroke-[2.2]' : 'stroke-[1.8]'}`} />
                {item.name === 'Notifications' && unreadCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 bg-violet-600 text-white text-[9.5px] font-bold px-1 rounded-full min-w-[17px] h-[17px] flex items-center justify-center shadow-xs leading-none border-2 border-white dark:border-black z-10">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
                {item.name === 'Messages' && unreadMessagesCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 bg-violet-600 text-white text-[9.5px] font-bold px-1 rounded-full min-w-[17px] h-[17px] flex items-center justify-center shadow-xs leading-none border-2 border-white dark:border-black z-10">
                    {unreadMessagesCount > 9 ? '9+' : unreadMessagesCount}
                  </span>
                )}
              </div>
              <span className="text-[19px] leading-6">{item.name}</span>
            </Link>
          )
        })}

        {/* Contact Button */}
        <button 
          onClick={() => setIsContactOpen(true)}
          className="side-item flex items-center gap-[23px] pl-[13px] pr-7 rounded-full transition-colors duration-150 text-[#0f1419] dark:text-[#e7e9ea] font-medium hover:bg-black/[0.05] dark:hover:bg-white/[0.07] text-left cursor-pointer w-fit group"
        >
          <div className="relative flex items-center justify-center shrink-0">
            <MessageSquare className="w-[26px] h-[26px] stroke-[1.8] group-hover:scale-105 transition-transform" />
          </div>
          <span className="text-[19px] leading-6">Contact</span>
        </button>

        {/* Display: colour, background, snow */}
        <button
          onClick={() => setIsDisplayOpen(true)}
          className="side-item flex items-center gap-[23px] pl-[13px] pr-7 rounded-full transition-colors duration-150 text-[#0f1419] dark:text-[#e7e9ea] font-medium hover:bg-black/[0.05] dark:hover:bg-white/[0.07] text-left cursor-pointer w-fit group"
        >
          <div className="relative flex items-center justify-center shrink-0">
            <Palette className="w-[26px] h-[26px] stroke-[1.8] group-hover:scale-105 transition-transform" />
          </div>
          <span className="text-[19px] leading-6">Display</span>
        </button>
      </nav>

      {/* Twitter-style Large "Post" Button */}
      <div className="side-post relative w-full shrink-0">
        {/* Tracky sits on it, and answers questions about Trackr */}
        <TrackyPerch phone={false} place="absolute right-7 -top-[45px]" back="z-0" front="z-20" />
        <button
          type="button"
          onClick={handlePostClick}
          className="relative z-10 w-full h-[52px] rounded-full bg-violet-600 hover:bg-violet-700 text-white font-bold text-[17px] active:scale-[0.98] transition-all flex items-center justify-center cursor-pointer select-none"
        >
          Post
        </button>
      </div>

      {/* Fixed Bottom Profile & Logout Controls */}
      <div data-side-profile="" className="mt-auto pt-2 pb-1 shrink-0">
        <div className="flex items-center justify-between gap-1 w-full select-none">
          {/* Profile Click -> Navigates to /profile */}
          <Link
            href="/profile"
            prefetch={false}
            onMouseEnter={() => { try { router.prefetch('/profile') } catch {} }}
            onTouchStart={() => { try { router.prefetch('/profile') } catch {} }}
            className="flex items-center gap-2.5 min-w-0 flex-1 p-2 rounded-full hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors group cursor-pointer"
          >
            <img 
              src={stillAvatar(profileState?.avatar_url) || `https://ui-avatars.com/api/?name=${encodeURIComponent(profileState?.full_name || 'User')}&background=7C3AED&color=fff&size=80`} 
              alt="Profile" 
              width={40}
              height={40}
              loading="lazy"
              decoding="async"
              className="w-10 h-10 rounded-full object-cover shrink-0"
            />
            <div className="flex flex-col overflow-hidden min-w-0">
              <div className="text-[15px] font-bold text-[#0f1419] dark:text-[#e7e9ea] flex items-center gap-1 min-w-0 truncate">
                <span className="truncate">{profileState?.full_name || 'Student'}</span>
                <VerifiedBadge 
                  showTooltip={false} 
                  level={getBadgeLevel(profileState?.consistency_score, profileState)} 
                  nameOrHandle={profileState} 
                />
              </div>
              <span className="text-[14px] text-[#536471] dark:text-[#71767b] font-normal truncate">
                {getUserHandle(profileState)}
              </span>
            </div>
          </Link>

          {/* Logout Button -> Triggers Logout Confirmation Modal */}
          <button 
            type="button"
            onClick={() => setIsLogoutModalOpen(true)}
            className="w-9 h-9 rounded-full flex items-center justify-center text-[#536471] dark:text-[#71767b] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors shrink-0 cursor-pointer"
            title="Log out"
          >
            <LogOut className="w-[18px] h-[18px]" />
          </button>
        </div>
      </div>

      {/* Logout Confirmation Modal */}
      <LogoutModal 
        isOpen={isLogoutModalOpen} 
        onClose={() => setIsLogoutModalOpen(false)} 
        onConfirm={confirmLogout} 
        profile={profileState}
      />

      <AppearanceSheet open={isDisplayOpen} onClose={() => setIsDisplayOpen(false)} isPhone={false} />

      <ContactCreatorDialog open={isContactOpen} onClose={() => setIsContactOpen(false)} defaultName={profileState?.full_name || ""} />
    </aside>
  )
}
