'use client'

/**
 * First-time setup. Three acts:
 *  1. Welcome: your profile as a sketch with your name on it.
 *  2. Tour: a spotlight on the real photo, banner and Edit profile button of your profile page. Nothing here edits
 *     anything: the real buttons open the real Edit profile, and lib/onboarding.ts notices what was saved.
 *  3. Finish: the same sketch, filled in.
 * The spotlight starts on the photo of the sketch and flies to the real one, so it is one movement throughout.
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { usePathname, useRouter } from "next/navigation"
import { Check, Loader2 } from "lucide-react"
import { GuideBerry, ProfileSketch, ProgressGlyph } from "@/components/onboarding/setup-parts"
import { pageZoom } from "@/lib/layout-width"
import { closeSetup, enterTour, hasOwnPhoto, nextStep, skipSetup, startSetup, useSetup, type Person, type SetupStep } from "@/lib/onboarding"
import { onOverlayEntry, useBackToClose } from "@/lib/overlay-history"

type Box = { x: number; y: number; w: number; h: number; r: number }
/** Long names are greeted by their first part, so the headline stays a headline */
const callName = (person: Person) => {
  const name = person.full_name?.trim() ?? ""
  return name.length > 22 ? name.split(/\s+/)[0] : name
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
    setTimeout(() => setLeaving(false), 420)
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

const PRIMARY = "relative shrink-0 whitespace-nowrap inline-flex items-center justify-center h-[52px] px-8 rounded-full bg-violet-600 text-white text-[16px] font-bold cursor-pointer hover:bg-violet-700 active:scale-[0.98] transition-[transform,background-color] outline-none focus-visible:ring-[3px] focus-visible:ring-violet-600/40 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-black"
const QUIET = "shrink-0 whitespace-nowrap h-[52px] px-6 rounded-full text-[16px] font-bold text-[#0f1419] dark:text-[#e7e9ea] cursor-pointer hover:bg-black/[0.05] dark:hover:bg-white/[0.08] active:scale-[0.98] transition-transform outline-none focus-visible:ring-[3px] focus-visible:ring-violet-600/40"

function Screen({ title, text, picture, children, leaving, onClose }: { title: string; text: string; picture: React.ReactNode; children: React.ReactNode; leaving?: boolean; onClose: () => void }) {
  const root = useRef<HTMLDivElement>(null)
  useBackToClose(!leaving, onClose)

  // The app underneath can't be reached with the keyboard or a screen reader meanwhile
  useEffect(() => {
    if (leaving) return
    const app = document.querySelector<HTMLElement>("[data-app-shell]")
    app?.setAttribute("inert", "")
    root.current?.querySelector<HTMLElement>("[data-first-focus]")?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose() }
    window.addEventListener("keydown", onKey)
    return () => { app?.removeAttribute("inert"); window.removeEventListener("keydown", onKey) }
  }, [leaving, onClose])

  return (
    <div ref={root} role="dialog" aria-modal="true" aria-labelledby="setup-title" aria-describedby="setup-text" data-leaving={leaving || undefined} inert={leaving} className="setup-screen fixed inset-0 z-[1200] overflow-y-auto overscroll-contain bg-white dark:bg-black">
      <div className="min-h-full mx-auto w-full max-w-[1040px] flex flex-col md:flex-row-reverse md:items-center md:justify-between md:gap-12 lg:gap-16 px-6 md:px-10 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="setup-picture flex-1 md:flex-none grid grid-cols-[minmax(0,1fr)] place-items-center w-full md:w-[46%] md:max-w-[420px] pt-14 pb-7 md:py-16">
          <div className="relative w-full max-w-[340px] md:max-w-none">{picture}</div>
        </div>
        <div className="min-w-0 md:flex-1 md:max-w-[500px]">
          <h1 id="setup-title" className="setup-rise text-[34px] leading-[38px] md:text-[44px] md:leading-[47px] lg:text-[56px] lg:leading-[58px] font-extrabold tracking-[-0.035em] text-balance [overflow-wrap:anywhere] text-[#0f1419] dark:text-[#e7e9ea]">{title}</h1>
          <p id="setup-text" className="setup-rise mt-3 md:mt-5 text-[17px] leading-6 md:text-[19px] md:leading-7 max-w-[44ch] text-pretty text-[#536471] dark:text-[#8b98a5]" style={{ animationDelay: "70ms" }}>{text}</p>
          <div className="setup-rise setup-actions max-md:sticky max-md:bottom-0 max-md:bg-white max-md:dark:bg-black pt-4 mt-3 md:pt-0 md:mt-9 flex flex-col md:flex-row md:flex-wrap md:items-center gap-1 md:gap-3" style={{ animationDelay: "140ms" }}>{children}</div>
        </div>
      </div>
    </div>
  )
}

function Welcome({ person, leaving, onArrive }: { person: Person; leaving: boolean; onArrive: (from: Box | null) => void }) {
  const { setup } = useSetup()
  const [going, setGoing] = useState(false)
  const [late, setLate] = useState(false)
  const pathname = usePathname()
  const router = useRouter()
  const again = !!setup?.did.length
  const name = callName(person)

  const go = () => {
    setLate(false)
    setGoing(true)
    startSetup()
    if (pathname !== "/profile") {
      // The step in the history that was made for this screen becomes the profile page
      if (onOverlayEntry()) router.replace("/profile")
      else router.push("/profile")
    }
  }

  // The profile page is on its way: go on as soon as the real thing is there
  const step = setup?.step ?? "photo"
  useEffect(() => {
    if (!going || leaving) return
    const since = Date.now()
    const t = setInterval(() => {
      if (window.location.pathname === "/profile" && findSpot(step)) {
        clearInterval(t)
        const el = document.querySelector("[data-setup-sketch=photo]")
        const b = el?.getBoundingClientRect(), z = pageZoom()
        onArrive(b ? { x: b.x / z, y: b.y / z, w: b.width / z, h: b.height / z, r: b.width / z / 2 } : null)
      } else if (Date.now() - since > 12000) {
        setGoing(false)
        setLate(true)
      }
    }, 80)
    return () => clearInterval(t)
  }, [going, leaving, step, onArrive])

  return (
    <Screen
      leaving={leaving}
      onClose={skipSetup}
      title={again ? `Welcome back${name ? `, ${name}` : ""}` : name ? `Hey ${name}, good to have you` : "Good to have you here"}
      text={again
        ? "Your profile is coming along. Let's fill in the rest."
        : "This is your profile, and so far it's only a sketch. Add a photo, a banner and a few words, and it's yours."}
      picture={
        <>
          <GuideBerry className="setup-peek absolute right-8 -top-[62px] w-[74px]" />
          <ProfileSketch person={person} />
        </>
      }
    >
      <button type="button" data-first-focus onClick={go} disabled={going} className={PRIMARY}>
        <span className={going ? "invisible" : ""}>{again ? "Continue" : "Let's get started"}</span>
        {going && <Loader2 className="absolute inset-0 m-auto w-5 h-5 animate-spin" aria-label="Opening your profile" />}
      </button>
      <button type="button" data-offline-ok onClick={skipSetup} className={QUIET}>Skip for now</button>
      {late && <p role="alert" className="text-center md:text-left text-[14px] leading-5 text-rose-600 dark:text-rose-400">Your profile didn&apos;t load. Check your connection and try again.</p>}
    </Screen>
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
    <Screen
      leaving={leaving}
      onClose={closeSetup}
      title={done === 0 ? "You're all set" : name ? `That's you, ${name}` : "That's you"}
      text={done === 3
        ? "Your profile is ready. Post what you learned today and your streak starts."
        : done === 0
          ? "Your profile works just as it is. You can change it any time by tapping your photo, your banner or Edit profile."
          : "A good start. Tap your photo, your banner or Edit profile whenever you want to change something."}
      picture={
        <>
          <GuideBerry happy className="setup-peek absolute right-8 -top-[62px] w-[74px]" />
          <ProfileSketch person={person} inked />
          {done > 0 && <Leaves />}
        </>
      }
    >
      <button type="button" data-first-focus onClick={explore} disabled={going} className={PRIMARY}>
        <span className={going ? "invisible" : ""}>Explore Trackr</span>
        {going && <Loader2 className="absolute inset-0 m-auto w-5 h-5 animate-spin" aria-label="Opening your feed" />}
      </button>
      <button type="button" data-offline-ok onClick={closeSetup} className={QUIET}>See my profile</button>
    </Screen>
  )
}

/** A handful of leaves from the berry's sprout, blown up once and gone */
function Leaves() {
  const all = [[-150, -96, -200, 0], [-96, -138, 160, 60], [-40, -92, -120, 20], [22, -128, 220, 90], [64, -78, -180, 40], [-186, -40, 140, 110], [92, -30, 200, 130]]
  return (
    <span aria-hidden="true" className="absolute right-[70px] -top-10 pointer-events-none">
      {all.map(([x, y, turn, wait], i) => (
        <svg key={i} viewBox="-2 -16 32 20" className="setup-leaf absolute w-6 h-4" style={{ "--x": `${x}px`, "--y": `${y}px`, "--turn": `${turn}deg`, animationDelay: `${900 + wait}ms` } as React.CSSProperties}>
          <path d="M0 0 C6 -14 22 -14 26 -5 C18 3 8 3 0 0Z" fill={i % 2 ? "#22C55E" : "#4ADE80"} stroke="#166534" strokeWidth="1.6" strokeLinejoin="round" />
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
  return { title: "Say who you are", text: "Open Edit profile. Check your name, then add your college and what you're working on.", keep: "Not now" }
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
                      <button type="button" data-offline-ok onClick={skipSetup} className={`${TIP_BUTTON} text-white/85`}>Skip setup</button>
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
