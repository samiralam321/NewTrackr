'use client'

/**
 * Brings the landing page to life without shipping an animation library:
 *  - [data-reveal] elements fade and rise in once they scroll into view (stagger with style --d)
 *  - [data-count] numbers count up from 0 the first time they are seen ("1.2K", "92%"; text values stay as they are)
 *  - [data-inview] sections get .is-in so their CSS demos only run while visible (saves battery on phones)
 * Everything else is CSS in globals.css under "Landing motion".
 */

import { useEffect } from "react"

function countUp(el: HTMLElement) {
  const raw = el.dataset.count ?? el.textContent ?? ""
  const m = raw.match(/^([^0-9]*)([0-9]+(?:\.[0-9]+)?)(.*)$/)
  if (!m) return
  const [, pre, num, post] = m
  const target = parseFloat(num)
  const decimals = num.includes(".") ? num.split(".")[1].length : 0
  const start = performance.now()
  const dur = 1400
  const tick = (now: number) => {
    const t = Math.min(1, (now - start) / dur)
    const eased = 1 - Math.pow(1 - t, 4)
    el.textContent = `${pre}${(target * eased).toFixed(decimals)}${post}`
    if (t < 1) requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}

export function LandingMotion() {
  useEffect(() => {
    const root = document.documentElement
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    root.classList.add("lp-motion")

    const io = new IntersectionObserver(
      entries => {
        for (const e of entries) {
          const el = e.target as HTMLElement
          if (el.hasAttribute("data-inview")) {
            // Demos pause when off screen
            el.classList.toggle("is-in", e.isIntersecting)
            continue
          }
          if (!e.isIntersecting) continue
          el.classList.add("is-in")
          if (el.hasAttribute("data-count") && !reduce) countUp(el)
          io.unobserve(el)
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 }
    )
    document.querySelectorAll<HTMLElement>("[data-reveal], [data-count], [data-inview]").forEach(el => io.observe(el))
    return () => io.disconnect()
  }, [])

  return null
}
