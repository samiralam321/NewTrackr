'use client'

import { memo, useEffect, useRef, useState, useSyncExternalStore } from "react"
import { createPortal } from "react-dom"
import { TrackyBehind, TrackyFront, type Pose } from "@/components/guide/tracky"
import { readTracky } from "@/lib/appearance"
import { askTracky } from "@/lib/guide/open"
import { isPhoneLayout, pageZoom } from "@/lib/layout-width"

const MET = "trackr_tracky_met"
const WAVED = "trackr_tracky_waved"
const has = (store: Storage, key: string) => { try { return !!store.getItem(key) } catch { return true } }
const note = (store: Storage, key: string) => { try { store.setItem(key, "1") } catch {} }

const onAppearance = (cb: () => void) => {
  window.addEventListener("trackr:appearance", cb)
  return () => window.removeEventListener("trackr:appearance", cb)
}

/** The person is in the middle of something: setting up, writing, or another window is open */
const isOccupied = () =>
  document.hidden || document.documentElement.hasAttribute("data-setup") ||
  !!document.activeElement?.matches("input, textarea, select, [contenteditable='true']") ||
  [...document.querySelectorAll("[aria-modal='true']")].some(e => !e.closest("[inert]"))

/**
 * Tracky sitting on a button: on the pencil on phones, on "Post" in the menu on computers. Half of him is behind the
 * button and half in front of it, so the button needs a z-index between `back` and `front`.
 * He says hello once, waves once a visit, and gets out of the way while someone scrolls down.
 */
export const TrackyPerch = memo(function TrackyPerch({ phone, place, back, front }: { phone: boolean; place: string; back: string; front: string }) {
  const here = useSyncExternalStore(onAppearance, readTracky, () => false)
  const behind = useRef<HTMLButtonElement>(null)
  const before = useRef<HTMLSpanElement>(null)
  const [bubble, setBubble] = useState<{ left: number; top: number } | null>(null)
  const mood = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  // Written straight to the two halves: nothing is drawn again
  const act = useRef((pose: Pose, ms: number) => {
    const both = [behind.current, before.current]
    both.forEach(e => e?.setAttribute("data-pose", pose))
    clearTimeout(mood.current)
    mood.current = setTimeout(() => both.forEach(e => e?.setAttribute("data-pose", "idle")), ms)
  })

  useEffect(() => {
    if (!here || isPhoneLayout() !== phone) return
    const first = !has(localStorage, MET)
    if (!first && has(sessionStorage, WAVED)) return
    let timer: ReturnType<typeof setTimeout>
    const hello = () => {
      const el = behind.current
      if (!el || isOccupied() || el.hasAttribute("data-away") || !el.getClientRects().length) { timer = setTimeout(hello, 3000); return }
      note(sessionStorage, WAVED)
      act.current("wave", first ? 3200 : 1900)
      if (!first) return
      note(localStorage, MET)
      const r = el.getBoundingClientRect(), z = pageZoom()
      setBubble(phone ? { left: r.left / z, top: r.top / z } : { left: r.right / z, top: r.top / z })
      timer = setTimeout(() => setBubble(null), 9000)
    }
    timer = setTimeout(hello, first ? 4200 : 2600)
    return () => clearTimeout(timer)
  }, [here, phone])

  // A sign of life now and then, not while the list moves or the app is in the background
  useEffect(() => {
    if (!here || isPhoneLayout() !== phone) return
    let timer: ReturnType<typeof setTimeout>
    const both = () => [behind.current, before.current]
    const live = () => {
      const on = !document.hidden && !behind.current?.hasAttribute("data-away")
      both().forEach(e => e?.toggleAttribute("data-live", on))
      timer = setTimeout(() => { both().forEach(e => e?.removeAttribute("data-live")); timer = setTimeout(live, 6000 + Math.random() * 6000) }, 2450)
    }
    timer = setTimeout(live, 2000)
    return () => clearTimeout(timer)
  }, [here, phone])

  // A post went out, or a tick was earned: he is happy too
  useEffect(() => {
    if (!here) return
    const cheer = () => act.current("happy", 2000)
    window.addEventListener("post-created", cheer)
    window.addEventListener("badge-earned", cheer)
    return () => { window.removeEventListener("post-created", cheer); window.removeEventListener("badge-earned", cheer); clearTimeout(mood.current) }
  }, [here])

  // Phones: scrolling down he ducks behind the pencil, and is back as soon as the list rests or moves up
  useEffect(() => {
    if (!here || !phone) return
    let last = 0, list: EventTarget | null = null, away = false
    let rest: ReturnType<typeof setTimeout> | undefined
    const set = (next: boolean) => {
      if (next === away) return
      away = next
      ;[behind.current, before.current].forEach(e => e?.toggleAttribute("data-away", next))
      if (next) setBubble(null)
    }
    const onScroll = (e: Event) => {
      const t = e.target
      if (!(t instanceof HTMLElement) || t.scrollHeight <= t.clientHeight + 40) return
      if (t !== list) { list = t; last = t.scrollTop; return }
      const by = t.scrollTop - last
      if (Math.abs(by) < 6) return
      last = t.scrollTop
      set(by > 0)
      clearTimeout(rest)
      rest = setTimeout(() => set(false), 900)
    }
    document.addEventListener("scroll", onScroll, { capture: true, passive: true })
    return () => { document.removeEventListener("scroll", onScroll, { capture: true }); clearTimeout(rest) }
  }, [here, phone])

  if (!here) return null
  const open = () => { setBubble(null); note(localStorage, MET); askTracky() }

  return (
    <>
      <button
        ref={behind}
        type="button"
        data-offline-ok
        data-tracky=""
        data-pose="idle"
        onClick={open}
        onPointerEnter={e => { if (e.pointerType === "mouse") act.current("wave", 1300) }}
        aria-label="Ask Tracky, the Trackr guide"
        className={`jm-perch jm-perch-back jm-lazy ${place} ${back} cursor-pointer rounded-t-full outline-none focus-visible:ring-2 focus-visible:ring-violet-600`}
        style={{ pointerEvents: "auto" }}
      >
        <TrackyBehind />
      </button>
      <span ref={before} aria-hidden="true" data-pose="idle" className={`jm-perch jm-perch-front jm-lazy ${place} ${front}`}><TrackyFront /></span>
      {bubble && createPortal(
        <button
          type="button"
          onClick={open}
          data-offline-ok
          className={`jm-bubble fixed z-[60] w-[214px] cursor-pointer rounded-[20px] bg-[#0f1419] dark:bg-[#e7e9ea] px-4 py-3 text-left text-white dark:text-[#0f1419] shadow-[0_10px_28px_rgba(15,20,25,0.28)] ${phone ? "origin-bottom-right rounded-br-[5px]" : "origin-bottom-left rounded-bl-[5px]"}`}
          style={phone ? { left: bubble.left - 208, top: bubble.top - 40 } : { left: bubble.left + 4, top: bubble.top - 44 }}
        >
          <span className="block text-[15px] font-bold leading-5">Hi, I&apos;m Tracky!</span>
          <span className="mt-0.5 block text-[14px] leading-[19px] opacity-85">Ask me anything about Trackr. I live on this button.</span>
        </button>,
        document.body
      )}
    </>
  )
})
