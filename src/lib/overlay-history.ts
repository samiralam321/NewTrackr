'use client'

/**
 * Phone Back button closes whatever is open (sheet, side menu, composer, dialog) instead of leaving the page,
 * like a native Android app.
 *
 * While any overlay is open there is exactly one extra "guard" entry in the browser history.
 *  - Back pops the guard: we close the top overlay (and push a new guard if others are still open).
 *  - An overlay closed any other way (Cancel, tap outside, swipe) takes the guard back off, so history stays clean.
 *  - Tapping a link inside an open overlay: we first remove the guard, then navigate, so Back later returns
 *    to the page you were on instead of an empty step.
 */

import { useEffect, useRef } from "react"

type Entry = { id: number; close: () => void }

const stack: Entry[] = []
let guard = false
let ignorePops = 0
let pendingHref: string | null = null
let navigate: ((href: string) => void) | null = null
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
  } else if (pendingHref && navigate) {
    const href = pendingHref
    pendingHref = null
    navigate(href)
  }
}

function onPopState() {
  if (ignorePops > 0) {
    ignorePops--
    if (pendingHref && navigate) {
      const href = pendingHref
      pendingHref = null
      navigate(href)
    }
    return
  }
  if (!guard) return
  // The user pressed Back with something open: close it instead of leaving
  guard = false
  stack[stack.length - 1]?.close()
  setTimeout(() => { if (stack.length) ensureGuard() }, 0)
}

function onClickCapture(e: MouseEvent) {
  if (!guard || !stack.length || e.defaultPrevented || e.button !== 0) return
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null
  if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return
  const url = new URL(a.href, window.location.href)
  if (url.origin !== window.location.origin) return
  if (url.pathname === window.location.pathname && url.search === window.location.search) return
  // Take over: close the overlays, drop the guard, then go
  e.preventDefault()
  e.stopPropagation()
  pendingHref = url.pathname + url.search + url.hash
  ;[...stack].reverse().forEach(o => o.close())
}

/** Is the current history entry only there for an open overlay? Its place can be taken over with replaceState. */
export function onOverlayEntry() {
  return !!(window.history.state as Record<string, unknown> | null)?.[MARK]
}

/** Mounted once in the app layout; gives the helper the router so it can navigate after removing the guard. */
export function installOverlayHistory(nav: (href: string) => void) {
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
