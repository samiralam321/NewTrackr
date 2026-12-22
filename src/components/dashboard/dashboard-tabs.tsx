"use client"

import { Activity, memo, useState, useEffect, useLayoutEffect, useRef } from "react"
import { useSearchParams } from "next/navigation"
import { Feed } from "@/components/dashboard/feed"
import { InlinePostComposer } from "@/components/dashboard/inline-post-composer"
import { OpportunitiesFeed } from "@/components/opportunities/opportunities-feed"
import { motion } from "framer-motion"
import { scrollToFeedTop, visibleScroller } from "@/lib/utils/scroll"
import { onOpenMainFeed } from "@/lib/nav/main-feed"

interface DashboardTabsProps {
  currentUserId?: string
  user?: any
  profile?: any
}

type TabType = "for-you" | "following" | "college" | "opportunities" | "events"

/** One tab's list. Memoised, so switching tabs never redraws the lists that did not change. */
const Panel = memo(function Panel({ id, currentUserId, profile }: { id: TabType; currentUserId?: string; profile?: DashboardTabsProps["profile"] }) {
  if (id === "opportunities") return <OpportunitiesFeed currentUserId={currentUserId} />
  return (
    <Feed
      currentUserIdProp={currentUserId}
      currentUserProfileProp={profile}
      followingOnlyFilter={id === "following"}
      collegeOnlyFilter={id === "college"}
      eventsOnlyFilter={id === "events"}
      sortBy="new"
    />
  )
})

export function DashboardTabs({ currentUserId, user, profile }: DashboardTabsProps) {
  const searchParams = useSearchParams()
  const initialTab = (searchParams.get('feed') || searchParams.get('tab') || 'for-you') as TabType
  const [activeTab, setActiveTab] = useState<TabType>(
    ['for-you', 'following', 'college', 'opportunities', 'events'].includes(initialTab)
      ? initialTab
      : 'for-you'
  )

  // Tabs stay alive once opened, each at its own place, so going back to one is instant
  const [opened, setOpened] = useState<TabType[]>([activeTab])
  if (!opened.includes(activeTab)) setOpened([...opened, activeTab])
  const shownTab = useRef(activeTab)
  const places = useRef<Partial<Record<TabType, number>>>({})
  const panels = useRef<HTMLDivElement>(null)
  const settleChrome = useRef<() => void>(() => {})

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
    const bar = tabsContainerRef.current
    if (!activeEl || !bar) return
    // Only the bar moves sideways: scrollIntoView would also stop the feed's own scrolling
    const left = activeEl.offsetLeft
    const right = left + activeEl.offsetWidth
    if (left < bar.scrollLeft) bar.scrollTo({ left, behavior: 'smooth' })
    else if (right > bar.scrollLeft + bar.clientWidth) bar.scrollTo({ left: right - bar.clientWidth, behavior: 'smooth' })
  }, [activeTab])

  // Sync tab change to URL without full page reload
  const handleTabChange = (tabId: TabType) => {
    if (tabId !== shownTab.current) places.current[shownTab.current] = visibleScroller()?.scrollTop ?? 0
    setActiveTab(tabId)
    if (window.location.pathname === '/dashboard') {
      const url = new URL(window.location.href)
      if (tabId === 'for-you') {
        url.searchParams.delete('feed')
        url.searchParams.delete('tab')
      } else {
        url.searchParams.set('feed', tabId)
      }
      if (url.href !== window.location.href) window.history.replaceState({}, '', url.toString())
    }
  }

  // Before the new tab is painted: put it back where it was left, with the bars in view
  useLayoutEffect(() => {
    if (shownTab.current === activeTab) return
    shownTab.current = activeTab
    const scroller = visibleScroller()
    if (scroller) scroller.scrollTop = places.current[activeTab] ?? 0
    settleChrome.current()
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    panels.current?.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: 140, easing: "ease-out" })
  }, [activeTab])

  // The Home button always leads to For You
  useLayoutEffect(() => onOpenMainFeed(() => {
    if (shownTab.current === "for-you") return false
    handleTabChange("for-you")
    return true
  }), [])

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

  // Phone: hide the top bar and tabs once you have clearly scrolled down, bring them back as soon
  // as you clearly scroll up. The slide itself is a CSS transition, so it runs on the compositor
  // and stays smooth during Android's fling scrolling (moving it from JS on every scroll event
  // lagged a frame behind the page and flickered).
  useEffect(() => {
    const scroller = visibleScroller()
    if (!scroller) return
    const root = document.documentElement
    const HIDE_AFTER = 106 // never hide while the header area itself is still in view
    const INTENT = 28 // px of travel in one direction before it toggles
    let last = scroller.scrollTop
    let travel = 0
    let hidden = false
    let frame = 0
    const set = (next: boolean) => {
      if (next === hidden) return
      hidden = next
      root.toggleAttribute("data-chrome-hidden", next)
    }
    const onScroll = () => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        const y = scroller.scrollTop
        const delta = y - last
        last = y
        if (y <= HIDE_AFTER) { travel = 0; set(false); return }
        // restart the count whenever the direction changes
        travel = (delta > 0) === (travel > 0) ? travel + delta : delta
        if (travel > INTENT) set(true)
        else if (travel < -INTENT) set(false)
      })
    }
    settleChrome.current = () => { last = scroller.scrollTop; travel = 0; set(false) }
    scroller.addEventListener("scroll", onScroll, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      settleChrome.current = () => {}
      scroller.removeEventListener("scroll", onScroll)
      root.removeAttribute("data-chrome-hidden")
    }
  }, [])

  return (
    <div className="w-full">
      {/* X-style tab bar: equal-width tabs with a sliding underline, swipeable on phones */}
      <div
        ref={tabsContainerRef}
        role="tablist"
        aria-label="Feeds"
        className="mobile-chrome sticky top-[52px] md:top-0 z-20 shrink-0 bg-white/85 dark:bg-black/80 backdrop-blur-xl border-b border-[#eff3f4] dark:border-[#2f3336] flex overflow-x-auto overflow-y-hidden no-scrollbar w-full touch-pan-x"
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
                  className="absolute bottom-0 left-1/2 -translate-x-1/2 h-1 w-[56px] rounded-full bg-violet-600"
                  transition={{ type: "spring", stiffness: 520, damping: 40 }}
                />
              )}
            </button>
          )
        })}
      </div>

      <div ref={panels}>
        {/* Phones post from the floating button, like X; the inline box is for wide screens */}
        <Activity mode={activeTab === "opportunities" ? "hidden" : "visible"}>
          <div className="hidden md:block">
            <InlinePostComposer user={user} profile={profile} />
          </div>
        </Activity>
        {opened.map(id => (
          <Activity key={id} mode={id === activeTab ? "visible" : "hidden"}>
            <Panel id={id} currentUserId={currentUserId} profile={profile} />
          </Activity>
        ))}
      </div>
    </div>
  )
}
