'use client'

import { useEffect, useState } from "react"
import { createPortal } from "react-dom"
import { Check, Heart, MessageCircle, Repeat2, Snowflake, X } from "lucide-react"
import { BottomSheet } from "@/components/ui/smooth-sheet"
import { useTheme } from "@/components/theme-provider"
import {
  ACCENTS, applyAppearanceClasses, readAccent, readBackground, readTracky, readSnow,
  saveAccent, saveBackground, saveTracky, saveSnow, type AccentId, type Background,
} from "@/lib/appearance"
import { TrackyIcon } from "@/components/guide/tracky"

const BACKGROUNDS: { id: Background; label: string; bg: string; fg: string; ring: string }[] = [
  { id: "light", label: "Light", bg: "#ffffff", fg: "#0f1419", ring: "#cfd9de" },
  { id: "dim", label: "Dim", bg: "#15202b", fg: "#f7f9f9", ring: "#38444d" },
  { id: "dark", label: "Lights out", bg: "#000000", fg: "#e7e9ea", ring: "#2f3336" },
]

/** Swap colours inside a view transition when the browser has one, so the change is a soft cross-fade */
function withTransition(fn: () => void) {
  const d = document as Document & { startViewTransition?: (cb: () => void) => unknown }
  if (d.startViewTransition && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) d.startViewTransition(fn)
  else fn()
}

function Body({ onClose }: { onClose: () => void }) {
  const { setTheme } = useTheme()
  // Only rendered in the browser (sheet / portal), so saved values can be read straight away
  const [accent, setAccent] = useState<AccentId>(readAccent)
  const [bg, setBg] = useState<Background>(readBackground)
  const [snow, setSnow] = useState(readSnow)
  const [berry, setBerry] = useState(readTracky)

  const chooseAccent = (a: AccentId) => {
    setAccent(a)
    withTransition(() => { saveAccent(a); applyAppearanceClasses(false) })
  }
  const chooseBg = (b: Background) => {
    setBg(b)
    saveBackground(b)
    // setTheme handles the light/dark class (with its own cross-fade); Dim is applied right after
    setTheme(b === "light" ? "light" : "dark")
    requestAnimationFrame(() => applyAppearanceClasses(false))
  }
  const toggleSnow = () => { const next = !snow; setSnow(next); saveSnow(next) }

  return (
    <div className="pb-[max(16px,env(safe-area-inset-bottom))]">
      <div className="flex items-start gap-3 px-5 pt-4 pb-2">
        <div className="min-w-0 flex-1">
          <h2 className="text-[20px] font-extrabold tracking-[-0.01em] text-[#0f1419] dark:text-[#e7e9ea]">Display</h2>
          <p className="mt-0.5 text-[14px] leading-5 text-[#536471] dark:text-[#71767b]">Make Trackr yours. Saved on this device.</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" data-offline-ok className="-mr-2 -mt-1 grid place-items-center w-9 h-9 rounded-full text-[#0f1419] hover:bg-[#0f1419]/10 dark:text-[#e7e9ea] dark:hover:bg-white/10 transition-colors">
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      {/* Live preview */}
      <div className="mx-5 mt-2 rounded-2xl ring-1 ring-[#eff3f4] dark:ring-[#2f3336] p-3.5">
        <div className="flex gap-3">
          <span className="w-10 h-10 shrink-0 rounded-full bg-violet-600 grid place-items-center text-white font-bold text-[15px]">T</span>
          <div className="min-w-0 flex-1">
            <p className="text-[14px] leading-5"><span className="font-bold text-[#0f1419] dark:text-[#e7e9ea]">Trackr</span> <span className="text-[#536471] dark:text-[#71767b]">@trackr · 2m</span></p>
            <p className="mt-0.5 text-[15px] leading-5 text-[#0f1419] dark:text-[#e7e9ea]">Day 42 of DSA. Solved <span className="text-violet-600 dark:text-violet-400">#graphs</span> in one go today.</p>
            <div className="mt-2 flex items-center gap-6 text-[13px] text-[#536471] dark:text-[#71767b]">
              <span className="flex items-center gap-1.5"><MessageCircle className="w-4 h-4" aria-hidden="true" />4</span>
              <span className="flex items-center gap-1.5"><Repeat2 className="w-4 h-4" aria-hidden="true" />2</span>
              <span className="flex items-center gap-1.5 text-violet-600 dark:text-violet-400"><Heart className="w-4 h-4 fill-current" aria-hidden="true" />38</span>
            </div>
          </div>
        </div>
      </div>

      {/* Colour */}
      <p className="px-5 mt-5 mb-2.5 text-[13px] font-bold uppercase tracking-[0.06em] text-[#536471] dark:text-[#71767b]">Colour</p>
      <div className="px-5 grid grid-cols-6 gap-2" role="radiogroup" aria-label="Accent colour">
        {ACCENTS.map(a => {
          const sel = a.id === accent
          return (
            <button
              key={a.id}
              type="button"
              role="radio"
              aria-checked={sel}
              aria-label={a.label}
              title={a.label}
              data-offline-ok
              onClick={() => chooseAccent(a.id)}
              className="group flex flex-col items-center gap-1.5"
            >
              <span
                className={`relative grid place-items-center w-11 h-11 rounded-full transition-transform duration-150 active:scale-90 ${sel ? "scale-100" : "group-hover:scale-105"}`}
                style={{ background: a.swatch, boxShadow: sel ? `0 0 0 3px var(--sheet-bg, #fff), 0 0 0 5px ${a.swatch}` : undefined }}
              >
                {sel && <Check className="w-5 h-5 text-white" strokeWidth={3} aria-hidden="true" />}
              </span>
              <span className={`text-[11px] font-semibold ${sel ? "text-[#0f1419] dark:text-[#e7e9ea]" : "text-[#536471] dark:text-[#71767b]"}`}>{a.label}</span>
            </button>
          )
        })}
      </div>

      {/* Background */}
      <p className="px-5 mt-5 mb-2.5 text-[13px] font-bold uppercase tracking-[0.06em] text-[#536471] dark:text-[#71767b]">Background</p>
      <div className="px-5 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Background">
        {BACKGROUNDS.map(b => {
          const sel = b.id === bg
          return (
            <button
              key={b.id}
              type="button"
              role="radio"
              aria-checked={sel}
              data-offline-ok
              onClick={() => chooseBg(b.id)}
              className={`flex items-center gap-2.5 h-14 px-3 rounded-xl text-left transition-[box-shadow] duration-150 active:scale-[0.98] ${sel ? "ring-2 ring-violet-600" : "ring-1"}`}
              style={{ background: b.bg, color: b.fg, ...(sel ? {} : { boxShadow: `inset 0 0 0 1px ${b.ring}` }) }}
            >
              <span className={`grid place-items-center w-5 h-5 shrink-0 rounded-full ${sel ? "bg-violet-600" : ""}`} style={sel ? undefined : { boxShadow: `inset 0 0 0 2px ${b.ring}` }}>
                {sel && <Check className="w-3.5 h-3.5 text-white" strokeWidth={3.2} aria-hidden="true" />}
              </span>
              <span className="text-[14px] font-bold leading-tight">{b.label}</span>
            </button>
          )
        })}
      </div>

      {/* Effects */}
      <p className="px-5 mt-5 mb-1 text-[13px] font-bold uppercase tracking-[0.06em] text-[#536471] dark:text-[#71767b]">Effects</p>
      <button
        type="button"
        role="switch"
        aria-checked={snow}
        data-offline-ok
        onClick={toggleSnow}
        className="w-full flex items-center gap-3.5 px-5 py-3 text-left active:bg-black/[0.04] dark:active:bg-white/[0.06]"
      >
        <span className="grid place-items-center w-10 h-10 shrink-0 rounded-full bg-sky-50 text-sky-500 dark:bg-sky-950/50 dark:text-sky-300">
          <Snowflake className={`w-5 h-5 ${snow ? "animate-[spin_6s_linear_infinite]" : ""}`} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-bold text-[#0f1419] dark:text-[#e7e9ea]">Snowfall</span>
          <span className="block text-[13px] leading-4 text-[#536471] dark:text-[#71767b]">Light snow drifting over the app</span>
        </span>
        <span className={`relative w-11 h-6 shrink-0 rounded-full transition-colors duration-200 ${snow ? "bg-violet-600" : "bg-[#cfd9de] dark:bg-[#38444d]"}`}>
          <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-[left] duration-200 ${snow ? "left-[22px]" : "left-0.5"}`} />
        </span>
      </button>
      <button
        type="button"
        role="switch"
        aria-checked={berry}
        data-offline-ok
        onClick={() => { setBerry(!berry); saveTracky(!berry) }}
        className="w-full flex items-center gap-3.5 px-5 py-3 text-left active:bg-black/[0.04] dark:active:bg-white/[0.06]"
      >
        <span className="grid place-items-center w-10 h-10 shrink-0 rounded-full bg-violet-600/10 text-violet-600 dark:text-violet-400">
          <TrackyIcon className="w-[22px] h-[22px]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-bold text-[#0f1419] dark:text-[#e7e9ea]">Tracky</span>
          <span className="block text-[13px] leading-4 text-[#536471] dark:text-[#71767b]">The berry on the post button who answers questions</span>
        </span>
        <span className={`relative w-11 h-6 shrink-0 rounded-full transition-colors duration-200 ${berry ? "bg-violet-600" : "bg-[#cfd9de] dark:bg-[#38444d]"}`}>
          <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-[left] duration-200 ${berry ? "left-[22px]" : "left-0.5"}`} />
        </span>
      </button>
    </div>
  )
}

export function AppearanceSheet({ open, onClose, isPhone }: { open: boolean; onClose: () => void; isPhone: boolean }) {
  useEffect(() => {
    if (!open || isPhone) return
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose() }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, isPhone, onClose])

  if (isPhone) {
    return (
      <BottomSheet open={open} onClose={onClose} label="Display settings" zIndex={210}>
        <Body onClose={onClose} />
      </BottomSheet>
    )
  }
  if (!open || typeof document === "undefined") return null
  return createPortal(
    <div className="fixed inset-0 z-[210] grid place-items-center p-4" role="dialog" aria-modal="true" aria-label="Display settings">
      <div className="absolute inset-0 bg-[#0f1419]/40 dark:bg-[#5b7083]/30 animate-in fade-in duration-150" onClick={onClose} />
      <div className="relative w-full max-w-[480px] overflow-hidden rounded-2xl bg-white dark:bg-black shadow-[0_20px_60px_-20px_rgba(0,0,0,.45)] dark:ring-1 dark:ring-[#2f3336] animate-in fade-in zoom-in-95 duration-200">
        <Body onClose={onClose} />
      </div>
    </div>,
    document.body
  )
}
