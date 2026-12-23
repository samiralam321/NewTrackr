'use client'

/**
 * First-time setup. Three acts:
 *  1. Welcome: your name on a coloured stage, and the Trackr characters falling in as toys to play with.
 *  2. Tour: a spotlight on the real photo, banner and Edit profile button of your profile page. Nothing here edits
 *     anything: the real buttons open the real Edit profile, and lib/onboarding.ts notices what was saved.
 *  3. Finish: the stage opens again, with your profile as a card in your hand.
 * The stage closes into a circle on the real photo, where the spotlight takes over, so it is one movement throughout.
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { usePathname, useRouter } from "next/navigation"
import { Check, Loader2 } from "lucide-react"
import { BerryPile, type PileHandle } from "@/components/onboarding/berry-pile"
import { ProfilePass } from "@/components/onboarding/profile-pass"
import { GuideBerry, ProgressGlyph } from "@/components/onboarding/setup-parts"
import { pageZoom } from "@/lib/layout-width"
import { closeSetup, enterTour, hasOwnPhoto, nextStep, skipSetup, startSetup, useSetup, type Person, type SetupStep } from "@/lib/onboarding"
import { onOverlayEntry, useBackToClose } from "@/lib/overlay-history"
import { getUserHandle } from "@/lib/utils/user"

/** How long the welcome takes to close around the photo */
const IRIS_MS = 900

type Box = { x: number; y: number; w: number; h: number; r: number }
/** People are greeted by their first name, which also leaves room for big letters */
const callName = (person: Person) => {
  const words = person.full_name?.trim().split(/\s+/) ?? []
  // "Md Samir" and "S. Priya" keep both: the first word alone is no name
  return (words[0]?.replace(/\W/g, "").length ?? 0) < 3 && /^[\x00-\u024f]/.test(words[0] ?? "") ? words.slice(0, 2).join(" ") : words[0] ?? ""
}
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches

function findSpot(step: SetupStep) {
  return [...document.querySelectorAll<HTMLElement>(`[data-setup-spot="${step}"]`)].find(el =>
    el.getBoundingClientRect().width > 0 && !el.closest("[data-parked]") && el.checkVisibility?.() !== false)
}

export function SetupFlow() {
  const { stage, person } = useSetup()
  const [from, setFrom] = useState<Box | null>(null)
  const [leaving, setLeaving] = useState(false)

  const arrive = useCallback((start: Box | null) => {
    setFrom(start)
    setLeaving(true)
    enterTour()
    setTimeout(() => setLeaving(false), IRIS_MS + 20)
  }, [])

  if (!person) return null
  return createPortal(
    <>
      {stage === "tour" && <Tour from={from} />}
      {(stage === "welcome" || leaving) && <Welcome key="welcome" person={person} leaving={leaving} onArrive={arrive} />}
      {stage === "finish" && <Finish person={person} />}
    </>,
    document.body,
  )
}

// Full screens -----------------------------------------------------------------------------------------------

const PRIMARY = "setup-cta relative shrink-0 whitespace-nowrap inline-flex items-center justify-center h-[58px] px-9 rounded-full bg-white text-[#0f1419] text-[18px] font-bold tracking-[-0.01em] cursor-pointer active:scale-[0.96] transition-transform outline-none focus-visible:ring-[3px] focus-visible:ring-white focus-visible:ring-offset-[3px] focus-visible:ring-offset-violet-600"
const QUIET = "shrink-0 whitespace-nowrap h-[50px] px-6 rounded-full text-[16px] font-semibold text-white cursor-pointer hover:bg-white/15 active:scale-[0.97] transition-transform outline-none focus-visible:ring-2 focus-visible:ring-white"

/** The words of a headline, letter by letter. Scripts whose letters join stay whole. */
function Headline({ text, size }: { text: string; size: string }) {
  const words = text.split(/\s+/)
  const longest = Math.max(...words.map(w => w.length))
  const start = words.map((_, i) => words.slice(0, i).join("").length)
  return (
    <h1 id="setup-title" aria-label={text} className="setup-headline font-extrabold tracking-[-0.055em] leading-[0.98] text-white" style={{ "--n": Math.max(4, longest), fontSize: size } as React.CSSProperties}>
      {words.map((w, i) => (
        <span key={i} aria-hidden="true">
          <span className={longest > 15 ? "[overflow-wrap:anywhere]" : "inline-block whitespace-nowrap"}>
            {(/[^\u0000-\u024f’]/.test(w) || w.length > 15 ? [w] : [...w]).map((c, j) => (
              <span key={j} className={`setup-letter ${w.length > 15 ? "" : "inline-block"}`} style={{ animationDelay: `${120 + (start[i] + j) * 34}ms` }}>{c}</span>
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
function Stage({ children, leaving, onClose, open, ref, className }: { children: React.ReactNode; leaving: boolean; onClose: () => void; open?: boolean; ref?: React.RefObject<HTMLDivElement | null>; className?: string }) {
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

function Welcome({ person, leaving, onArrive }: { person: Person; leaving: boolean; onArrive: (from: Box | null) => void }) {
  const { setup } = useSetup()
  const [going, setGoing] = useState(false)
  const [late, setLate] = useState(false)
  const pathname = usePathname()
  const router = useRouter()
  const root = useRef<HTMLDivElement>(null)
  const top = useRef<HTMLDivElement>(null)
  const floor = useRef<HTMLDivElement>(null)
  const pile = useRef<PileHandle>(null)
  const again = !!setup?.did.length
  const name = callName(person)

  const go = () => {
    setLate(false)
    setGoing(true)
    pile.current?.hop()
    startSetup()
    if (pathname !== "/profile") {
      // The step in the history that was made for this screen becomes the profile page
      if (onOverlayEntry()) router.replace("/profile")
      else router.push("/profile")
    }
  }

  // The profile page is on its way. As soon as the real photo is there, the whole stage closes around it.
  const step = setup?.step ?? "photo"
  useEffect(() => {
    if (!going || leaving) return
    const since = Date.now()
    const t = setInterval(() => {
      if (Date.now() - since < 450) return // the jump is seen
      const el = window.location.pathname === "/profile" ? findSpot(step) : undefined
      if (el) {
        clearInterval(t)
        const b = el.getBoundingClientRect(), z = pageZoom()
        const box = { x: b.x / z, y: b.y / z, w: b.width / z, h: b.height / z, r: b.height / z / 2 }
        const cx = box.x + box.w / 2, cy = box.y + box.h / 2, stage = root.current
        if (stage && !calm()) {
          pile.current?.gather(cx, cy + stage.scrollTop)
          const at = `${cx}px ${cy}px`, small = `circle(${Math.min(box.w, box.h) / 2}px at ${at})`
          stage.animate([{ clipPath: `circle(140% at ${at})`, opacity: 1 }, { clipPath: small, opacity: 1, offset: 0.8 }, { clipPath: small, opacity: 0 }], { duration: IRIS_MS, easing: "cubic-bezier(0.65,0,0.25,1)", fill: "forwards" })
        } else if (stage) stage.style.opacity = "0"
        onArrive(box)
      } else if (Date.now() - since > 12000) {
        setGoing(false)
        setLate(true)
      }
    }, 60)
    return () => clearInterval(t)
  }, [going, leaving, step, onArrive])

  return (
    <Stage ref={root} leaving={leaving} onClose={skipSetup} className="is-welcome">
      <div className="relative min-h-full flex flex-col md:items-center">
        <BerryPile ref={pile} top={top} floor={floor} tag={getUserHandle(person)} />
        <div className="setup-words relative pointer-events-none px-6 md:text-center pt-[max(3.25rem,calc(env(safe-area-inset-top)+2rem))] md:pt-[9svh]">
          <Headline text={again ? `Welcome back${name ? `, ${name}` : ""}` : name ? `Hey ${name}` : "Hey there"} size="clamp(34px, min(calc((min(var(--screen-w), 1100px) - 48px) / var(--n) / 0.61), 16svh), var(--cap))" />
          <p id="setup-text" className="setup-rise mt-4 md:mt-6 md:mx-auto max-w-[31ch] md:max-w-[40ch] text-[19px] leading-[26px] md:text-[23px] md:leading-8 font-medium text-pretty text-white/90" style={{ animationDelay: "420ms" }}>
            {again ? "Your profile is coming along. Let's finish it." : "Good to have you. Let's give you a face, a banner and a few words. It takes a minute."}
          </p>
        </div>
        <div ref={top} className="md:order-2" />
        <div className="flex-1 min-h-[132px] md:min-h-[210px] md:order-3" />
        <div ref={floor} className="w-full md:order-4" />
        <div className="setup-words setup-rise relative md:order-1 px-6 md:pt-9 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:pb-0 flex flex-col md:flex-row md:justify-center gap-1 md:gap-3" style={{ animationDelay: "560ms" }}>
          <button type="button" onClick={go} disabled={going} className={PRIMARY}>
            <span className={going ? "invisible" : ""}>{again ? "Continue" : "Let's get started"}</span>
            {going && <Loader2 className="absolute inset-0 m-auto w-6 h-6 animate-spin" aria-label="Opening your profile" />}
          </button>
          <button type="button" data-offline-ok onClick={skipSetup} className={QUIET}>Skip for now</button>
          {late && <p role="alert" className="text-center text-[15px] leading-5 font-semibold text-white">Your profile didn&apos;t load. Check your connection and try again.</p>}
        </div>
      </div>
    </Stage>
  )
}

function Finish({ person }: { person: Person }) {
  const { setup } = useSetup()
  const router = useRouter()
  const done = setup?.did.length ?? 0
  const name = callName(person)
  const pathname = usePathname()
  const [going, setGoing] = useState(false)
  const leaving = going && pathname === "/dashboard"
  // Stays until the feed is there (closing first would take the history step away that is being replaced), then fades
  const explore = () => {
    setGoing(true)
    if (onOverlayEntry()) router.replace("/dashboard")
    else router.push("/dashboard")
  }
  useEffect(() => { router.prefetch("/dashboard") }, [router])
  useEffect(() => {
    if (!leaving) return
    const t = setTimeout(closeSetup, 380)
    return () => clearTimeout(t)
  }, [leaving])
  return (
    <Stage open leaving={leaving} onClose={closeSetup}>
      <div className="min-h-full mx-auto w-full max-w-[1120px] flex flex-col md:flex-row-reverse md:items-center md:justify-between md:gap-12 lg:gap-20 px-6 md:px-12 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="flex-1 md:flex-none grid place-items-center pt-[calc(env(safe-area-inset-top)+0.5rem)] pb-5 md:py-24">
          <div className="setup-passbox w-[320px] pt-[84px] md:pt-0">
            <div className="relative">
              <ProfilePass person={person} />
              {done > 0 && <Leaves />}
            </div>
          </div>
        </div>
        <div className="relative md:flex-1 min-w-0">
          <Headline text={done === 0 ? "You're all set" : name ? `That's you, ${name}` : "That's you"} size="clamp(32px, min(calc((min(var(--screen-w), 560px) - 48px) / var(--n) / 0.61), 9svh), var(--cap2))" />
          <p id="setup-text" className="setup-rise mt-3 md:mt-6 max-w-[36ch] text-[18px] leading-[25px] md:text-[21px] md:leading-[30px] font-medium text-pretty text-white/90" style={{ animationDelay: "500ms" }}>
            {done === 3
              ? "Your profile is ready. Post what you learned today and your streak starts."
              : done === 0
                ? "Your profile works just as it is. Tap your photo, your banner or Edit profile any time to change it."
                : "A good start. Tap your photo, your banner or Edit profile whenever you want to add more."}
          </p>
          <div className="setup-rise mt-5 md:mt-9 flex flex-col md:flex-row md:flex-wrap gap-1 md:gap-3" style={{ animationDelay: "620ms" }}>
            <button type="button" onClick={explore} disabled={going} className={PRIMARY}>
              <span className={going ? "invisible" : ""}>Explore Trackr</span>
              {going && <Loader2 className="absolute inset-0 m-auto w-6 h-6 animate-spin" aria-label="Opening your feed" />}
            </button>
            <button type="button" data-offline-ok onClick={closeSetup} className={QUIET}>See my profile</button>
          </div>
        </div>
      </div>
    </Stage>
  )
}

/** Leaves from the berries' sprouts, blown up once when the card lands */
function Leaves() {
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

// The spotlight ----------------------------------------------------------------------------------------------

const PAD: Record<SetupStep, { pad: number; r: number }> = { photo: { pad: 5, r: 999 }, banner: { pad: -5, r: 18 }, details: { pad: 6, r: 999 } }

function copyFor(step: SetupStep, person: Person) {
  if (step === "photo") return hasOwnPhoto(person.avatar_url)
    ? { title: "Is this still you?", text: "Tap your photo to swap it, or keep this one.", keep: "Keep it" }
    : { title: "Start with your face", text: "Tap the circle and add a photo. It sits next to everything you post.", keep: "Not now" }
  if (step === "banner") return person.banner
    ? { title: "Happy with your banner?", text: "Tap it to pick another one, or keep it.", keep: "Keep it" }
    : { title: "Now the big picture", text: "We picked this banner for you. Tap it and choose your own.", keep: "Keep this one" }
  return { title: "Say who you are", text: "Open Edit profile. Check your name, then add your college and what you're working on. All of it is optional.", keep: "Skip this step" }
}
const CHEERS: Record<SetupStep, string> = { photo: "There you are", banner: "That's more like you", details: "Nice to meet you" }

function Tour({ from }: { from: Box | null }) {
  const { setup, person, cheer } = useSetup()
  const step = setup!.step
  const won = cheer === step
  const pathname = usePathname()
  const hole = useRef<HTMLDivElement>(null)
  const walls = useRef<(HTMLDivElement | null)[]>([])
  const tip = useRef<HTMLDivElement>(null)
  const arrow = useRef<HTMLSpanElement>(null)
  const berry = useRef<HTMLDivElement>(null)
  const layer = useRef<HTMLDivElement>(null)
  const now = useRef({ step, won })
  useLayoutEffect(() => { now.current = { step, won } })

  useBackToClose(true, skipSetup)

  // Went somewhere else (the browser's Back button): the setup waits for them
  useEffect(() => { if (pathname !== "/profile") skipSetup() }, [pathname])

  // One loop follows the real button wherever it is (scrolling, rotating, the page settling) on a soft spring
  useEffect(() => {
    let raf = 0, last = 0, drawn = ""
    let at: Box | null = from
    const speed: Box = { x: 0, y: 0, w: 0, h: 0, r: 0 }
    const still = calm()
    const frame = (t: number) => {
      raf = requestAnimationFrame(frame)
      const dt = Math.min(0.034, last ? (t - last) / 1000 : 0.016)
      last = t
      const el = findSpot(now.current.step)
      if (!el || !layer.current) return
      const z = pageZoom(), b = el.getBoundingClientRect(), { pad, r } = PAD[now.current.step]
      const W = window.innerWidth / z, H = window.innerHeight / z
      const to: Box = { x: b.x / z - pad, y: b.y / z - pad, w: b.width / z + pad * 2, h: b.height / z + pad * 2, r: 0 }
      to.r = Math.min(r, to.h / 2)
      if (!at || still) at = to
      else {
        const steps = dt > 0.02 ? 2 : 1
        for (let s = 0; s < steps; s++) for (const k of ["x", "y", "w", "h", "r"] as const) {
          speed[k] += (190 * (to[k] - at[k]) - 25 * speed[k]) * (dt / steps)
          at[k] += speed[k] * (dt / steps)
          if (Math.abs(to[k] - at[k]) < 0.1 && Math.abs(speed[k]) < 2) { at[k] = to[k]; speed[k] = 0 }
        }
      }
      const card = tip.current!, cw = card.offsetWidth, ch = card.offsetHeight
      const key = [at.x, at.y, at.w, at.h, W, H, cw, ch].map(n => n.toFixed(1)).join()
      if (key === drawn) return
      drawn = key
      const { x, y, w, h } = at
      Object.assign(hole.current!.style, { transform: `translate3d(${x}px,${y}px,0)`, width: `${w}px`, height: `${h}px`, borderRadius: `${Math.min(at.r, h / 2)}px` })
      const areas = [[0, 0, W, y], [0, y + h, W, H - y - h], [0, y, x, h], [x + w, y, W - x - w, h]]
      areas.forEach((a, i) => { const s = walls.current[i]?.style; if (s) { s.left = `${a[0]}px`; s.top = `${a[1]}px`; s.width = `${Math.max(0, a[2])}px`; s.height = `${Math.max(0, a[3])}px` } })
      const middle = x + w / 2
      const left = Math.max(16, Math.min(W - cw - 16, middle - cw / 2))
      const below = y + h + 20 + ch < H - 12
      const top = below ? y + h + 20 : Math.max(60, y - 20 - ch)
      card.style.transform = `translate3d(${left}px,${top}px,0)`
      const point = Math.max(28, Math.min(cw - 28, middle - left))
      arrow.current!.style.left = `${point - 9}px`
      arrow.current!.style.top = below ? "-7px" : `${ch - 11}px`
      // The berry stands on the free side of the arrow
      berry.current!.style.left = point < cw * 0.6 ? `${cw - 76}px` : "18px"
      layer.current.style.opacity = "1"
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the starting point is only used once
  }, [])

  // Bring the button into view, and put the keyboard on the explanation
  useEffect(() => {
    const el = findSpot(step)
    if (el) {
      const b = el.getBoundingClientRect()
      if (b.top < 60 || b.bottom > window.innerHeight * 0.55) el.scrollIntoView({ block: "center", behavior: calm() ? "auto" : "smooth" })
    }
    tip.current?.focus({ preventScroll: true })
  }, [step])

  // Enjoy it for a moment, then go on
  useEffect(() => {
    if (!won) return
    const t = setTimeout(nextStep, step === "details" ? 1500 : 2300)
    return () => clearTimeout(t)
  }, [won, step])

  // Tab goes round between the real button and the ones in the explanation. Escape puts the setup away.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.documentElement.hasAttribute("data-editing-profile")) return
      if (e.key === "Escape") { skipSetup(); return }
      if (e.key !== "Tab" || !tip.current) return
      e.preventDefault()
      const stops = [findSpot(now.current.step), ...tip.current.querySelectorAll<HTMLElement>("button")].filter((b): b is HTMLElement => !!b)
      const i = stops.indexOf(document.activeElement as HTMLElement)
      stops[(i + (e.shiftKey ? -1 : 1) + stops.length + (i < 0 && e.shiftKey ? 1 : 0)) % stops.length]?.focus({ preventScroll: true })
    }
    window.addEventListener("keydown", onKey, true)
    return () => window.removeEventListener("keydown", onKey, true)
  }, [])

  const nudge = () => {
    if (won || calm()) return
    hole.current?.firstElementChild?.animate([{ transform: "scale(1)" }, { transform: "scale(1.07)" }, { transform: "scale(1)" }], { duration: 360, easing: "ease-out" })
  }

  const copy = copyFor(step, person!)
  const wall = "absolute pointer-events-auto touch-none"
  return (
    <div ref={layer} className="setup-tour fixed inset-0 z-[900] pointer-events-none overflow-hidden" style={{ opacity: from ? 1 : 0 }}>
      <div ref={hole} className="absolute left-0 top-0 shadow-[0_0_0_max(100vw,100vh)_rgba(15,20,25,0.74)]">
        <span className={`absolute inset-0 rounded-[inherit] border-2 border-white ${won ? "" : "setup-ring"}`} />
        {won && <span className="absolute inset-0 rounded-[inherit] pointer-events-auto" />}
      </div>
      {[0, 1, 2, 3].map(i => <div key={i} ref={el => { walls.current[i] = el }} className={wall} onClick={nudge} />)}

      <div ref={tip} role="dialog" aria-labelledby="setup-tip-title" aria-describedby="setup-tip-text" tabIndex={-1} className="absolute left-0 top-0 w-[min(340px,calc(100vw-32px))] pointer-events-auto outline-none">
        <div className="setup-float">
          <div ref={berry} className="absolute -top-[41px] w-[58px] transition-[left] duration-500"><GuideBerry happy={won} /></div>
          <span ref={arrow} aria-hidden="true" className="absolute w-[18px] h-[18px] rotate-45 rounded-[4px] bg-violet-600" />
          <div className="relative rounded-[22px] bg-violet-600 text-white shadow-[0_18px_44px_-14px_rgba(0,0,0,0.55)] px-5 pt-4 pb-3.5">
            <div key={`${step}${won}`} className="setup-swap" aria-live="polite">
              <ProgressGlyph did={setup!.did} step={step} />
              <h2 id="setup-tip-title" className="mt-2.5 flex items-center gap-2 text-[21px] leading-[26px] font-extrabold tracking-[-0.02em]">
                {won ? CHEERS[step] : copy.title}
                {won && <span className="setup-check grid place-items-center w-6 h-6 rounded-full bg-white text-violet-700"><Check className="w-4 h-4" strokeWidth={3.2} aria-label="Saved" /></span>}
              </h2>
              <p id="setup-tip-text" className="mt-1 text-[15px] leading-[21px] text-white/90">
                {won ? (step === "details" ? "Your profile is saved." : step === "photo" ? "Everyone sees your new photo now." : "Your new banner is up.") : copy.text}
              </p>
              <div className="mt-3 -mx-2 flex items-center justify-between">
                {won
                  ? <button type="button" onClick={nextStep} className={`${TIP_BUTTON} bg-white/15`}>{step === "details" ? "Finish" : "Next"}</button>
                  : <>
                      <button type="button" onClick={nextStep} className={`${TIP_BUTTON} bg-white/15`}>{copy.keep}</button>
                      {/* Skipping the last step leads to the last screen, so there is nothing else to skip */}
                      {step !== "details" && <button type="button" data-offline-ok onClick={skipSetup} className={`${TIP_BUTTON} text-white/85`}>Skip setup</button>}
                    </>}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

const TIP_BUTTON = "h-10 px-4 rounded-full text-[14px] font-bold cursor-pointer hover:bg-white/20 active:scale-[0.97] transition-[transform,background-color] outline-none focus-visible:ring-2 focus-visible:ring-white"
