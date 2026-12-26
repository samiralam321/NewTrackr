'use client'

/** The Trackr berry for the landing page. Its eyes follow the pointer, and its mood changes the face. No animation library. */

import { useEffect, useId, useRef } from "react"

export type BerryMood = "idle" | "happy" | "sad"

export function Berry({ mood = "idle", className = "" }: { mood?: BerryMood; className?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "")
  const svg = useRef<SVGSVGElement>(null)
  const eyes = useRef<SVGGElement>(null)

  useEffect(() => {
    if (!matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches) return
    let frame = 0
    const look = (e: PointerEvent) => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        const r = svg.current?.getBoundingClientRect()
        if (!r || !eyes.current || r.bottom < 0 || r.top > innerHeight) return
        const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height * 0.6)
        const far = Math.hypot(dx, dy) || 1, pull = Math.min(1, far / 220) * 4.5
        eyes.current.style.transform = `translate(${(dx / far) * pull}px, ${(dy / far) * pull}px)`
      })
    }
    addEventListener("pointermove", look, { passive: true })
    return () => { removeEventListener("pointermove", look); cancelAnimationFrame(frame) }
  }, [])

  return (
    <svg ref={svg} viewBox="0 0 120 124" className={`lb-berry ${className}`} data-mood={mood} aria-hidden="true">
      <defs>
        <radialGradient id={`b${id}`} cx="38%" cy="30%" r="75%">
          <stop offset="0" stopColor="#CDB6FF" /><stop offset=".55" stopColor="#A47BFA" /><stop offset="1" stopColor="#7C4DEB" />
        </radialGradient>
        <linearGradient id={`l${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#A6E57A" /><stop offset="1" stopColor="#5DB24A" />
        </linearGradient>
      </defs>
      <ellipse cx="60" cy="118" rx="32" ry="4" fill="#1E1738" opacity=".2" />
      <g className="lb-body">
        <g className="lb-sprout" stroke="#2F7A2A" strokeWidth="2.4" strokeLinejoin="round" fill={`url(#l${id})`}>
          <path d="M60 36C60 30 60 26 61 22" stroke="#3F8F35" strokeWidth="5" strokeLinecap="round" fill="none" />
          <path d="M60 24C48 8 30 10 27 18C25 26 42 32 60 25Z" />
          <path d="M61 24C72 7 91 9 94 17C96 25 79 32 61 25Z" />
        </g>
        <ellipse cx="60" cy="74" rx="44" ry="40" fill={`url(#b${id})`} stroke="#5531C9" strokeWidth="3.2" />
        <ellipse cx="40" cy="52" rx="12" ry="7" fill="#fff" opacity=".35" transform="rotate(-25 40 52)" />
        <ellipse cx="33" cy="87" rx="7" ry="4.2" fill="#FF8FB8" opacity=".55" />
        <ellipse cx="87" cy="87" rx="7" ry="4.2" fill="#FF8FB8" opacity=".55" />
        {mood === "happy" ? (
          <g stroke="#2A1B4D" strokeWidth="3.6" strokeLinecap="round" fill="none">
            <path d="M37 76Q44 67 51 76" /><path d="M69 76Q76 67 83 76" /><path d="M48 87Q60 104 72 87Z" fill="#2A1B4D" strokeLinejoin="round" />
          </g>
        ) : (
          <>
            <g ref={eyes} className="lb-look">
              <g className="lb-eyes">
                <ellipse cx="44" cy="75" rx="7.5" ry="8.5" fill="#2A1B4D" /><ellipse cx="76" cy="75" rx="7.5" ry="8.5" fill="#2A1B4D" />
                <circle cx="46.5" cy="71.5" r="2.6" fill="#fff" /><circle cx="78.5" cy="71.5" r="2.6" fill="#fff" />
              </g>
            </g>
            <path d={mood === "sad" ? "M52 97Q60 90 68 97" : "M51 91Q60 100 69 91"} stroke="#2A1B4D" strokeWidth="3" strokeLinecap="round" fill="none" />
          </>
        )}
      </g>
    </svg>
  )
}
