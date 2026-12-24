'use client'

/**
 * Phone Back button closes whatever is open (sheet, side menu, composer, dialog) instead of leaving the page,
 * like a native Android app.
 *
 * While any overlay is open there is exactly one extra "guard" entry in the browser history.
 *  - Back pops the guard: we close the top overlay (and push a new guard if others are still open).
 *  - An overlay closed any other way (Cancel, tap outside, swipe) takes the guard back off, so history stays clean.
 *  - Opening a page from an open overlay (a link, or `openPage` in a button): the page takes the guard's place, so
 *    Back later returns to the page you were on. Going back over the guard first does not work: the router drops a
 *    page that is still loading when it hears of a Back step, and the link then seems dead.
 */

import { useEffect, useRef } from "react"
import { wantTab } from "@/lib/nav/tabs"

type Entry = { id: number; close: () => void }

const stack: Entry[] = []
let guard = false
let ignorePops = 0
type Go = (href: string, replace: boolean) => void
let navigate: Go | null = null
let seq = 0
let installed = false
let listening = false

const MARK = "__trackrOverlay"

function ensureGuard() {
  if (guard) return
  const state = (window.history.state ?? {}) as Record<string, unknown>
  window.history.pushState({ ...state, [MARK]: true }, "")
  guard = true
}

function releaseGuardIfIdle() {
  if (stack.length || !guard) return
  guard = false
  const state = window.history.state as Record<string, unknown> | null
  if (state?.[MARK]) {
    ignorePops++
    window.history.back()
  }
}

function onPopState() {
  if (ignorePops > 0) {
    ignorePops--
    return
  }
  if (!guard) return
  // The user pressed Back with something open: close it instead of leaving
  guard = false
  stack[stack.length - 1]?.close()
  setTimeout(() => { if (stack.length) ensureGuard() }, 0)
}

function onClickCapture(e: MouseEvent) {
  if (!guard || !stack.length || !navigate || e.defaultPrevented || e.button !== 0) return
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null
  if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return
  const url = new URL(a.href, window.location.href)
  if (url.origin !== window.location.origin) return
  if (url.pathname === window.location.pathname && url.search === window.location.search) return
  e.preventDefault()
  e.stopPropagation()
  openPage(url.pathname + url.search + url.hash)
}

/** Closes whatever is open and goes to a page of the app. For buttons in a menu or sheet; links do this by themselves. */
export function openPage(href: string) {
  if (!navigate) return window.location.assign(href)
  const instead = guard && onOverlayEntry()
  if (instead) guard = false
  ;[...stack].reverse().forEach(o => o.close())
  wantTab(href)
  navigate(href, instead)
}

/** Is the current history entry only there for an open overlay? Its place can be taken over with replaceState. */
export function onOverlayEntry() {
  return !!(window.history.state as Record<string, unknown> | null)?.[MARK]
}

/** Mounted once in the app layout; gives the helper the router so it can navigate after removing the guard. */
export function installOverlayHistory(nav: Go) {
  navigate = nav
  if (installed) return () => {}
  installed = true
  // Added once and never taken off: the router redraws in the middle of a Back press, and a listener that was swapped
  // at that moment would miss it. It does nothing while no overlay is open.
  if (!listening) window.addEventListener("popstate", onPopState)
  listening = true
  // Refreshing the page's data rewrites the current entry. With something open, it must still be known as the guard,
  // or it would be left behind as an empty step.
  const { history } = window
  const replace = history.replaceState
  const keepMark: History["replaceState"] = function (data, title, url) {
    const same = !url || new URL(url, window.location.href).href === window.location.href
    const marked = guard && stack.length > 0 && same && onOverlayEntry()
    return replace.call(history, marked ? { ...data, [MARK]: true } : data, title, url)
  }
  history.replaceState = keepMark
  document.addEventListener("click", onClickCapture, true)
  return () => {
    installed = false
    if (history.replaceState === keepMark) history.replaceState = replace
    document.removeEventListener("click", onClickCapture, true)
  }
}

function openOverlay(close: () => void) {
  const id = ++seq
  stack.push({ id, close })
  ensureGuard()
  return id
}

function closeOverlay(id: number) {
  const i = stack.findIndex(e => e.id === id)
  if (i < 0) return
  stack.splice(i, 1)
  // Deferred, so closing one overlay and opening the next in the same tap keeps a single guard
  setTimeout(releaseGuardIfIdle, 0)
}

/** While `open`, the phone Back button calls `onClose` instead of leaving the page. */
export function useBackToClose(open: boolean, onClose: () => void) {
  const closeRef = useRef(onClose)
  useEffect(() => { closeRef.current = onClose })
  useEffect(() => {
    if (!open) return
    const id = openOverlay(() => closeRef.current())
    return () => closeOverlay(id)
  }, [open])
}
