'use client'

/**
 * Keeps the main tabs alive after they are first opened. Next.js throws a page away when you leave it, so every
 * tap on the bottom bar rebuilt the whole screen. Here the page stays in the document, hidden and with its
 * effects paused (React Activity), so going back to it is instant and it is still scrolled where you left it.
 *
 * Tapping the bottom bar glides from one page to the next: the old page stays underneath, fading out, while the new
 * one slides in from the side its icon is on. To start on the very next frame, even on a slow phone:
 *  - a page in the background is "parked": out of view but fully laid out (`content-visibility: hidden`), because
 *    coming back from `display: none` makes the browser work out the whole page again before it can draw anything
 *  - the page's own code (its effects) is only switched on when the glide is over
 *  - only `transform` and `opacity` move, which the graphics chip does by itself. The styles are in globals.css.
 *
 * Each kept page sees the router contexts it was last shown with, otherwise it would try to render the new route.
 */

import { Activity, useContext, useEffect, useLayoutEffect, useRef, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { LayoutRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime"
import { PathnameContext, SearchParamsContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime"
import { KEPT_TABS, clearTabIntent, settleTab, useTabIntent } from "@/lib/nav/tabs"
import { mainFeedWaiting } from "@/lib/nav/main-feed"
import HomeSkeleton from "@/app/(app)/dashboard/loading"
import ArenaSkeleton from "@/app/(app)/challenges/loading"
import NotificationsSkeleton from "@/app/(app)/notifications/loading"
import MessagesSkeleton from "@/app/(app)/messages/loading"
import ProfileSkeleton from "@/app/(app)/profile/loading"
import ExploreSkeleton from "@/app/(app)/explore/loading"

const SKELETONS: Record<string, React.ComponentType> = {
  "/dashboard": HomeSkeleton,
  "/challenges": ArenaSkeleton,
  "/notifications": NotificationsSkeleton,
  "/messages": MessagesSkeleton,
  "/profile": ProfileSkeleton,
  "/explore": ExploreSkeleton,
}

/** Left to right as in the bottom bar: which side a page comes in from */
const ORDER = ["/dashboard", "/challenges", "/notifications", "/messages", "/profile"]

/** What is on screen: a kept tab (its path), any other page ("page"), or the skeleton of a tab that is loading */
const PAGE = "page"
const WAIT = "wait:"
type Motion = { from: string; to: string; way: number }

function wayBetween(from: string, to: string) {
  const a = ORDER.indexOf(from.replace(WAIT, "")), b = ORDER.indexOf(to.replace(WAIT, ""))
  return a < 0 || b < 0 ? 0 : Math.sign(b - a)
}

/** Pages whose numbers come from the server: refreshed quietly after they are shown again. */
const SERVER_DATA = ["/profile", "/challenges"]
const REFRESH_AFTER = 10_000

type Slot = {
  path: string
  version: number
  layout: React.ContextType<typeof LayoutRouterContext>
  search: React.ContextType<typeof SearchParamsContext>
}

/** A kept page is rebuilt when the link asks for something other than what it is showing. */
function needsRebuild(path: string, was: string, now: string) {
  if (was === now) return false
  return now !== "" || path === "/messages" // an open chat goes back to the list when Messages is tapped
}

// The server draws no kept pages, so there is nothing to do there
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect

const undoHide = (el: HTMLElement) => { if (el.style.display === "none") el.style.removeProperty("display") }

export function TabKeeper({ children, tabs = KEPT_TABS }: { children: React.ReactNode; tabs?: string[] }) {
  const layout = useContext(LayoutRouterContext)
  const search = useContext(SearchParamsContext)
  const pathname = usePathname()
  const router = useRouter()
  const intent = useTabIntent()
  const [slots, setSlots] = useState<Slot[]>([])
  const [lastPath, setLastPath] = useState(pathname)

  const isTab = tabs.includes(pathname)
  let current = slots
  let fresh = false // the page was made just now, so it has to run straight away
  if (isTab) {
    const old = slots.find(s => s.path === pathname)
    if (!old) {
      fresh = true
      current = [...slots, { path: pathname, version: 0, layout, search }]
    } else if (old.layout !== layout || old.search !== search) {
      const arriving = lastPath !== pathname
      const rebuild = arriving && needsRebuild(pathname, old.search?.toString() ?? "", search?.toString() ?? "")
      fresh = rebuild
      const next = { ...old, layout, search, version: old.version + (rebuild ? 1 : 0) }
      current = slots.map(s => (s === old ? next : s))
    }
  }
  if (current !== slots) setSlots(current)
  if (lastPath !== pathname) setLastPath(pathname)

  const waiting = intent !== null && intent !== pathname && !current.some(s => s.path === intent)

  const base = isTab ? pathname : PAGE
  const exists = (v: string) => v === PAGE ? !isTab : v.startsWith(WAIT) || current.some(s => s.path === v)
  const [lastView, setLastView] = useState(base)
  const [motion, setMotion] = useState<Motion | null>(null)
  let moving = motion
  let view = intent === null || intent === pathname ? base : intent
  // A tab that was never opened: its skeleton glides in, and the page takes over once that has arrived
  if (waiting) view = SKELETONS[intent] ? WAIT + intent : exists(lastView) ? lastView : base
  else if (lastView === WAIT + view && moving?.to === lastView) view = lastView
  if (view !== lastView) {
    // Only taps glide. Back, Forward and links inside a page have their own movement or none.
    const glide = (intent !== null || lastView.startsWith(WAIT)) && exists(lastView) && !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    moving = glide ? { from: lastView, to: view, way: wayBetween(lastView, view) } : null
    setLastView(view)
    setMotion(moving)
  }

  // The page whose code is running. It follows the page on screen, but not in the middle of a glide.
  const [awake, setAwake] = useState(base)
  let runs = awake
  if (fresh || view === PAGE) runs = base
  else if (view.startsWith(WAIT)) runs = !waiting ? base : moving && exists(awake) ? awake : ""
  else if (!moving || !exists(awake) || (view === "/dashboard" && mainFeedWaiting())) runs = view
  if (runs !== awake) setAwake(runs)

  // Normally the end of the animation clears this; the timer is for a page that went to the background meanwhile
  useEffect(() => {
    if (!motion) return
    const t = setTimeout(() => setMotion(null), 900)
    return () => clearTimeout(t)
  }, [motion])

  // React hides a page that is switched off with `display: none`, and does so again whenever something in it changes,
  // even in the middle of a glide. It is parked already and must stay laid out, so that is undone before the next frame.
  const root = useRef<HTMLDivElement>(null)
  const keepLaidOut = useRef<MutationObserver | null>(null)
  useIsoLayoutEffect(() => {
    const keep = keepLaidOut.current ??= new MutationObserver(list => list.forEach(m => undoHide(m.target as HTMLElement)))
    root.current?.querySelectorAll<HTMLElement>(":scope > .tab-page > .tab-body").forEach(el => {
      undoHide(el)
      keep.observe(el, { attributes: true, attributeFilter: ["style"] }) // the same element twice counts once
    })
  })
  useEffect(() => () => { keepLaidOut.current?.disconnect(); keepLaidOut.current = null }, [])

  const layer = (v: string) => {
    const way = moving?.to === v ? "in" : moving?.from === v ? "out" : undefined
    return {
      className: "tab-page",
      "data-motion": way,
      "data-way": way && moving!.way,
      "data-parked": (!way && view !== v && view !== WAIT + v) || undefined,
      onAnimationEnd: (e: React.AnimationEvent) => {
        if (e.target === e.currentTarget && e.animationName.startsWith("tab-in")) setMotion(null) // not as a transition: that would wait for the router
      },
    }
  }
  const skeletons = [...new Set([view, moving?.from])].filter((v): v is string => !!v?.startsWith(WAIT))

  useEffect(() => { settleTab(pathname) }, [pathname])

  // Back/Forward always wins over a tap that is still loading
  useEffect(() => {
    window.addEventListener("popstate", clearTabIntent)
    return () => window.removeEventListener("popstate", clearTabIntent)
  }, [])

  // Leaving the Arena in the middle of a quiz ends it, a paused timer would be unfair
  useEffect(() => {
    if (pathname === "/challenges") return
    if (!document.querySelector("[data-arena-live]")) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSlots(all => all.filter(s => s.path !== "/challenges"))
  }, [pathname])

  const loadedAt = useRef<Record<string, number>>({})
  const seen = useRef<string | null>(null)
  useEffect(() => {
    const returning = seen.current !== pathname
    seen.current = pathname
    if (!SERVER_DATA.includes(pathname)) return
    const at = loadedAt.current[pathname]
    loadedAt.current[pathname] = Date.now()
    if (!returning || !at || Date.now() - at < REFRESH_AFTER || !navigator.onLine) return
    const t = setTimeout(() => router.refresh(), 400) // after the tap has been drawn
    return () => clearTimeout(t)
  }, [pathname, router])

  return (
    <div ref={root} className="relative flex-1 min-h-0 w-full overflow-hidden">
      {current.map(s => (
        <div key={s.path} {...layer(s.path)}>
          <Activity key={s.version} mode={runs === s.path ? "visible" : "hidden"}>
            <div className="tab-body">
              <LayoutRouterContext.Provider value={s.layout}>
                <PathnameContext.Provider value={s.path}>
                  <SearchParamsContext.Provider value={s.search}>{children}</SearchParamsContext.Provider>
                </PathnameContext.Provider>
              </LayoutRouterContext.Provider>
            </div>
          </Activity>
        </div>
      ))}
      {!isTab && (
        <div key={PAGE} {...layer(PAGE)}>
          <Activity mode={runs === PAGE ? "visible" : "hidden"}><div className="tab-body">{children}</div></Activity>
        </div>
      )}
      {skeletons.map(v => {
        const Skeleton = SKELETONS[v.slice(WAIT.length)]
        return <div key={v} {...layer(v)}><div className="tab-body"><Skeleton /></div></div>
      })}
    </div>
  )
}
