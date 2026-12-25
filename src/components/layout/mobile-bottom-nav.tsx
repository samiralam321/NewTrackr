'use client'

import { stillAvatar } from "@/lib/still-avatar"
import { useState, useEffect } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { Home, Trophy, Bell, Mail } from "lucide-react"
import { tapTab, useShownPath } from "@/lib/nav/tabs"
import { isPlainClick, openMainFeed } from "@/lib/nav/main-feed"
import { scrollToFeedTop, visibleScroller } from "@/lib/utils/scroll"
import { useUnreadNotifications } from "@/lib/notifications/unread"
import { useUnreadMessages } from "@/lib/unread-messages"
import { layoutWidth } from "@/lib/layout-width"
import { someoneHere } from "@/lib/someone-here"
import { prefetchNotifications, warmNotifications } from "@/lib/notifications/notifications-service"

export function MobileBottomNav({ profile }: { profile?: any }) {
  const pathname = usePathname()
  const shownPath = useShownPath()
  const router = useRouter()
  const [hideNav, setHideNav] = useState(false)
  const unreadCount = useUnreadNotifications(profile?.id)
  const unreadMessages = useUnreadMessages(profile?.id)

  // Eagerly prefetch routes for instant mobile navigation
  // ...but only once the page you opened has finished loading, so it never competes with it
  useEffect(() => {
    if (layoutWidth() >= 768) return // the desktop menu does it there
    const run = () => {
      const routes = ['/dashboard', '/challenges', '/notifications', '/messages', '/profile']
      routes.forEach(r => { try { router.prefetch(r) } catch {} })
    }
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }
    const t = setTimeout(() => (w.requestIdleCallback ? w.requestIdleCallback(run, { timeout: 3000 }) : run()), 1200)
    // Page data lasts 5 minutes: renew it before it runs out, and when coming back from another app
    let last = Date.now()
    const renew = () => {
      if (document.visibilityState !== 'visible' || !navigator.onLine || Date.now() - last < 240_000 || !someoneHere()) return
      last = Date.now()
      run()
    }
    const every = setInterval(renew, 60_000)
    document.addEventListener('visibilitychange', renew)
    return () => { clearTimeout(t); clearInterval(every); document.removeEventListener('visibilitychange', renew) }
  }, [router])

  useEffect(() => {
    const checkChat = () => {
      const params = new URLSearchParams(window.location.search)
      setHideNav(window.location.pathname === '/messages' && !!params.get('userId'))
    }
    
    checkChat()
    
    window.addEventListener('popstate', checkChat)
    
    const originalPushState = window.history.pushState
    const originalReplaceState = window.history.replaceState
    
    window.history.pushState = function(...args) {
      originalPushState.apply(this, args)
      setTimeout(checkChat, 0)
    }
    
    window.history.replaceState = function(...args) {
      originalReplaceState.apply(this, args)
      setTimeout(checkChat, 0)
    }
    
    return () => {
      window.removeEventListener('popstate', checkChat)
      window.history.pushState = originalPushState
      window.history.replaceState = originalReplaceState
    }
  }, [])

  // Warm up notifications cache on idle
  // (the desktop menu does it on computers, where this bar is hidden)
  const news = unreadCount > 0
  useEffect(() => {
    if (!profile?.id || layoutWidth() >= 768) return
    const t = setTimeout(() => warmNotifications(profile.id, news ? 1 : 0), news ? 300 : 2000)
    return () => clearTimeout(t)
  }, [profile?.id, news])

  if (hideNav) return null

  const navItems = [
    { name: 'Home', href: '/dashboard', icon: Home },
    { name: 'Arena', href: '/challenges', icon: Trophy },
    { name: 'Notifications', href: '/notifications', icon: Bell, badge: unreadCount },
    { name: 'Messages', href: '/messages', icon: Mail, badge: unreadMessages },
  ]

  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    const changedTab = href === '/dashboard' && isPlainClick(e) && openMainFeed()
    if (shownPath === href && pathname === href) {
      e.preventDefault()
      if (changedTab) return
      const scroller = visibleScroller()
      // Already at the top: tapping again refreshes (X does the same)
      if (scroller && scroller.scrollTop <= 2) {
        window.dispatchEvent(new CustomEvent('trackr:pull-refresh'))
        return
      }
      scrollToFeedTop()
      return
    }
    tapTab(e, href)
  }

  return (
    <nav className="mobile-bottom-nav transition-opacity duration-200 md:hidden fixed bottom-0 left-0 right-0 h-[calc(3.35rem+env(safe-area-inset-bottom,0px))] pb-[env(safe-area-inset-bottom,0px)] bg-white/95 dark:bg-black/95 backdrop-blur-md border-t border-[#eff3f4] dark:border-[#2f3336] flex items-center justify-around px-2 z-50 shadow-[0_-4px_20px_rgba(0,0,0,0.03)]">
      {navItems.map((item) => {
        const isActive = shownPath === item.href
        return (
          <Link
            key={item.name}
            href={item.href}
            prefetch={false}
            onClick={(e) => handleNavClick(e, item.href)}
            onTouchStart={() => { 
              try { 
                router.prefetch(item.href) 
                if (item.href === '/notifications' && profile?.id) {
                  prefetchNotifications(profile.id)
                }
              } catch {} 
            }}
            className="flex flex-col items-center justify-center min-w-[50px] h-11 relative active:scale-90 transition-transform"
            aria-label={item.badge ? `${item.name}, ${item.badge} unread` : item.name}
          >
            <div className={`relative flex items-center justify-center px-3.5 py-1 rounded-full transition-colors duration-200 ${
              isActive 
                ? 'text-violet-700 dark:text-violet-300' 
                : 'text-gray-400 hover:text-gray-600 dark:hover:text-gray-200'
            }`}>
              <span aria-hidden="true" data-on={isActive || undefined} className="nav-pill absolute inset-0 rounded-full bg-violet-100/80 dark:bg-violet-950/60" />
              <div className="relative">
                <item.icon className={`w-5 h-5 transition-transform ${isActive ? 'stroke-violet-700 dark:stroke-violet-300 stroke-[2.2]' : 'stroke-[1.8]'}`} />
                {item.badge && item.badge > 0 ? (
                  <span data-nav-dot={item.name} className="nav-dot absolute -top-1 -right-1.5 w-2 h-2 bg-red-500 rounded-full ring-2 ring-white dark:ring-[#0B0A10]" />
                ) : null}
              </div>
            </div>
          </Link>
        )
      })}
      <Link 
        href="/profile"
        prefetch={false}
        onClick={(e) => handleNavClick(e, '/profile')}
        onTouchStart={() => { try { router.prefetch('/profile') } catch {} }}
        className="flex flex-col items-center justify-center min-w-[50px] h-11 active:scale-90 transition-transform"
        aria-label="Profile"
      >
        <div className={`p-0.5 rounded-full transition-opacity ${
          shownPath === '/profile' 
            ? 'ring-2 ring-violet-600 ring-offset-2 dark:ring-offset-[#0B0A10]' 
            : 'opacity-90 hover:opacity-100'
        }`}>
          <img 
            src={stillAvatar(profile?.avatar_url) || `https://ui-avatars.com/api/?name=${profile?.full_name || 'User'}&background=7C3AED&color=fff`} 
            alt="Profile" 
            className="w-6 h-6 rounded-full object-cover"
          />
        </div>
      </Link>
    </nav>
  )
}
