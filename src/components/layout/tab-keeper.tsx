'use client'

/**
 * Keeps the main tabs alive after they are first opened. Next.js throws a page away when you leave it, so every
 * tap on the bottom bar rebuilt the whole screen. Here the page stays in the document, hidden and with its
 * effects paused (React Activity), so going back to it is instant and it is still scrolled where you left it.
 *
 * Each kept page sees the router contexts it was last shown with, otherwise it would try to render the new route.
 */

import { Activity, useContext, useEffect, useRef, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { LayoutRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime"
import { PathnameContext, SearchParamsContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime"
import { KEPT_TABS, clearTabIntent, settleTab, useTabIntent } from "@/lib/nav/tabs"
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
  if (isTab) {
    const old = slots.find(s => s.path === pathname)
    if (!old) {
      current = [...slots, { path: pathname, version: 0, layout, search }]
    } else if (old.layout !== layout || old.search !== search) {
      const arriving = lastPath !== pathname
      const rebuild = arriving && needsRebuild(pathname, old.search?.toString() ?? "", search?.toString() ?? "")
      const next = { ...old, layout, search, version: old.version + (rebuild ? 1 : 0) }
      current = slots.map(s => (s === old ? next : s))
    }
  }
  if (current !== slots) setSlots(current)
  if (lastPath !== pathname) setLastPath(pathname)

  const shown = intent ?? pathname
  const waiting = intent !== null && intent !== pathname && !current.some(s => s.path === intent)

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

  const pages = (
    <>
      {current.map(s => (
        <Activity key={`${s.path}:${s.version}`} mode={(waiting ? pathname : shown) === s.path ? "visible" : "hidden"}>
          <LayoutRouterContext.Provider value={s.layout}>
            <PathnameContext.Provider value={s.path}>
              <SearchParamsContext.Provider value={s.search}>{children}</SearchParamsContext.Provider>
            </PathnameContext.Provider>
          </LayoutRouterContext.Provider>
        </Activity>
      ))}
      {!isTab && (
        <Activity key="page" mode={waiting || shown === pathname ? "visible" : "hidden"}>{children}</Activity>
      )}
    </>
  )

  return <Waiting path={waiting ? intent : null}>{pages}</Waiting>
}

/** While a tab that was never opened is loading: the old page for a blink, then the new page's skeleton. */
function Waiting({ path, children }: { path: string | null; children: React.ReactNode }) {
  const [late, setLate] = useState<string | null>(null)
  useEffect(() => {
    if (!path) return
    const t = setTimeout(() => setLate(path), 90)
    return () => { clearTimeout(t); setLate(null) }
  }, [path])
  const Skeleton = path && late === path ? SKELETONS[path] : undefined
  return (
    <>
      <Activity mode={Skeleton ? "hidden" : "visible"}>{children}</Activity>
      {Skeleton && <Skeleton />}
    </>
  )
}
