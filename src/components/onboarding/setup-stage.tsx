'use client'

/** What the full-screen parts of the setup share: the coloured stage, the headline and the buttons. */

import { useEffect, useLayoutEffect, useRef } from "react"
import { pageZoom } from "@/lib/layout-width"
import type { Person, SetupStep } from "@/lib/onboarding"
import { useBackToClose } from "@/lib/overlay-history"

/** People are greeted by their first name, which also leaves room for big letters */
export const callName = (person: Person) => {
  const words = person.full_name?.trim().split(/\s+/) ?? []
  // "Md Samir" and "S. Priya" keep both: the first word alone is no name
  return (words[0]?.replace(/\W/g, "").length ?? 0) < 3 && /^[\x00-\u024f]/.test(words[0] ?? "") ? words.slice(0, 2).join(" ") : words[0] ?? ""
}
export const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches


export function findSpot(step: SetupStep) {
  return [...document.querySelectorAll<HTMLElement>(`[data-setup-spot="${step}"]`)].find(el =>
    el.getBoundingClientRect().width > 0 && !el.closest("[data-parked]") && el.checkVisibility?.() !== false)
}

export const PRIMARY = "setup-cta relative shrink-0 whitespace-nowrap inline-flex items-center justify-center h-[58px] px-9 rounded-full bg-white text-[#0f1419] text-[18px] font-bold tracking-[-0.01em] cursor-pointer active:scale-[0.96] transition-transform outline-none focus-visible:ring-[3px] focus-visible:ring-white focus-visible:ring-offset-[3px] focus-visible:ring-offset-violet-600"
export const QUIET = "shrink-0 whitespace-nowrap h-[50px] px-6 rounded-full text-[16px] font-semibold text-white cursor-pointer hover:bg-white/15 active:scale-[0.97] transition-transform outline-none focus-visible:ring-2 focus-visible:ring-white"

/**
 * The words of a headline, letter by letter. Scripts whose letters join stay whole.
 * `byWord`: word by word, where something else moves at the same time and a cheap phone has to keep up.
 */
export function Headline({ text, size, id = "setup-title", byWord = false }: { text: string; size: string; id?: string; byWord?: boolean }) {
  const words = text.split(/\s+/)
  const longest = Math.max(...words.map(w => w.length))
  const start = words.map((_, i) => words.slice(0, i).join("").length)
  return (
    <h1 id={id} aria-label={text} className="setup-headline font-extrabold tracking-[-0.055em] leading-[0.98] text-white" style={{ "--n": Math.max(4, longest), fontSize: size } as React.CSSProperties}>
      {words.map((w, i) => (
        <span key={i} aria-hidden="true">
          <span className={longest > 15 ? "[overflow-wrap:anywhere]" : `inline-block whitespace-nowrap ${byWord ? "setup-letter" : ""}`} style={byWord ? { animationDelay: `${100 + i * 85}ms` } : undefined}>
            {(/[^\u0000-\u024f’]/.test(w) || w.length > 15 ? [w] : [...w]).map((c, j) => (
              <span key={j} data-letter="" className={byWord ? "" : `setup-letter ${w.length > 15 ? "" : "inline-block"}`} style={byWord ? undefined : { animationDelay: `${120 + (start[i] + j) * 34}ms` }}>{c}</span>
            ))}
          </span>
          {i < words.length - 1 && " "}
        </span>
      ))}
    </h1>
  )
}

/** Any CSS colour as #rrggbb: not every phone's bar understands the newer ways to write one */
function plainColour(css: string) {
  const c = document.createElement("canvas").getContext("2d", { willReadFrequently: true })
  if (!c) return css
  c.fillStyle = css
  c.fillRect(0, 0, 1, 1)
  return `#${[...c.getImageData(0, 0, 1, 1).data].slice(0, 3).map(v => v.toString(16).padStart(2, "0")).join("")}`
}

/** What both screens have in common: the app underneath rests, the phone's own bar takes the colour, Back and Escape close */
export function Stage({ children, leaving, onClose, open, ref, className }: { children: React.ReactNode; leaving: boolean; onClose: () => void; open?: boolean; ref?: React.RefObject<HTMLDivElement | null>; className?: string }) {
  const own = useRef<HTMLDivElement>(null)
  const root = ref ?? own
  useBackToClose(!leaving, onClose)

  useEffect(() => {
    if (leaving) return
    const app = document.querySelector<HTMLElement>("[data-app-shell]")
    app?.setAttribute("inert", "")
    root.current?.focus({ preventScroll: true })
    const bar = document.querySelector('meta[name="theme-color"]:not([media])')
    const colour = root.current && plainColour(getComputedStyle(root.current).backgroundColor)
    const was = bar?.getAttribute("content")
    if (bar && colour) bar.setAttribute("content", colour)
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose() }
    window.addEventListener("keydown", onKey)
    return () => {
      app?.removeAttribute("inert")
      window.removeEventListener("keydown", onKey)
      if (bar && was) bar.setAttribute("content", was)
    }
  }, [leaving, onClose, root])

  // The last screen opens out of the photo on the profile page
  useLayoutEffect(() => {
    const el = root.current
    if (!open || !el || calm()) return
    const b = findSpot("photo")?.getBoundingClientRect(), z = pageZoom()
    const at = b ? `${(b.x + b.width / 2) / z}px ${(b.y + b.height / 2) / z}px` : "50% 40%"
    el.animate([{ clipPath: `circle(${b ? b.width / z / 2 : 0}px at ${at})` }, { clipPath: `circle(150% at ${at})` }], { duration: 820, easing: "cubic-bezier(0.7,0,0.2,1)" })
  }, [open, root])

  return (
    <div ref={root} role="dialog" aria-modal="true" aria-labelledby="setup-title" aria-describedby="setup-text" tabIndex={-1} data-leaving={leaving || undefined} data-open={open || undefined} inert={leaving} className={`setup-screen setup-stage fixed inset-0 z-[1200] overflow-y-auto overflow-x-hidden overscroll-contain outline-none ${className ?? ""}`}>
      {children}
    </div>
  )
}

/** Leaves from the berries' sprouts, blown up once when the card lands */
export function Leaves() {
  const all = [[-150, -150, -200, 0], [-104, -196, 160, 60], [-46, -168, -120, 20], [14, -210, 220, 90], [66, -160, -180, 40], [120, -186, 140, 70], [164, -132, 200, 30], [-186, -96, 140, 110], [190, -84, -160, 100], [-80, -120, 260, 130], [92, -112, -240, 120]]
  return (
    <span aria-hidden="true" className="absolute left-1/2 top-2 pointer-events-none">
      {all.map(([x, y, turn, wait], i) => (
        <svg key={i} viewBox="-2 -16 32 20" className="setup-leaf absolute -left-4 w-8 h-5" style={{ "--x": `${x}px`, "--y": `${y}px`, "--turn": `${turn}deg`, animationDelay: `${1450 + wait}ms` } as React.CSSProperties}>
          <path d="M0 0 C6 -14 22 -14 26 -5 C18 3 8 3 0 0Z" fill={i % 2 ? "#22C55E" : "#4ADE80"} stroke="#14532D" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      ))}
    </span>
  )
}
