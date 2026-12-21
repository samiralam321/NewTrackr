"use client"

import { useState, useEffect, useRef } from "react"
import { useSearchParams } from "next/navigation"
import { Feed } from "@/components/dashboard/feed"
import { InlinePostComposer } from "@/components/dashboard/inline-post-composer"
import { OpportunitiesFeed } from "@/components/opportunities/opportunities-feed"
import { motion } from "framer-motion"
import { scrollToFeedTop } from "@/lib/utils/scroll"

interface DashboardTabsProps {
  currentUserId?: string
  user?: any
  profile?: any
}

type TabType = "for-you" | "following" | "college" | "opportunities" | "events"

export function DashboardTabs({ currentUserId, user, profile }: DashboardTabsProps) {
  const searchParams = useSearchParams()
  const initialTab = (searchParams.get('feed') || searchParams.get('tab') || 'for-you') as TabType
  const [activeTab, setActiveTab] = useState<TabType>(
    ['for-you', 'following', 'college', 'opportunities', 'events'].includes(initialTab)
      ? initialTab
      : 'for-you'
  )

  const tabsContainerRef = useRef<HTMLDivElement>(null)
  const tabButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({})

  const tabs = [
    { id: "for-you", label: "For You" },
    { id: "following", label: "Following" },
    { id: "college", label: "College" },
    { id: "opportunities", label: "Opportunities" },
    { id: "events", label: "Events" },
  ] as const

  // Automatically scroll the active tab into view if outside the visible viewport
  useEffect(() => {
    const activeEl = tabButtonRefs.current[activeTab]
    if (activeEl && tabsContainerRef.current) {
      activeEl.scrollIntoView({
        behavior: 'smooth',
        inline: 'nearest',
        block: 'nearest'
      })
    }
  }, [activeTab])

  // Sync tab change to URL without full page reload
  const handleTabChange = (tabId: TabType) => {
    setActiveTab(tabId)
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href)
      if (tabId === 'for-you') {
        url.searchParams.delete('feed')
        url.searchParams.delete('tab')
      } else {
        url.searchParams.set('feed', tabId)
      }
      window.history.replaceState({}, '', url.toString())
    }
  }

  // Listen for custom tab switch events (e.g. from Upcoming Hackathons widget)
  useEffect(() => {
    const handleSwitch = (e: Event) => {
      const customEvent = e as CustomEvent
      if (customEvent.detail && ['for-you', 'following', 'college', 'opportunities', 'events'].includes(customEvent.detail)) {
        handleTabChange(customEvent.detail as TabType)
      }
    }

    window.addEventListener('switch-feed-tab', handleSwitch)
    return () => {
      window.removeEventListener('switch-feed-tab', handleSwitch)
    }
  }, [])

  // Phone: the top bar and tabs move with your finger (X behaviour). Scrolling down pushes them
  // up by exactly the distance scrolled, scrolling up pulls them back; when scrolling stops they
  // settle fully shown or fully hidden, so they are never left half over a post.
  useEffect(() => {
    const scroller = document.getElementById("main-feed-container")
    if (!scroller) return
    const root = document.documentElement
    const HIDE = 106 // phone top bar (52) + tab bar (54)
    let offset = 0
    let last = scroller.scrollTop
    let idle: ReturnType<typeof setTimeout> | undefined
    const apply = (snap: boolean) => {
      root.toggleAttribute("data-chrome-snap", snap)
      root.style.setProperty("--chrome-y", `${-offset}px`)
      root.toggleAttribute("data-chrome-hidden", offset >= HIDE)
    }
    const onScroll = () => {
      const y = Math.max(0, scroller.scrollTop)
      offset = Math.min(HIDE, Math.max(0, offset + (y - last)))
      if (y <= 0) offset = 0
      last = y
      apply(false)
      clearTimeout(idle)
      idle = setTimeout(() => {
        offset = offset > HIDE / 2 && scroller.scrollTop > HIDE ? HIDE : 0
        apply(true)
      }, 140)
    }
    scroller.addEventListener("scroll", onScroll, { passive: true })
    return () => {
      clearTimeout(idle)
      scroller.removeEventListener("scroll", onScroll)
      root.style.removeProperty("--chrome-y")
      root.removeAttribute("data-chrome-hidden")
      root.removeAttribute("data-chrome-snap")
    }
  }, [])

  return (
    <div className="w-full">
      {/* X-style tab bar: equal-width tabs with a sliding underline, swipeable on phones */}
      <div
        ref={tabsContainerRef}
        role="tablist"
        aria-label="Feeds"
        className="mobile-chrome sticky top-[52px] md:top-0 z-20 bg-white/85 dark:bg-black/80 backdrop-blur-xl border-b border-[#eff3f4] dark:border-[#2f3336] flex overflow-x-auto overflow-y-hidden no-scrollbar w-full touch-pan-x"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id
          return (
            <button
              key={tab.id}
              ref={(el) => { tabButtonRefs.current[tab.id] = el }}
              role="tab"
              aria-selected={isActive}
              onClick={() => (isActive ? scrollToFeedTop() : handleTabChange(tab.id))}
              className="relative flex-1 min-w-fit h-[53px] px-4 text-[15px] whitespace-nowrap transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.04] cursor-pointer select-none"
            >
              <span className={isActive ? "font-bold text-[#0f1419] dark:text-[#e7e9ea]" : "font-medium text-[#536471] dark:text-[#71767b]"}>
                {tab.label}
              </span>
              {isActive && (
                <motion.span
                  layoutId="feed-tab-underline"
                  className="absolute bottom-0 left-1/2 -translate-x-1/2 h-1 w-[56px] rounded-full bg-[#7C3AED]"
                  transition={{ type: "spring", stiffness: 520, damping: 40 }}
                />
              )}
            </button>
          )
        })}
      </div>

      {/* When in Opportunities mode: Render the dedicated Opportunities Discovery Feed */}
      {activeTab === "opportunities" ? (
        <OpportunitiesFeed currentUserId={currentUserId} />
      ) : (
        <>
          {/* Post Composer for Social Tabs */}
          {/* Phones post from the floating button, like X; the inline box is for wide screens */}
          <div className="hidden md:block">
            <InlinePostComposer user={user} profile={profile} />
          </div>

          {/* Feed Content with Tab Filter */}
          <Feed 
            key={activeTab}
            currentUserIdProp={currentUserId}
            currentUserProfileProp={profile}
            followingOnlyFilter={activeTab === "following"}
            collegeOnlyFilter={activeTab === "college"}
            eventsOnlyFilter={activeTab === "events"}
            sortBy="new" 
          />
        </>
      )}
    </div>
  )
}
