'use client'

/**
 * Coming back to the installed app exactly where you left it. Android closes apps in the background to free memory;
 * a website can't prevent that, but it can make the restart hard to notice:
 *
 *  - when the app goes to the background, the place is written down on this phone: the page, the post at the top of
 *    the screen, the open tab, comments or post box, and a "picture" of the screen (its HTML, trimmed to what is near)
 *  - RESUME_SCRIPT (resume-script.ts, in <head>) shows that picture before anything else is ready. It is only looked at and scrolled
 *  - once the real page underneath stands at the same post, the picture is taken away (`comeBack`)
 *
 * The page itself comes from the service worker's saved copy (public/sw.js). Everything belongs to one account and is
 * thrown away when someone signs out or another account signs in. Messages and the Arena are never pictured.
 */

import { useLayoutEffect, useEffect, useRef } from "react"
import { usePathname } from "next/navigation"
import { visibleMains } from "@/lib/utils/scroll"
import { isPhoneLayout, pageZoom } from "@/lib/layout-width"
import { signedOut } from "@/lib/person"
import { COPY, PICTURE, PLACE } from "@/lib/resume-script"
import { keptThread, seedThread, type KeptThread, type ThreadComment } from "@/lib/comments"
import type { Post } from "@/lib/supabase/types"

/** The post (or comment, notification) at the top of the screen and how far below the edge it stands */
type Spot = { id?: string; top: number }
type Place = {
  path: string
  uid: string
  at: number
  spot: Spot
  tab?: string
  bars?: boolean
  comments?: { post: Post; spot: Spot; replyTo?: ThreadComment }
  thread?: { id: string; data: KeptThread }
  compose?: boolean
}
type Back = Window & {
  __trackrBack?: Place
  /** Back was pressed on the page that was brought back: on to Home */
  __trackrHome?: () => void
  /** What a finger did on the picture so far */
  __trackrHold?: { touched: boolean; down: boolean; at: number }
  __trackrTap?: { x: number; y: number; at: number }
}
const win = () => window as Back

const VIEW = "[data-comments-scroll]"

/** The place this start came back to, or null for a normal start */
export const cameBack = (): Place | null => (typeof window === "undefined" ? null : win().__trackrBack ?? null)

/** Just back: a list that loads again must not push what is being read */
export const justBack = () => !!cameBack() && performance.now() < 30_000

export const isInstalled = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true

// ---- What is open ----

const tabs: Record<string, string> = {}
const opened: { comments?: () => Place["comments"] | null; compose?: () => boolean } = {}
/** The comments screen and the post box say how to find out whether they are open */
export function noteOpen<K extends keyof typeof opened>(what: K, ask: (typeof opened)[K]) {
  opened[what] = ask
  return () => { if (opened[what] === ask) delete opened[what] }
}

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect
/** Remembers the open tab of a page, and opens it again after a restart. `open` must not slide there. */
export function useKeptTab(tab: string, open: (tab: string) => void) {
  const path = usePathname()
  const run = useRef(open)
  useIsoLayoutEffect(() => { run.current = open })
  useIsoLayoutEffect(() => {
    const back = cameBack()
    if (back?.tab && back.path.split("?")[0] === path) run.current(back.tab)
  }, [path])
  useEffect(() => { tabs[path] = tab }, [path, tab])
}

// ---- Leaving ----

const inOpenTab = (el: Element) => !el.closest("[role=tabpanel]:not([data-open-panel])")
/** The items of a list, without those of tabs that are not open */
const lines = (scroller: Element) => Array.from(scroller.querySelectorAll<HTMLElement>("[data-keep]")).filter(inOpenTab)

/** The first item that is really in view, below bars that lie over the list */
function spotOf(scroller: HTMLElement | null | undefined): Spot {
  if (!scroller) return { top: 0 }
  const box = scroller.getBoundingClientRect(), zoom = pageZoom()
  if (scroller.scrollTop > 4) for (const el of lines(scroller)) {
    const r = el.getBoundingClientRect()
    if (r.width && r.bottom > box.top + Math.min(130, box.height / 3)) return { id: el.dataset.keep, top: Math.round((r.top - box.top) / zoom * 10) / 10 }
  }
  return { top: Math.round(scroller.scrollTop) }
}

export const spotOnScreen = () => spotOf(visibleMains()[0])

const PICTURED = /^\/(dashboard|profile|post|notifications|explore|leaderboard|saved)(\/|\?|$)/
const MAX_PICTURE = 400_000

/** The screen as HTML: what is on it and a bit around it. Whatever is further away becomes an empty box of the same height. */
function picture(): string | null {
  const shell = document.querySelector<HTMLElement>("[data-app-shell]")
  if (!shell) return null
  const zoom = pageZoom(), high = window.innerHeight
  const copyOf = (el: Element): Node | null => {
    if (el.matches("script,style,iframe,video,canvas,[data-parked],[inert],[role=tabpanel]:not([data-open-panel]),img[src^='blob:']")) return null
    const svg = el.namespaceURI !== "http://www.w3.org/1999/xhtml"
    const r = svg ? null : el.getBoundingClientRect()
    if (r && !el.getClientRects().length) return null
    const copy = el.tagName === "MAIN" ? document.createElement("div") : (el.cloneNode(false) as HTMLElement)
    if (el.tagName === "MAIN") for (const a of Array.from(el.attributes)) copy.setAttribute(a.name, a.value)
    if (svg) { el.childNodes.forEach(n => copy.appendChild(n.cloneNode(true))); return copy }
    const from = el as HTMLElement, to = copy as HTMLElement
    for (const name of ["id", "href", "contenteditable", "autofocus", "for", "name", "aria-live", "role"]) to.removeAttribute(name)
    if (from.dataset.keep && r && (r.bottom < -high * 1.5 || r.top > high * 2.5)) {
      to.style.cssText += `;box-sizing:border-box;height:${r.height / zoom}px;content-visibility:visible`
      return to
    }
    if (from.classList.contains("feed-item")) to.style.contentVisibility = "visible"
    if (from.scrollTop > 0) to.dataset.top = String(from.scrollTop)
    if (from.scrollLeft > 0 && !from.dataset.pager) to.dataset.left = String(from.scrollLeft)
    if (from.dataset.underline !== undefined) to.style.transform = getComputedStyle(from).transform
    if (el instanceof HTMLImageElement) { to.setAttribute("loading", "eager"); to.setAttribute("decoding", "sync") }
    if (el instanceof HTMLTextAreaElement) { to.textContent = el.value; return to }
    if (el instanceof HTMLInputElement) { to.setAttribute("value", ["password", "file"].includes(el.type) ? "" : el.value); return to }
    el.childNodes.forEach(n => {
      const c = n.nodeType === Node.TEXT_NODE ? n.cloneNode() : n instanceof Element ? copyOf(n) : null
      if (c) to.appendChild(c)
    })
    return to
  }
  const html = (copyOf(shell) as HTMLElement | null)?.outerHTML
  return html && html.length < MAX_PICTURE ? html : null
}

/** Writes down where you are. Runs when the app goes to the background; if the phone's storage is full it is simply not kept. */
export function rememberPlace(uid: string | undefined) {
  if (!uid || signedOut() || !isInstalled() || document.getElementById(COPY)) return
  const { pathname, search } = window.location
  const comments = opened.comments?.() ?? undefined
  const post = comments?.post.id ?? /^\/post\/([\w-]+)$/.exec(pathname)?.[1]
  const data = post ? keptThread(post) : null
  const place: Place = {
    path: pathname + search, uid, at: Date.now(), spot: spotOnScreen(), tab: tabs[pathname],
    bars: document.documentElement.hasAttribute("data-chrome-hidden"),
    comments: comments && { ...comments, spot: spotOf(document.querySelector<HTMLElement>(VIEW)) },
    thread: post && data ? { id: post, data } : undefined,
    compose: opened.compose?.(),
  }
  try {
    localStorage.removeItem(PICTURE)
    localStorage.setItem(PLACE, JSON.stringify(place))
    const html = isPhoneLayout() && PICTURED.test(pathname) ? picture() : null
    if (html) localStorage.setItem(PICTURE, JSON.stringify({ at: place.at, html }))
  } catch {}
}

// ---- Coming back ----

const nextFrame = () => new Promise(done => requestAnimationFrame(done))
const inSight = (el: Element) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth }

/** Puts `spot` back where it was. True when it stands there, "gone" when this list can't show it. */
function putBack(scroller: HTMLElement, spot: Spot): boolean {
  const was = scroller.scrollTop
  if (spot.id) {
    const el = lines(scroller).find(x => x.dataset.keep === spot.id)
    if (!el) return false
    const off = (el.getBoundingClientRect().top - scroller.getBoundingClientRect().top) / pageZoom() - spot.top
    if (Math.abs(off) < 1) return true
    scroller.scrollTo({ top: was + off, behavior: "instant" })
    return Math.abs(scroller.scrollTop - was) < 1 // nothing more to scroll: as near as it gets
  }
  if (Math.abs(was - spot.top) < 1) return true
  scroller.scrollTo({ top: spot.top, behavior: "instant" })
  return false
}

/**
 * Brings the page to `spot` and holds it there while pictures, fonts and newer posts come in, then lets go. Lets go at
 * once when the person touches, scrolls, types, presses Back or opens another page.
 */
export function comeBack(spot: Spot, place: Place | null): () => void {
  const root = document.documentElement
  const path = window.location.pathname
  const shot = document.getElementById(COPY)
  const began = performance.now()
  let over = false
  // A finger on the picture moves the picture; the page follows it
  const hold = win().__trackrHold ?? { touched: false, down: false, at: 0 }

  const STOPS = ["pointerdown", "touchstart", "wheel", "keydown"]
  const stop = () => {
    if (over) return
    over = true
    shot?.remove()
    for (const n of STOPS) window.removeEventListener(n, onUser, true)
    window.removeEventListener("popstate", stop, true)
  }
  const onUser = (e: Event) => { if (!shot?.isConnected || e.type === "keydown") stop() }
  for (const n of STOPS) window.addEventListener(n, onUser, { capture: true, passive: true })
  window.addEventListener("popstate", stop, true)

  // In the picture the lists are scrolled by the person; what it shows now is where the page has to be
  const copyOf = (which: "page" | "comments") => {
    const all = Array.from(shot?.querySelectorAll<HTMLElement>(which === "comments" ? VIEW : "[data-active-scroller],[data-top]") ?? [])
    return which === "comments" ? all[0] : all.find(el => !el.closest(VIEW) && el.querySelector("[data-keep]"))
  }
  const wanted = (which: "page" | "comments", saved: Spot) => {
    const copy = hold.touched ? copyOf(which) : null
    return copy ? spotOf(copy) : saved
  }

  const run = async () => {
    let steady = 0
    let placedAt = 0
    let readyAt = 0 // since when the page has something to show
    while (!over) {
      await nextFrame()
      if (over) return
      if (window.location.pathname !== path) return stop()
      const now = performance.now()
      const main = visibleMains()[0]
      let there = !!main && putBack(main, wanted("page", spot))
      let isOpen = true // what was open on top is open again
      if (place?.comments) {
        const list = document.querySelector<HTMLElement>(VIEW)
        const open = !!list?.closest('[data-state="open"]') && getComputedStyle(list.closest<HTMLElement>("[data-state]")!).visibility === "visible"
        isOpen = open && (!place.comments.spot.id || lines(list!).length > 0)
        there = open && putBack(list!, wanted("comments", place.comments.spot)) && there
      }
      if (place?.compose) { isOpen = !!opened.compose?.(); there = there && isOpen }
      steady = there ? steady + 1 : 0
      if (shot?.isConnected) {
        // Grey loading bars where the picture shows the real thing
        const loading = !shot.querySelector(".skeleton-shimmer") && Array.from(main?.querySelectorAll(".skeleton-shimmer") ?? []).some(el => inOpenTab(el) && inSight(el))
        const loaded = () => document.fonts.status === "loaded" && Array.from(main?.querySelectorAll("img") ?? []).every(i => i.complete || !inSight(i))
        const still = !hold.down && (!hold.touched || now - hold.at > 140)
        // Opening screens slide in: give them the time to arrive behind the picture
        const arrived = !(place?.comments || place?.compose) || steady > 24
        const ready = !!main && !loading && isOpen && (!spot.id || lines(main).length > 0)
        if (!ready) readyAt = 0
        else if (!readyAt) readyAt = now
        const waited = ready ? now - Math.max(readyAt, hold.at) : 0 // a post that is gone, or a picture that doesn't come: go on without it
        if (still && ((steady >= 4 && arrived && !loading && (loaded() || waited > 2500)) || (!hold.down && (waited > 3500 || now - Math.max(began, hold.at) > 15_000)))) {
          shot.remove()
          placedAt = now
          const tap = win().__trackrTap
          if (tap && Date.now() - tap.at < 2500) (document.elementFromPoint(tap.x, tap.y)?.closest("button,a,[role=tab]") as HTMLElement | null)?.click()
          if (hold.touched) return stop()
        }
      } else if (there && !placedAt) placedAt = now
      if (placedAt ? now - placedAt > 5000 : now - began > 18_000) return stop()
    }
  }
  if (place?.bars) root.toggleAttribute("data-chrome-hidden", true)
  void run()
  return stop
}

/** What was open on top of the page, opened again: the comments (with their thread) or the post box (with its draft) */
export function reopen(place: Place) {
  if (place.thread) seedThread(place.thread.id, place.thread.data)
  if (place.comments) window.dispatchEvent(new CustomEvent("trackr:comments", { detail: { post: place.comments.post, replyTo: place.comments.replyTo, back: true } }))
  else if (place.compose) window.dispatchEvent(new CustomEvent("trackr:compose", { detail: { text: "", back: true } }))
}
