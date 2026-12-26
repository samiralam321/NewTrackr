"use client"

import { memo, startTransition, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { useSearchParams } from "next/navigation"
import { AiToday } from "@/components/dashboard/ai-today"
import { Feed } from "@/components/dashboard/feed"
import { InlinePostComposer } from "@/components/dashboard/inline-post-composer"
import { FeedListSkeleton } from "@/components/dashboard/dashboard-skeleton"
import { useIsPhone } from "@/components/dashboard/post-menu"
import { OpportunitiesFeed } from "@/components/opportunities/opportunities-feed"
import { SwipePager } from "@/components/ui/swipe-pager"
import { StreakNudge } from "@/components/streak/tick-progress"
import { TabBar } from "@/components/ui/tab-bar"
import { scrollToFeedTop } from "@/lib/utils/scroll"
import type { FirstPosts } from "@/lib/feed/timeline"
import { noteMainFeed, onOpenMainFeed } from "@/lib/nav/main-feed"

interface DashboardTabsProps {
  currentUserId?: string
  user?: any
  profile?: any
  /** The newest posts, when the page was opened (not when it is loaded again behind the scenes) */
  first?: FirstPosts | null
}

const TABS = [
  { id: "for-you", label: "For You" },
  { id: "following", label: "Following" },
  { id: "college", label: "College" },
  { id: "opportunities", label: "Opportunities" },
  { id: "ai", label: "AI Today" },
] as const
type TabType = (typeof TABS)[number]["id"]
const isTab = (id: unknown): id is TabType => TABS.some(t => t.id === id)

/** One tab's list. Memoised, so switching tabs never redraws the lists that did not change. */
const Panel = memo(function Panel({ id, currentUserId, user, profile, first }: { id: TabType } & DashboardTabsProps) {
  const phone = useIsPhone()
  if (id === "opportunities") return <OpportunitiesFeed currentUserId={currentUserId} />
  if (id === "ai") return <AiToday />
  return (
    <>
      {/* Phones post from the floating button, like X; the inline box is for wide screens */}
      {!phone && (
        <div className="hidden md:block">
          <InlinePostComposer user={user} profile={profile} />
        </div>
      )}
      {id === "for-you" && <StreakNudge profile={profile} />}
      <Feed
        currentUserIdProp={currentUserId}
        first={id === "for-you" ? first : null}
        followingOnlyFilter={id === "following"}
        collegeOnlyFilter={id === "college"}
        sortBy="new"
      />
    </>
  )
})

export function DashboardTabs({ currentUserId, user, profile, first }: DashboardTabsProps) {
  const [came] = useState(first)
  const searchParams = useSearchParams()
  const asked = searchParams.get('feed') || searchParams.get('tab')
  const initialTab = asked === 'events' ? 'ai' : asked // the tab that was here before
  const [activeTab, setActiveTab] = useState<TabType>(isTab(initialTab) ? initialTab : 'for-you')
  const active = useRef(activeTab)
  const index = TABS.findIndex(t => t.id === activeTab)

  const barRef = useRef<HTMLDivElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const instantRef = useRef(false)

  // A tab is loaded once and stays, each at its own place. When a tab has been open for a moment its neighbours
  // are loaded too, so a swipe shows real posts straight away.
  const [opened, setOpened] = useState<TabType[]>([activeTab])
  // Drawn in the background, so the slide to a tab that is opened for the first time does not wait for its list
  useEffect(() => { startTransition(() => setOpened(list => (list.includes(activeTab) ? list : [...list, activeTab]))) }, [activeTab])
  useEffect(() => {
    const t = setTimeout(() => startTransition(() => setOpened(list => {
      const near = [TABS[index + 1]?.id, TABS[index - 1]?.id].filter(id => id && !list.includes(id))
      return near.length ? [...list, ...near] : list
    })), 1200)
    return () => clearTimeout(t)
  }, [index])

  const openTab = useCallback((id: TabType) => {
    active.current = id
    setActiveTab(id)
  }, [])

  // Keep the address in step, after the slide has finished: changing it makes the router do some work
  useEffect(() => {
    const t = setTimeout(() => {
      if (window.location.pathname !== '/dashboard') return
      const url = new URL(window.location.href)
      url.searchParams.delete('tab')
      if (activeTab === 'for-you') url.searchParams.delete('feed')
      else url.searchParams.set('feed', activeTab)
      if (url.href !== window.location.href) window.history.replaceState({}, '', url.toString())
    }, 450)
    return () => clearTimeout(t)
  }, [activeTab])

  useLayoutEffect(() => noteMainFeed(activeTab === 'for-you'), [activeTab])

  // AI Today is for reading: no pencil and no Tracky over it on phones. They are back on every other tab and page.
  useLayoutEffect(() => {
    if (activeTab !== 'ai') return
    document.documentElement.setAttribute('data-reading', '')
    return () => document.documentElement.removeAttribute('data-reading')
  }, [activeTab])

  // The Home button always leads to For You
  useLayoutEffect(() => onOpenMainFeed(returning => {
    if (active.current === "for-you") return false
    instantRef.current = returning
    openTab("for-you")
    return true
  }), [openTab])

  // Other parts of the page can open a tab (e.g. the Upcoming Hackathons widget)
  useEffect(() => {
    const onSwitch = (e: Event) => { const id = (e as CustomEvent).detail; if (isTab(id)) openTab(id) }
    window.addEventListener('switch-feed-tab', onSwitch)
    return () => window.removeEventListener('switch-feed-tab', onSwitch)
  }, [openTab])

  // Phone: hide the top bar and tabs once you have clearly scrolled down, bring them back as soon
  // as you clearly scroll up or swipe to another tab. The slide itself is a CSS transition, so it runs on the
  // compositor and stays smooth during Android's fling scrolling.
  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    const root = document.documentElement
    const HIDE_AFTER = 106 // never hide while the header area itself is still in view
    const INTENT = 28 // px of travel in one direction before it toggles
    let list: HTMLElement | null = null
    let last = 0
    let travel = 0
    let hidden = root.hasAttribute("data-chrome-hidden") // back after a restart, with the bars out of the way
    let frame = 0
    const set = (next: boolean) => {
      if (next === hidden) return
      hidden = next
      root.toggleAttribute("data-chrome-hidden", next)
    }
    const onScroll = (e: Event) => {
      const el = e.target as HTMLElement
      if (el.dataset.pager) { travel = 0; set(false); return } // moving sideways
      if (!el.hasAttribute("data-active-scroller")) return
      if (el !== list) { list = el; last = el.scrollTop; travel = 0; return }
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        const y = el.scrollTop
        const delta = y - last
        last = y
        if (y <= HIDE_AFTER) { travel = 0; set(false); return }
        // restart the count whenever the direction changes
        travel = (delta > 0) === (travel > 0) ? travel + delta : delta
        if (travel > INTENT) set(true)
        else if (travel < -INTENT) set(false)
      })
    }
    // Scroll events don't bubble, but they can be caught on the way down
    box.addEventListener("scroll", onScroll, { passive: true, capture: true })
    return () => {
      cancelAnimationFrame(frame)
      box.removeEventListener("scroll", onScroll, { capture: true })
      root.removeAttribute("data-chrome-hidden")
    }
  }, [])

  const panels = useMemo(() => TABS.map(t => opened.includes(t.id)
    ? <Panel key={t.id} id={t.id} currentUserId={currentUserId} user={user} profile={profile} first={came} />
    : <FeedListSkeleton key={t.id} count={4} />
  ), [opened, currentUserId, user, profile, came])

  return (
    <>
      <TabBar
        tabs={TABS}
        value={activeTab}
        onChange={openTab}
        onReselect={scrollToFeedTop}
        label="Feeds"
        barRef={barRef}
        className="mobile-chrome absolute! md:relative! top-[52px] md:top-0 inset-x-0 md:pr-12 md:[&>button]:h-[60px] md:[&>button]:px-3 lg:[&>button]:px-1.5 xl:[&>button]:px-3 md:[&>button]:text-[16px] lg:[&>button]:text-[15px] xl:[&>button]:text-[16px] z-20 bg-white/85 dark:bg-black/80 backdrop-blur-xl border-b border-[#eff3f4] dark:border-[#2f3336]"
      />
      <div ref={boxRef} className="flex-1 min-h-0">
        <SwipePager index={index} onIndexChange={i => openTab(TABS[i].id)} barRef={barRef} instantRef={instantRef} panelClassName="pt-[106px] md:pt-0">
          {panels}
        </SwipePager>
      </div>
    </>
  )
}
