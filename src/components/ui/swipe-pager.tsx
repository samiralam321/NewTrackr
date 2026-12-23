'use client'

import { Children, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { pageZoom } from "@/lib/layout-width"

/**
 * X-style swipeable tab content, built on the browser's own scrolling: the panels sit side by side in a
 * horizontal scroller that snaps to one panel at a time, and each panel scrolls up and down by itself.
 *
 * The phone moves native scrolling on its own thread, so the swipe keeps up with the finger even while the page
 * is busy. JavaScript only notices which tab it ended on.
 *
 * Two layouts:
 *  - normal: placed in a box with a fixed height (TimelineLayout with `paged`)
 *  - `flow`: for a page with something above the tabs that scrolls away (a profile). The page itself scrolls and
 *    the pager is as tall as the open tab; every tab still remembers its own place.
 *
 * Lists can tell whether their tab is open with isTabOpen(), and hear about it with onTabOpened().
 */

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect

/** Is this element in the open tab? Also true outside any pager. */
export const isTabOpen = (el: Element | null) => {
  const panel = el?.closest('[role="tabpanel"]')
  return !panel || panel.hasAttribute("data-open-panel")
}

const OPENED = "trackr:tab-opened"
/** Runs once a swipe or tap has come to rest on another tab */
export function onTabOpened(run: () => void) {
  window.addEventListener(OPENED, run)
  return () => window.removeEventListener(OPENED, run)
}

type TimelineCtor = new (o: { source: Element; axis: "inline" }) => AnimationTimeline

export function SwipePager({
  index,
  onIndexChange,
  barRef,
  instantRef,
  flow = false,
  stickyTop = 0,
  sheet = false,
  panelClassName = "",
  children,
}: {
  index: number
  onIndexChange: (i: number) => void
  /** The TabBar above, whose underline moves in step with the panels */
  barRef?: React.RefObject<HTMLElement | null>
  /** Set to true just before changing `index` to go there without sliding */
  instantRef?: React.RefObject<boolean>
  flow?: boolean
  /** With `flow`: height of the bars that stay on screen above the pager */
  stickyTop?: number
  /** Inside a BottomSheet: a list at its top can be pulled to close the sheet */
  sheet?: boolean
  panelClassName?: string
  children: React.ReactNode
}) {
  const panels = Children.toArray(children)
  const count = panels.length
  const ref = useRef<HTMLDivElement>(null)
  const changeRef = useRef(onIndexChange)
  const at = useRef(index) // the tab on screen, or the one a tap is sliding to
  const sliding = useRef(false) // a tap is sliding the panels: the tabs it passes don't count
  useEffect(() => { changeRef.current = onIndexChange }, [onIndexChange])
  // The server can't place the panels: until this runs only the open one is shown
  const [ready, setReady] = useState(index === 0)
  useIsoLayoutEffect(() => setReady(true), [])

  // `flow`: the panels share one scroll position. The others are shifted up or down so that they come into view
  // at their own place; when one opens, the page takes over that shift, so nothing moves on screen.
  // That hand-over changes the height and the scroll position of the whole page, so it waits until the swipe is over.
  // Halfway, under the finger, it flickered, most of all next to a short tab, and again each time the finger went back.
  const [laid, setLaid] = useState(index) // the tab that gives the page its height
  const saved = useRef<number[]>([])
  const shifts = useRef<number[]>([])
  const shown = useRef(index)
  const touching = useRef(false)
  const held = useRef(false)
  const goal = useRef<number | null>(null) // the tab our own slide is going to; the browser's snapping is off until it arrives
  const byTouch = useRef(false) // a finger moved the panels last, not a trackpad
  const forget = useRef(() => {}) // drops the flick that is still on its way
  const pageTop = useRef(0) // read before a hand-over: a shorter tab makes the browser pull the page up at once
  const setShift = useCallback((i: number, px: number) => {
    if ((shifts.current[i] ?? 0) === px) return
    shifts.current[i] = px
    // The list inside, never the panel: the browser won't stop a swipe on a panel that has moved out of view, and slides back
    const list = ref.current?.children[i]?.firstElementChild as HTMLElement | null | undefined
    if (list) list.style.translate = px ? `0 ${px}px` : ""
  }, [])
  const place = useCallback((top: number) => {
    const el = ref.current
    const page = el?.closest("main")
    if (!el || !page) return
    const pinned = Math.floor(page.scrollTop + (el.getBoundingClientRect().top - page.getBoundingClientRect().top) / pageZoom() - stickyTop)
    for (let i = 0; i < count; i++) {
      if (i !== shown.current && i !== at.current) setShift(i, top < pinned - 1 ? 0 : top - Math.max(top > pinned ? pinned : top, saved.current[i] ?? 0))
    }
  }, [count, stickyTop, setShift])
  useIsoLayoutEffect(() => {
    if (!flow || shown.current === laid) return
    const page = ref.current?.closest("main")
    const top = pageTop.current
    shown.current = laid
    if (!page) return
    const shift = shifts.current[laid] ?? 0
    if (!shift && page.scrollTop === top) return
    page.style.overflowAnchor = "none" // the browser must not correct this jump
    page.scrollTop = top - shift
    for (let i = 0; i < count; i++) setShift(i, (shifts.current[i] ?? 0) - shift)
    requestAnimationFrame(() => requestAnimationFrame(() => { page.style.overflowAnchor = "" }))
  }, [laid, flow, count, setShift])
  /** The only tab the browser may stop at. Without one it may stop at any of them. */
  const only = useCallback((to?: number) => {
    Array.from(ref.current?.children ?? []).forEach((panel, i) => {
      (panel as HTMLElement).style.scrollSnapAlign = to === undefined || to === i ? "" : "none"
    })
  }, [])
  /**
   * `flow`: whenever the layout changes the browser snaps again, and phones went back to the tab of an earlier swipe:
   * the new tab arrived and was gone one frame later. So at rest the open tab is the only one there is to snap to.
   * A finger or a tap on the bar lets go again. Not with a trackpad: its first movement would come before the letting go.
   */
  const hold = useCallback((on: boolean) => {
    if (on && (!flow || (!byTouch.current && !window.matchMedia("(pointer: coarse)").matches))) return
    held.current = on
    only(on ? at.current : undefined)
  }, [flow, only])
  /** Remember where the open tab was scrolled to, just before another one opens */
  const leave = useCallback(() => {
    const page = flow ? ref.current?.closest("main") : null
    if (page) saved.current[at.current] = page.scrollTop - (shifts.current[at.current] ?? 0)
  }, [flow])
  /**
   * The page becomes as tall as the open tab and takes over its place: once that tab is at rest and no finger is on
   * the screen (it would disturb the next swipe), or when told `now`
   */
  const handOver = useCallback((now = false) => {
    const el = ref.current
    const page = el?.closest("main")
    if (!flow || !el?.clientWidth || !page || shown.current === at.current) return
    if (!now && (touching.current || Math.abs(el.scrollLeft - at.current * el.clientWidth) > 1)) return
    pageTop.current = page.scrollTop
    flushSync(() => setLaid(at.current))
  }, [flow])
  /** The panels have stopped moving */
  const rest = useCallback(() => {
    const el = ref.current
    if (!flow || !el?.clientWidth || touching.current || goal.current !== null || Math.abs(el.scrollLeft - at.current * el.clientWidth) > 1) return
    hold(true)
    handOver()
  }, [flow, hold, handOver])

  useIsoLayoutEffect(() => {
    const el = ref.current
    if (!el || !ready) return
    const align = () => { el.scrollTo({ left: at.current * el.clientWidth, behavior: "instant" }) }
    let width = el.clientWidth
    align()
    const page = flow ? el.closest("main") : null
    const fit = () => { if (page) el.style.setProperty("--room", `${page.clientHeight - stickyTop}px`) }
    fit()

    // Flicks. The browser normally carries a quick, short flick to the next tab itself. If it starts sliding back
    // instead, send it on; when it is already going the right way, leave it alone. Speed comes from the touch
    // events' own timestamps, so it is right even when the page was too busy to handle them in time.
    let touch: { t: number; x: number; y: number }[] = []
    let from = 0
    let heading: number | null = null // the tab a flick is on its way to
    let checking = false
    let last = 0
    let timer = 0
    let lifted = 0
    /**
     * Slide on to a tab the browser didn't choose. It had already begun to slide back, and a smooth scroll of ours only
     * got its turn after that: the old tab came back, then the new one jumped in, or the new tab arrived and was gone
     * one frame later. Its snapping is therefore off, and the panels are moved frame by frame, which does take over at
     * once. Once there, that tab is the only one the browser may choose.
     */
    let frame = 0
    const carry = (to: number) => {
      held.current = false
      checking = false
      heading = null
      clearTimeout(timer)
      cancelAnimationFrame(frame)
      goal.current = to
      el.style.scrollSnapType = "none"
      const start = el.scrollLeft
      const began = performance.now()
      const step = () => {
        if (goal.current === null || touching.current) return
        if (goal.current !== to) return carry(goal.current) // another tab was tapped on the way
        const k = Math.max(0, Math.min(1, (performance.now() - began) / 300))
        el.scrollTo({ left: start + (to * width - start) * (1 - (1 - k) ** 3), behavior: "instant" })
        if (k < 1) frame = requestAnimationFrame(step)
        else settled()
      }
      el.scrollTo({ left: start, behavior: "instant" })
      frame = requestAnimationFrame(step)
    }
    const land = () => {
      if (goal.current === null || (el.clientWidth && Math.abs(el.scrollLeft - goal.current * width) > 1)) return
      cancelAnimationFrame(frame)
      only(goal.current)
      el.style.scrollSnapType = ""
      goal.current = null
    }
    forget.current = () => {
      checking = false
      heading = null
      clearTimeout(timer)
    }
    const sendOn = () => {
      clearTimeout(timer)
      if (!checking || heading === null) return
      checking = false
      if (Math.round(el.scrollLeft / width) !== heading) carry(heading)
    }
    // A finger on something inside a panel that scrolls sideways by itself (a row of chips, a code box)
    const inRow = (from: Element) => {
      for (let n: Element | null = from; n && n !== el; n = n.parentElement) {
        if (n.scrollWidth > n.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(n).overflowX)) return true
      }
      return false
    }
    const point = (e: TouchEvent) => ({ t: e.timeStamp, x: e.changedTouches[0].clientX, y: e.changedTouches[0].clientY })
    const resting = () => Math.abs(el.scrollLeft - at.current * width) < 1
    const onTouchStart = (e: TouchEvent) => {
      touching.current = true
      byTouch.current = true
      clearTimeout(lifted)
      // The last swipe may still be sliding in while this finger wants to scroll the new list, which a page that is
      // still as short as the tab it left can't do
      cancelAnimationFrame(frame)
      land()
      const under = goal.current ?? heading ?? (sliding.current ? at.current : Math.round(el.scrollLeft / width))
      if (page && !resting() && shown.current !== at.current && page.scrollTop + page.clientHeight >= page.scrollHeight - 1) {
        goal.current = under // no snapping while the layout changes in the middle of a slide
        el.style.scrollSnapType = "none"
        handOver(true)
      }
      hold(false)
      if (flow && resting()) place(page?.scrollTop ?? 0)
      from = under
      caught = goal.current !== null
      sliding.current = false
      checking = false
      heading = null
      clearTimeout(timer)
      touch = inRow(e.target as Element) ? [] : [point(e)]
    }
    // Where would this swipe go if the finger lifted now? Null: slow or stopped, the nearest tab, as always.
    // Busy phones report few moves, so speed is taken from the last one that is far enough back in time. A finger
    // that stopped before lifting ends where it last was, which gives a speed of about zero.
    const aim = (end: { t: number; x: number; y: number }) => {
      const start = touch[0]
      const recent = touch.findLast(p => end.t - p.t >= 100) ?? start
      const dx = start.x - end.x
      if (Math.abs(dx) < 30 || Math.abs(dx) < Math.abs(end.y - start.y) * 1.5) return null
      const speed = (recent.x - end.x) / Math.max(16, end.t - recent.t)
      const to = from + Math.sign(dx)
      return speed * Math.sign(dx) < 0.2 || to < 0 || to >= count ? null : to
    }
    const onTouchMove = (e: TouchEvent) => { if (touch.length) touch.push(point(e)) }
    // A finger that stops the panels in the middle of a slide is not a tap on the post that happens to be under it.
    // The browser knows that about its own slides, not about ours.
    let caught = false
    let lift = 0
    const onClick = (e: MouseEvent) => {
      if (!caught || e.timeStamp - lift > 500) return
      e.preventDefault()
      e.stopPropagation()
    }
    const onLift = (e: TouchEvent) => {
      if (e.touches.length) return
      touching.current = false
      lift = e.timeStamp
      if (goal.current !== null) carry(goal.current) // caught in the middle of our slide
      lifted = window.setTimeout(rest, 250) // usually done by then, when the slide ended
    }
    const onTouchEnd = (e: TouchEvent) => {
      if (!touch.length || e.touches.length) return
      const end = point(e)
      const to = aim(end)
      const still = Math.abs(end.x - touch[0].x) < 10
      touch = []
      if (goal.current !== null) {
        if (!still) goal.current = to ?? Math.max(0, Math.min(count - 1, Math.round(el.scrollLeft / width)))
        return
      }
      if (to === null) return
      heading = to
      checking = true
      last = el.scrollLeft
      timer = window.setTimeout(sendOn, 180)
    }

    let openedTimer = 0
    const opened = () => {
      clearTimeout(openedTimer)
      openedTimer = window.setTimeout(() => window.dispatchEvent(new Event(OPENED)), 350)
    }
    const onScroll = () => {
      if (!el.clientWidth || el.clientWidth !== width) return // hidden, or being resized
      const x = el.scrollLeft
      if (held.current && !touching.current && Math.abs(x - at.current * width) > 1) { // nobody moved it: put it back
        el.scrollTo({ left: at.current * width, behavior: "instant" })
        return
      }
      if (heading !== null) {
        if (checking && (x - last) * (heading - from) < 0) sendOn()
        last = x
        if (Math.abs(x - heading * width) < 2) heading = null
      }
      const i = Math.max(0, Math.min(count - 1, Math.round(x / width)))
      if (sliding.current) {
        if (Math.abs(x - at.current * width) < 2) sliding.current = false
        return
      }
      if (i !== at.current) {
        leave()
        at.current = i
        changeRef.current(i)
        opened()
      }
    }
    const settled = () => {
      if (goal.current !== null) {
        if (!touching.current) land()
        if (goal.current !== null) return // not there yet
      } else if (heading !== null && !touch.length && Math.round(el.scrollLeft / width) !== heading) {
        carry(heading)
        return
      }
      sliding.current = false
      onScroll()
      rest()
    }
    const letGo = () => {
      byTouch.current = false
      if (goal.current === null) hold(false)
    }
    const ro = new ResizeObserver(() => {
      fit()
      if (!el.clientWidth || el.clientWidth === width) return
      width = el.clientWidth
      align()
    })
    ro.observe(el)
    if (page) ro.observe(page)
    el.addEventListener("scroll", onScroll, { passive: true })
    el.addEventListener("scrollend", settled)
    el.addEventListener("touchstart", onTouchStart, { passive: true })
    el.addEventListener("touchmove", onTouchMove, { passive: true })
    el.addEventListener("touchend", onTouchEnd, { passive: true })
    el.addEventListener("touchend", onLift, { passive: true })
    el.addEventListener("touchcancel", onLift, { passive: true })
    el.addEventListener("click", onClick, true)
    el.addEventListener("wheel", letGo, { passive: true })
    el.addEventListener("keydown", letGo)

    // The underline is tied to the scroll position; browsers with scroll timelines move it without JavaScript
    const bar = barRef?.current
    const line = bar?.querySelector<HTMLElement>("[data-underline]")
    const Timeline = (window as unknown as { ScrollTimeline?: TimelineCtor }).ScrollTimeline
    let anim: Animation | undefined
    let stops: number[] = []
    const follow = () => {
      if (!line || !el.clientWidth || !stops.length) return
      const x = Math.max(0, Math.min(stops.length - 1, el.scrollLeft / el.clientWidth))
      const i = Math.min(stops.length - 2, Math.floor(x))
      line.style.transform = `translate3d(${stops[i] + (stops[i + 1] - stops[i]) * (x - i)}px, 0, 0)`
    }
    const measure = () => {
      if (!bar || !line || !bar.clientWidth) return
      const next = [...bar.querySelectorAll<HTMLElement>('[role="tab"]')].map(t => t.offsetLeft + t.offsetWidth / 2 - line.offsetWidth / 2)
      if (next.length < 2 || next.length !== count || next.join() === stops.join()) return
      stops = next
      follow()
      if (!Timeline) return
      anim?.cancel()
      anim = line.animate(stops.map(x => ({ transform: `translate3d(${x}px, 0, 0)` })), { timeline: new Timeline({ source: el, axis: "inline" }), fill: "both", easing: "linear" })
    }
    const barSize = new ResizeObserver(measure)
    if (bar && line && count > 1) {
      bar.toggleAttribute("data-live", true)
      measure()
      barSize.observe(bar)
      bar.querySelectorAll('[role="tab"]').forEach(t => barSize.observe(t))
      if (!Timeline) el.addEventListener("scroll", follow, { passive: true })
    }
    return () => {
      ro.disconnect()
      barSize.disconnect()
      clearTimeout(openedTimer)
      anim?.cancel()
      el.removeEventListener("scroll", onScroll)
      el.removeEventListener("scroll", follow)
      el.removeEventListener("scrollend", settled)
      el.removeEventListener("touchstart", onTouchStart)
      el.removeEventListener("touchmove", onTouchMove)
      el.removeEventListener("touchend", onTouchEnd)
      el.removeEventListener("touchend", onLift)
      el.removeEventListener("touchcancel", onLift)
      el.removeEventListener("click", onClick, true)
      el.removeEventListener("wheel", letGo)
      el.removeEventListener("keydown", letGo)
      clearTimeout(lifted)
      touching.current = false
      clearTimeout(timer)
      cancelAnimationFrame(frame)
      goal.current = null
      el.style.scrollSnapType = ""
    }
  }, [count, barRef, ready, flow, stickyTop, place, handOver, leave, hold, only, rest])

  // Posts outside the screen are not drawn (`.feed-item` in globals.css), and to the browser that includes everything
  // in the other tabs. A tab therefore slid in empty and its posts appeared half a second later. So whenever the page
  // is at rest, the posts that would be on screen in each tab (and a screen further, which the browser draws as soon as
  // a tab peeks in) are drawn ahead of time, a few per idle moment.
  useEffect(() => {
    const el = ref.current
    if (!el || !ready) return
    const page = flow ? el.closest("main") : null
    const idle = window.requestIdleCallback ?? ((run: () => void) => window.setTimeout(run, 60))
    const stop = window.cancelIdleCallback ?? window.clearTimeout
    let timer = 0
    let job = 0
    const draw = (order: number[]) => {
      const i = order.shift()
      const panel = i === undefined ? null : el.children[i]
      if (!panel || !el.clientWidth) return
      const view = (page ?? panel).getBoundingClientRect()
      const add: Element[] = []
      const drop: Element[] = []
      panel.querySelectorAll(".feed-item").forEach(post => {
        const r = post.getBoundingClientRect()
        const near = r.bottom > view.top - view.height / 2 && r.top < view.bottom + view.height / 2
        if (near !== post.hasAttribute("data-near")) (near ? add : drop).push(post)
      })
      drop.forEach(post => post.removeAttribute("data-near"))
      const some = () => {
        add.splice(0, 3).forEach(post => {
          // Its pictures too: loaded now and drawn together with the text, not popping in while the tab slides by
          post.querySelectorAll("img").forEach(img => { img.loading = "eager"; img.decoding = "sync" })
          post.setAttribute("data-near", "")
        })
        if (add.length) job = idle(some, { timeout: 600 })
        else if (order.length) job = idle(() => draw(order), { timeout: 600 })
      }
      some()
    }
    // A profile's moving banner stands still while the tabs below it move (globals.css). Marked on the banner itself:
    // a mark on the whole page would make the browser look at every element again, in the middle of the swipe.
    let held = false
    const moving = (on: boolean) => {
      if (on === held) return
      held = on
      page?.querySelectorAll(".bn-root").forEach(banner => banner.toggleAttribute("data-hold", on))
    }
    const plan = () => {
      clearTimeout(timer)
      stop(job)
      const resting = () => Math.abs(el.scrollLeft - at.current * el.clientWidth) <= 1
      if (!resting()) moving(true)
      timer = window.setTimeout(() => {
        moving(false)
        if (!resting()) return // held by a finger: the next scroll event plans it again
        rest() // for browsers that don't report the end of a scroll
        if (page) place(page.scrollTop)
        // The open tab last: its posts are drawn already, this only keeps them drawn when it is left
        const order = Array.from({ length: count }, (_, i) => i).sort((a, b) => Math.abs(a - at.current) - Math.abs(b - at.current))
        order.push(order.shift()!)
        job = idle(() => draw(order), { timeout: 600 })
      }, 200)
    }
    plan()
    // Lists that load, grow or change
    const sizes = new ResizeObserver(plan)
    const watch = () => Array.from(el.children).forEach(panel => Array.from(panel.children).forEach(list => sizes.observe(list)))
    watch()
    const lists = new MutationObserver(() => { watch(); plan() })
    Array.from(el.children).forEach(panel => lists.observe(panel, { childList: true }))
    // Scroll events don't bubble, but they can be caught on the way down
    const box = page ?? el
    box.addEventListener("scroll", plan, { passive: true, capture: true })
    return () => {
      clearTimeout(timer)
      stop(job)
      moving(false)
      sizes.disconnect()
      lists.disconnect()
      box.removeEventListener("scroll", plan, { capture: true })
    }
  }, [count, flow, ready, place, rest])

  // Keyboard users must not end up in a tab that isn't on screen. Only with a mouse or trackpad: switching a long
  // list off and on restyles all of it, which a cheap phone would feel in the middle of a swipe.
  useEffect(() => {
    if (!window.matchMedia("(any-pointer: fine)").matches) return
    Array.from(ref.current?.children ?? []).forEach((panel, i) => panel.toggleAttribute("inert", i !== index))
  }, [index, count])

  // A tab was tapped: slide to it. Far away tabs open in place, sliding past all the others would take too long.
  useIsoLayoutEffect(() => {
    const el = ref.current
    const instant = instantRef?.current
    if (instantRef) instantRef.current = false
    if (!el || index === at.current) return
    const far = Math.abs(index - at.current) > 2
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    if (flow) place(el.closest("main")?.scrollTop ?? 0)
    leave()
    hold(false)
    forget.current() // or it would send the panels on to its own tab as soon as they turn round
    at.current = index
    if (goal.current !== null) { // still sliding after a flick: that slide goes there instead
      goal.current = index
      sliding.current = true
      return
    }
    sliding.current = !(instant || far || still)
    el.scrollTo({ left: index * el.clientWidth, behavior: sliding.current ? "smooth" : "instant" })
    if (far && !instant && !still) el.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: 140, easing: "ease-out" })
    const t = setTimeout(() => window.dispatchEvent(new Event(OPENED)), 450)
    return () => clearTimeout(t)
  }, [index, instantRef, flow, place, leave, hold])

  return (
    <div
      ref={ref}
      data-pager={flow ? "flow" : "paged"}
      className={`flex ${flow ? "items-start" : "h-full"} overflow-x-auto overflow-y-hidden overscroll-x-contain snap-x snap-mandatory no-scrollbar`}
    >
      {panels.map((panel, i) => {
        const open = i === index
        const tall = i === laid
        return (
          <div
            key={i}
            role="tabpanel"
            data-open-panel={open || undefined}
            data-active-scroller={(!flow && open) || undefined}
            data-sheet-scroll={sheet ? "" : undefined}
            aria-hidden={!open}
            className={`w-full shrink-0 snap-start snap-always ${!ready && !open ? "hidden" : ""} ${flow
              ? `overflow-x-clip ${tall ? "min-h-[var(--room,60vh)]" : "h-0"}`
              : "h-full overflow-x-hidden overflow-y-auto overscroll-y-contain no-scrollbar"} ${panelClassName}`}
          >
            {flow ? <div>{panel}</div> : panel}
          </div>
        )
      })}
    </div>
  )
}
