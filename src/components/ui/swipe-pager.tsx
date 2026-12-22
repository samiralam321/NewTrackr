'use client'

import { Children, useEffect, useLayoutEffect, useRef } from "react"

/**
 * X-style swipeable tab content, built on the browser's own scrolling: the panels sit side by side in a
 * horizontal scroller that snaps to one panel at a time, and each panel scrolls up and down by itself.
 *
 * The phone moves native scrolling on its own thread, so the swipe keeps up with the finger even while the page
 * is busy. JavaScript only notices which tab it ended on. Must be placed in a box with a fixed height
 * (TimelineLayout with `paged`).
 */

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect

type TimelineCtor = new (o: { source: Element; axis: "inline" }) => AnimationTimeline

export function SwipePager({
  index,
  onIndexChange,
  indicatorRef,
  children,
}: {
  index: number
  onIndexChange: (i: number) => void
  /** An element as wide as one tab, moved in step with the panels */
  indicatorRef?: React.RefObject<HTMLElement | null>
  children: React.ReactNode
}) {
  const panels = Children.toArray(children)
  const count = panels.length
  const ref = useRef<HTMLDivElement>(null)
  const changeRef = useRef(onIndexChange)
  const at = useRef(index) // the tab on screen, or the one a tap is sliding to
  const sliding = useRef(false) // a tap is sliding the panels: the tabs it passes don't count
  useEffect(() => { changeRef.current = onIndexChange }, [onIndexChange])

  useIsoLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const align = () => { el.scrollTo({ left: at.current * el.clientWidth, behavior: "instant" }) }
    let width = el.clientWidth
    align()

    // Flicks. The browser normally carries a quick, short flick to the next tab itself. If it starts sliding back
    // instead, send it on; when it is already going the right way, leave it alone. Speed comes from the touch
    // events' own timestamps, so it is right even when the page was too busy to handle them in time.
    let touch: { t: number; x: number; y: number }[] = []
    let from = 0
    let heading: number | null = null // the tab a flick is on its way to
    let checking = false
    let last = 0
    let timer = 0
    const sendOn = () => {
      clearTimeout(timer)
      if (!checking || heading === null) return
      checking = false
      if (Math.round(el.scrollLeft / width) !== heading) el.scrollTo({ left: heading * width, behavior: "smooth" })
    }
    const point = (e: TouchEvent) => ({ t: e.timeStamp, x: e.changedTouches[0].clientX, y: e.changedTouches[0].clientY })
    const onTouchStart = (e: TouchEvent) => {
      from = heading ?? (sliding.current ? at.current : Math.round(el.scrollLeft / width))
      sliding.current = false
      checking = false
      heading = null
      clearTimeout(timer)
      touch = [point(e)]
    }
    const onTouchMove = (e: TouchEvent) => { touch.push(point(e)) }
    const onTouchEnd = (e: TouchEvent) => {
      if (!touch.length || e.touches.length) return
      const end = point(e)
      const start = touch[0]
      // Busy phones report few moves, so take the last one that is far enough back in time. A finger that stopped
      // before lifting ends where it last was, which gives a speed of about zero.
      const recent = touch.findLast(p => end.t - p.t >= 100) ?? start
      touch = []
      const dx = start.x - end.x
      if (Math.abs(dx) < 30 || Math.abs(dx) < Math.abs(end.y - start.y) * 1.5) return
      const speed = (recent.x - end.x) / Math.max(16, end.t - recent.t)
      const to = from + Math.sign(dx)
      if (speed * Math.sign(dx) < 0.2 || to < 0 || to >= count) return
      heading = to
      checking = true
      last = el.scrollLeft
      timer = window.setTimeout(sendOn, 180)
    }

    const onScroll = () => {
      if (!el.clientWidth || el.clientWidth !== width) return // hidden, or being resized
      const x = el.scrollLeft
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
      if (i !== at.current) { at.current = i; changeRef.current(i) }
    }
    const settled = () => {
      // The browser's own slide back can win over ours on a busy phone: once it has finished, go again
      if (heading !== null && !touch.length && Math.round(el.scrollLeft / width) !== heading) {
        const left = heading * width
        checking = false
        heading = null
        clearTimeout(timer)
        el.scrollTo({ left, behavior: "smooth" })
        return
      }
      sliding.current = false
      onScroll()
    }
    const ro = new ResizeObserver(() => {
      if (!el.clientWidth || el.clientWidth === width) return
      width = el.clientWidth
      align()
    })
    ro.observe(el)
    el.addEventListener("scroll", onScroll, { passive: true })
    el.addEventListener("scrollend", settled)
    el.addEventListener("touchstart", onTouchStart, { passive: true })
    el.addEventListener("touchmove", onTouchMove, { passive: true })
    el.addEventListener("touchend", onTouchEnd, { passive: true })

    // The underline is tied to the scroll position; browsers with scroll timelines move it without JavaScript
    const bar = indicatorRef?.current
    const Timeline = (window as unknown as { ScrollTimeline?: TimelineCtor }).ScrollTimeline
    let anim: Animation | undefined
    const follow = () => { if (bar && el.clientWidth) bar.style.setProperty("transform", `translate3d(${(el.scrollLeft / el.clientWidth) * 100}%, 0, 0)`) }
    if (bar && Timeline) {
      anim = bar.animate(
        [{ transform: "translate3d(0, 0, 0)" }, { transform: `translate3d(${(count - 1) * 100}%, 0, 0)` }],
        { timeline: new Timeline({ source: el, axis: "inline" }), fill: "both", easing: "linear" }
      )
    } else if (bar) {
      follow()
      el.addEventListener("scroll", follow, { passive: true })
    }
    return () => {
      ro.disconnect()
      anim?.cancel()
      el.removeEventListener("scroll", onScroll)
      el.removeEventListener("scroll", follow)
      el.removeEventListener("scrollend", settled)
      el.removeEventListener("touchstart", onTouchStart)
      el.removeEventListener("touchmove", onTouchMove)
      el.removeEventListener("touchend", onTouchEnd)
      clearTimeout(timer)
    }
  }, [count, indicatorRef])

  // A tab was tapped: slide to it
  useEffect(() => {
    const el = ref.current
    if (!el || index === at.current) return
    at.current = index
    sliding.current = true
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    el.scrollTo({ left: index * el.clientWidth, behavior: still ? "instant" : "smooth" })
  }, [index])

  return (
    <div ref={ref} className="flex h-full overflow-x-auto overflow-y-hidden overscroll-x-contain snap-x snap-mandatory no-scrollbar">
      {panels.map((panel, i) => (
        <div
          key={i}
          role="tabpanel"
          data-active-scroller={i === index || undefined}
          className="w-full h-full shrink-0 snap-start snap-always overflow-x-hidden overflow-y-auto overscroll-y-contain no-scrollbar"
        >
          {panel}
        </div>
      ))}
    </div>
  )
}
