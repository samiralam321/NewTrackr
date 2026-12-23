'use client'

/**
 * Small pointers inside Edit profile while someone is being shown around. They only point: the form is the same one
 * as always, and everything in it can be used in any order.
 */

import { useEffect, useRef, useState } from "react"
import { GuideBerry } from "@/components/onboarding/setup-parts"
import { useSetup } from "@/lib/onboarding"
import { pageZoom } from "@/lib/layout-width"

type Hint = { at: string; text: string; ok?: string; onOk?: () => void }
type Form = {
  screen: "avatar" | "banner" | "college" | null
  photoPicked: boolean
  bannerPicked: boolean
  bannerUpload: boolean
  changed: boolean
  /** Nothing was filled in, which is fine: the button says Done instead of Save */
  canFinish: boolean
  bio: string
  college: string
  website: string
}

/** What to point at next, or nothing */
export function useSetupHint(on: boolean, form: Form): Hint | null {
  const { stage } = useSetup()
  const touring = stage === "tour"
  const [passed, setPassed] = useState<string[]>([])
  const pass = (at: string) => setPassed(p => [...p, at])
  // Someone still typing isn't sent to the next field with every letter
  const text = `${form.bio}|${form.website}`
  const [settled, setSettled] = useState(text)
  useEffect(() => {
    if (!touring) return
    const t = setTimeout(() => setSettled(text), 1100)
    return () => clearTimeout(t)
  }, [touring, text])

  if (!on || !touring || settled !== text) return null
  if (form.screen === "avatar") return form.photoPicked
    ? { at: "save-photo", text: "Looks good. Save it." }
    : { at: "upload", text: "Add a photo of you, or be one of our berries." }
  if (form.screen === "banner") return form.bannerPicked
    ? { at: "save-photo", text: "Good pick. Save it." }
    : { at: "upload", text: form.bannerUpload ? "Use a photo of yours, or a scene that moves." : "Pick the scene that feels like you. They all move." }
  if (form.screen) return null
  const todo: (Hint & { empty: boolean })[] = [
    { at: "name", empty: true, text: "Your name and @username. Right like this?", ok: "Yes" },
    { at: "bio", empty: !form.bio.trim(), text: "One line is plenty: what you study, what you're building.", ok: "Skip" },
    { at: "college", empty: !form.college.trim(), text: "Add your college, so classmates can find you.", ok: "Skip" },
    { at: "website", empty: !form.website.trim(), text: "Got a GitHub, portfolio or LinkedIn? It's optional.", ok: "Skip" },
  ]
  const next = todo.find(h => h.empty && !passed.includes(h.at))
  if (next) return { ...next, onOk: () => pass(next.at) }
  if (form.changed) return { at: "save", text: "All good? Save it." }
  return form.canFinish ? { at: "save", text: "That's fine too. Tap Done." } : null
}

export function SetupHint({ at, text, ok, onOk }: Hint) {
  const root = useRef<HTMLDivElement>(null)
  const ring = useRef<HTMLSpanElement>(null)
  const bubble = useRef<HTMLDivElement>(null)
  const arrow = useRef<HTMLSpanElement>(null)

  // A field further down is scrolled to
  useEffect(() => {
    const t = setTimeout(() => {
      const target = root.current?.parentElement?.querySelector<HTMLElement>(`[data-hint="${at}"]`)
      const list = target?.closest("form")
      if (!target || !list || at === "save") return
      const a = target.getBoundingClientRect(), b = list.getBoundingClientRect()
      if (a.bottom + 110 > b.bottom || a.top < b.top) target.scrollIntoView({ block: "center", behavior: "smooth" })
    }, 60)
    return () => clearTimeout(t)
  }, [at])

  useEffect(() => {
    let raf = 0, drawn = "", still = 0
    const frame = (t: number) => {
      raf = requestAnimationFrame(frame)
      const box = root.current?.parentElement
      const target = box && [...box.querySelectorAll<HTMLElement>(`[data-hint="${at}"]`)].find(el => !el.closest("[data-out]") && !el.closest("[inert]"))
      if (!box || !target || !bubble.current) { if (root.current) root.current.style.opacity = "0"; still = 0; return }
      const z = pageZoom(), a = target.getBoundingClientRect(), b = box.getBoundingClientRect(), W = b.width / z, H = b.height / z
      // A round button, a tile, or a whole line of the form (which runs to the edge of the screen)
      const kind = at === "upload" ? (Math.abs(a.width - a.height) < 1 ? "round" : "tile") : at.startsWith("save") ? "round" : "line"
      const pad = kind === "line" ? 0 : 5
      const y = (a.y - b.y) / z - pad, h = a.height / z + pad * 2
      const x = kind === "line" ? 8 : (a.x - b.x) / z - pad, w = kind === "line" ? W - 16 : a.width / z + pad * 2
      const inside = y + h > 56 && y < H - 30 || at.startsWith("save")
      const cw = bubble.current.offsetWidth, ch = bubble.current.offsetHeight
      const key = [x, y, w, h, W, H, cw, ch, inside].join()
      if (key !== drawn) drawn = key
      else if (!still) still = t
      // Not while the screen is still sliding in: once it has stood still for a moment, it stays
      root.current!.style.opacity = inside && still && t - still > 100 ? "1" : "0"
      Object.assign(ring.current!.style, { transform: `translate3d(${x}px,${y}px,0)`, width: `${w}px`, height: `${h}px`, borderRadius: kind === "round" ? "999px" : kind === "tile" ? "20px" : "14px" })
      const middle = kind === "line" ? x + 60 : x + w / 2
      const left = Math.max(12, Math.min(W - cw - 12, middle - cw / 2))
      const below = y + h + (kind === "tile" ? 34 : 12) + ch < H - 8
      const top = below ? y + h + (kind === "line" ? 10 : kind === "tile" ? 34 : 12) : y - 12 - ch
      bubble.current.style.transform = `translate3d(${left}px,${top}px,0)`
      arrow.current!.style.left = `${Math.max(18, Math.min(cw - 18, middle - left)) - 6}px`
      arrow.current!.style.top = below ? "-5px" : `${ch - 8}px`
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [at])

  return (
    <div ref={root} className="absolute inset-0 z-[12] pointer-events-none overflow-hidden transition-opacity duration-200" style={{ opacity: 0 }}>
      <span ref={ring} aria-hidden="true" className="absolute left-0 top-0"><span className="setup-ring-violet absolute inset-0 rounded-[inherit] border-2 border-violet-600 dark:border-violet-400" /></span>
      <div ref={bubble} role="status" className="absolute left-0 top-0 max-w-[316px]">
        <span ref={arrow} aria-hidden="true" className="setup-note absolute w-3 h-3 rotate-45 rounded-[3px]" />
        <div key={at} className="setup-note setup-swap relative flex items-center gap-2.5 rounded-[20px] pl-3 pr-2 py-2 min-h-12 shadow-[0_14px_30px_-12px_rgba(0,0,0,0.55)]">
          <GuideBerry uid="hint" className="w-[30px] shrink-0 -my-1" />
          <span className={`text-[14.5px] leading-[19px] font-semibold py-0.5 ${ok ? "" : "pr-2"}`}>{text}</span>
          {ok && <button type="button" data-offline-ok onClick={onOk} className="pointer-events-auto shrink-0 h-9 px-3 rounded-full text-[13px] font-bold whitespace-nowrap bg-white/15 hover:bg-white/25 dark:bg-black/[0.07] dark:hover:bg-black/[0.12] active:scale-95 transition-[transform,background-color] cursor-pointer">{ok}</button>}
        </div>
      </div>
    </div>
  )
}
