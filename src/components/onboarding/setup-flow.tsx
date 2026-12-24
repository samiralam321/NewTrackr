'use client'

/**
 * First-time setup. Three acts:
 *  1. Welcome: your name on a coloured stage, and the Trackr characters falling in as toys to play with.
 *  2. Tour: a berry with a headlamp lights the real photo, banner and Edit profile button of your profile page.
 *     Nothing here edits anything: the real buttons (and the big one under your thumb, which presses them) open the
 *     real Edit profile, and lib/onboarding.ts notices what was saved.
 *  3. Finish: the stage opens again, with your profile as a card in your hand, and from there the first post.
 * The stage closes into a circle on the real photo, where the spotlight takes over, so it is one movement throughout.
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { usePathname, useRouter } from "next/navigation"
import { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types"
import { Check, Loader2 } from "lucide-react"
import { BerryPile, type PileHandle } from "@/components/onboarding/berry-pile"
import { ProfilePass } from "@/components/onboarding/profile-pass"
import { FirstPost } from "@/components/onboarding/first-post"
import { GuideBerry, ProgressGlyph } from "@/components/onboarding/setup-parts"
import { callName, calm, findSpot, Headline, Leaves, PRIMARY, QUIET, Stage } from "@/components/onboarding/setup-stage"
import { pageZoom } from "@/lib/layout-width"
import { smallImage } from "@/lib/small-image"
import { closeSetup, enterTour, hasOwnPhoto, nextStep, skipSetup, startSetup, useSetup, type Person, type SetupStep } from "@/lib/onboarding"
import { onOverlayEntry, useBackToClose } from "@/lib/overlay-history"
import { getUserHandle } from "@/lib/utils/user"

/** How long the welcome takes to close around the photo */
const IRIS_MS = 720

type Box = { x: number; y: number; w: number; h: number; r: number }
export function SetupFlow() {
  const { stage, person } = useSetup()
  const [from, setFrom] = useState<Box | null>(null)
  const [leaving, setLeaving] = useState(false)

  const [hold, setHold] = useState(false)

  const arrive = useCallback((start: Box) => {
    setFrom(start)
    setHold(true)
    setLeaving(true)
    enterTour()
  }, [])
  const uncover = useCallback(() => setHold(false), [])
  const gone = useCallback(() => { setHold(false); setLeaving(false) }, [])

  if (!person) return null
  return createPortal(
    <>
      {stage === "tour" && <Tour from={from} hold={hold} />}
      {(stage === "welcome" || leaving) && <Welcome key="welcome" person={person} leaving={leaving} onArrive={arrive} onUncover={uncover} onGone={gone} />}
      {stage === "finish" && <Finish person={person} />}
    </>,
    document.body,
  )
}

// Full screens -----------------------------------------------------------------------------------------------

/** Runs `then` when what was just changed is really on the screen */
function afterPaint(then: () => void) {
  let id = requestAnimationFrame(() => { id = requestAnimationFrame(then) })
  return () => cancelAnimationFrame(id)
}

function Welcome({ person, leaving, onArrive, onUncover, onGone }: { person: Person; leaving: boolean; onArrive: (from: Box) => void; /** The circle has nearly closed */ onUncover: () => void; onGone: () => void }) {
  const { setup } = useSetup()
  const [going, setGoing] = useState(false)
  const [late, setLate] = useState(false)
  const pathname = usePathname()
  const router = useRouter()
  const root = useRef<HTMLDivElement>(null)
  const top = useRef<HTMLDivElement>(null)
  const floor = useRef<HTMLDivElement>(null)
  const pile = useRef<PileHandle>(null)
  const disc = useRef<HTMLDivElement>(null)
  const spot = useRef<Box | null>(null)
  const again = !!setup?.did.length
  const name = callName(person)

  // The profile page is fetched while the welcome is being read, so that it's there at the tap
  const photo = person.avatar_url
  useEffect(() => {
    if (window.location.pathname === "/profile") return
    router.prefetch("/profile", { kind: PrefetchKind.FULL })
    const src = smallImage(photo, 384)
    if (src) new Image().src = src
  }, [router, photo])

  const go = () => {
    setLate(false)
    setGoing(true)
    pile.current?.hop()
    // The hop is on screen first. It runs on the graphics chip, so building the page doesn't hold it up.
    afterPaint(() => {
      if (!root.current) return // Back was pressed in the same moment
      startSetup()
      if (pathname === "/profile") return
      // The step in the history that was made for this screen becomes the profile page
      if (onOverlayEntry()) router.replace("/profile")
      else router.push("/profile")
    })
  }

  // As soon as the real photo is there, the first step is put up behind this screen
  const step = setup?.step ?? "photo"
  useEffect(() => {
    if (!going || leaving) return
    const since = Date.now()
    const t = setInterval(() => {
      if (Date.now() - since < 340) return // the jump is seen
      const el = window.location.pathname === "/profile" ? findSpot(step) : undefined
      if (el) {
        clearInterval(t)
        const b = el.getBoundingClientRect(), z = pageZoom()
        spot.current = { x: b.x / z, y: b.y / z, w: b.width / z, h: b.height / z, r: b.height / z / 2 }
        onArrive(spot.current)
      } else if (Date.now() - since > 12000) {
        pile.current?.rest()
        setGoing(false)
        setLate(true)
      }
    }, 40)
    return () => clearInterval(t)
  }, [going, leaving, step, onArrive])

  // Then the colour closes around it. A disc that only gets smaller: cutting the whole screen to a circle
  // had to be painted again for every frame, which a cheap phone can't keep up with.
  useEffect(() => {
    const stage = root.current, round = disc.current, box = spot.current
    if (!leaving || !stage || !round || !box) return
    let over = false
    const end = () => { if (!over) { over = true; onGone() } }
    const late = setTimeout(end, 2600)
    let near: ReturnType<typeof setTimeout> | undefined
    const stop = afterPaint(() => {
      if (calm()) { stage.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: "forwards" }).finished.then(end, end); return }
      const z = pageZoom(), W = window.innerWidth / z, H = window.innerHeight / z
      const cx = box.x + box.w / 2, cy = box.y + box.h / 2
      const size = 2 * Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)) + 8, base = size / 4, small = Math.min(box.w, box.h) / base
      Object.assign(round.style, { display: "block", width: `${base}px`, height: `${base}px`, left: `${cx - base / 2}px`, top: `${cy - base / 2}px` })
      stage.style.backgroundColor = "transparent"
      near = setTimeout(onUncover, IRIS_MS * 0.6)
      pile.current?.gather(cx, cy + stage.scrollTop, IRIS_MS * 0.72)
      round.animate([{ transform: "scale(4)", opacity: 1, easing: "cubic-bezier(0.6,0,0.2,1)" }, { transform: `scale(${small})`, opacity: 1, offset: 0.8 }, { transform: `scale(${small})`, opacity: 0 }], { duration: IRIS_MS, fill: "forwards" }).finished.then(end, end)
    })
    return () => { clearTimeout(late); clearTimeout(near); stop() }
  }, [leaving, onUncover, onGone])

  return (
    <Stage ref={root} leaving={leaving} onClose={skipSetup} className={`is-welcome ${going ? "is-going" : ""}`}>
      <div ref={disc} aria-hidden="true" className="setup-disc fixed rounded-full pointer-events-none" />
      {going && !leaving && <p role="status" className="setup-wait fixed inset-x-6 top-[30%] text-center text-[19px] font-semibold text-white">Opening your profile</p>}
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
          <button type="button" onClick={go} disabled={going} className={PRIMARY}>{again ? "Continue" : "Let's get started"}</button>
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
  const [fresh] = useState(!person.last_post_date) // nothing posted yet; stays so while the first post goes out
  const [writing, setWriting] = useState(false)
  const back = useRef<() => boolean>(() => false)
  const close = useCallback(() => { if (!back.current()) closeSetup() }, [])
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
    <Stage open leaving={leaving} onClose={close}>
      {writing ? <FirstPost person={person} going={going} backRef={back} onBack={() => setWriting(false)} onFeed={explore} /> : (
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
            {fresh
              ? "Now say hello. Three taps and your first post is written for you."
              : done === 3
              ? "Your profile is ready. Post what you learned today and your streak starts."
              : done === 0
                ? "Your profile works just as it is. Tap your photo, your banner or Edit profile any time to change it."
                : "A good start. Tap your photo, your banner or Edit profile whenever you want to add more."}
          </p>
          <div className="setup-rise mt-5 md:mt-9 flex flex-col md:flex-row md:flex-wrap gap-1 md:gap-3" style={{ animationDelay: "620ms" }}>
            {fresh && !going
              ? <button type="button" onClick={() => setWriting(true)} className={PRIMARY}>Make my first post</button>
              : <button type="button" onClick={explore} disabled={going} className={PRIMARY}>
                  <span className={going ? "invisible" : ""}>Explore Trackr</span>
                  {going && <Loader2 className="absolute inset-0 m-auto w-6 h-6 animate-spin" aria-label="Opening your feed" />}
                </button>}
            <button type="button" data-offline-ok={fresh ? undefined : ""} onClick={fresh ? explore : closeSetup} className={`${QUIET} ${fresh && going ? "invisible" : ""}`}>{fresh ? "Not now" : "See my profile"}</button>
          </div>
        </div>
      </div>
      )}
    </Stage>
  )
}

// The spotlight ----------------------------------------------------------------------------------------------

const PAD: Record<SetupStep, { pad: number; r: number }> = { photo: { pad: 5, r: 999 }, banner: { pad: -5, r: 18 }, details: { pad: 6, r: 999 } }

function copyFor(step: SetupStep, person: Person) {
  if (step === "photo") return hasOwnPhoto(person.avatar_url)
    ? { title: "Is this still you?", text: "Your photo sits next to everything you post.", act: "Change photo", keep: "Keep it" }
    : { title: "Start with your face", text: "Your photo sits next to everything you post.", act: "Add a photo", keep: "Not now" }
  if (step === "banner") return person.banner
    ? { title: "Still your scene?", text: "Swap your banner, or leave it as it is.", act: "Change banner", keep: "Keep it" }
    // Uploading one came with the same database update as `onboarding`
    : { title: "Set the scene", text: person.onboarding === undefined ? "We picked this banner for you. There are more, and they all move." : "We picked this banner for you. Take another one that moves, or a photo of yours.", act: "Pick a banner", keep: "Keep this one" }
  return { title: "Say who you are", text: "A line about you, your college, a link. Fill in only what you like.", act: "Fill it in", keep: "Skip this step" }
}
const CHEERS: Record<SetupStep, { title: string; text: string }> = {
  photo: { title: "There you are", text: "Everyone sees your new photo now." },
  banner: { title: "That's the one", text: "Your new banner is up." },
  details: { title: "Nice to meet you", text: "Your profile is saved." },
}

/** The light, from the lamp to what it lands on */
const RAY = "rgba(255,247,219,0.5) 0%,rgba(255,247,219,0.2) 35%,rgba(255,247,219,0.03) 100%"

/** Points along the edge of a rounded box */
function outline({ x, y, w, h, r }: Box) {
  const c = Math.max(0, Math.min(r, w / 2, h / 2)), all: [number, number][] = []
  for (const [cx, cy, from] of [[x + w - c, y + c, -90], [x + w - c, y + h - c, 0], [x + c, y + h - c, 90], [x + c, y + c, 180]]) {
    for (let a = 0; a <= 90; a += 15) { const t = (from + a) * Math.PI / 180; all.push([cx + Math.cos(t) * c, cy + Math.sin(t) * c]) }
  }
  return all
}

function Tour({ from, hold }: { from: Box | null; /** Still covered: its entrance waits */ hold: boolean }) {
  const { setup, person, cheer } = useSetup()
  const step = setup!.step
  const won = cheer === step
  const pathname = usePathname()
  const layer = useRef<HTMLDivElement>(null)
  const hole = useRef<HTMLDivElement>(null)
  const walls = useRef<(HTMLDivElement | null)[]>([])
  const beam = useRef<HTMLDivElement>(null)
  const words = useRef<HTMLDivElement>(null)
  const berry = useRef<HTMLDivElement>(null)
  const lamp = useRef<SVGCircleElement>(null)
  const now = useRef({ step, won })
  useLayoutEffect(() => { now.current = { step, won } })

  useBackToClose(true, skipSetup)

  // Went somewhere else (the browser's Back button): the setup waits for them
  useEffect(() => { if (pathname !== "/profile") skipSetup() }, [pathname])

  // One loop follows the real button wherever it is (scrolling, rotating, the page settling) on a soft spring,
  // and keeps the beam between the berry's lamp and whatever is lit
  useEffect(() => {
    let raf = 0, last = 0, drawn = ""
    let at: Box | null = from
    const speed: Box = { x: 0, y: 0, w: 0, h: 0, r: 0 }
    const still = calm()
    // Looking them up is the slow part, so that isn't done for every frame
    let spot: HTMLElement | undefined, banner: HTMLElement | undefined, of: SetupStep | null = null, age = 0
    const frame = (t: number) => {
      raf = requestAnimationFrame(frame)
      const dt = Math.min(0.034, last ? (t - last) / 1000 : 0.016)
      last = t
      if (of !== now.current.step || !spot?.isConnected || ++age > 20) {
        of = now.current.step
        age = 0
        spot = findSpot(of)
        banner = findSpot("banner")
      }
      const el = spot
      if (!el || !layer.current || !words.current) return
      const z = pageZoom(), b = el.getBoundingClientRect(), { pad, r } = PAD[now.current.step]
      const W = window.innerWidth / z, H = window.innerHeight / z
      const to: Box = { x: b.x / z - pad, y: b.y / z - pad, w: b.width / z + pad * 2, h: b.height / z + pad * 2, r: 0 }
      to.r = Math.min(r, to.h / 2)
      if (!at || still) at = to
      else {
        const steps = dt > 0.02 ? 2 : 1
        for (let s = 0; s < steps; s++) for (const k of ["x", "y", "w", "h", "r"] as const) {
          speed[k] += (120 * (to[k] - at[k]) - 19 * speed[k]) * (dt / steps)
          at[k] += speed[k] * (dt / steps)
          if (Math.abs(to[k] - at[k]) < 0.1 && Math.abs(speed[k]) < 2) { at[k] = to[k]; speed[k] = 0 }
        }
      }
      // The words stand under the profile, as wide as its column
      const column = banner?.getBoundingClientRect()
      const cx = column ? column.x / z : 0, cw = column ? column.width / z : W
      const l = lamp.current?.getBoundingClientRect()
      const lx = l ? (l.x + l.width / 2) / z : 0, ly = l ? (l.y + l.height / 2) / z : 0
      const key = [at.x, at.y, at.w, at.h, W, H, cx, cw, lx, ly].map(n => n.toFixed(1)).join()
      if (key === drawn) return
      drawn = key
      const { x, y, w, h } = at
      layer.current.style.setProperty("--col-x", `${cx}px`)
      layer.current.style.setProperty("--col-w", `${cw}px`)
      Object.assign(hole.current!.style, { transform: `translate3d(${x}px,${y}px,0)`, width: `${w}px`, height: `${h}px`, borderRadius: `${Math.min(at.r, h / 2)}px` })
      const areas = [[0, 0, W, y], [0, y + h, W, H - y - h], [0, y, x, h], [x + w, y, W - x - w, h]]
      areas.forEach((a, i) => { const s = walls.current[i]?.style; if (s) { s.left = `${a[0]}px`; s.top = `${a[1]}px`; s.width = `${Math.max(0, a[2])}px`; s.height = `${Math.max(0, a[3])}px` } })
      if (l && beam.current) {
        // The two outermost points of the lit shape, seen from the lamp
        const mx = x + w / 2, my = y + h / 2, mid = Math.atan2(my - ly, mx - lx), far = Math.hypot(mx - lx, my - ly)
        const turn = (p: [number, number]) => { const a = Math.atan2(p[1] - ly, p[0] - lx) - mid; return Math.atan2(Math.sin(a), Math.cos(a)) }
        const edge = outline(at).sort((a, b) => turn(a) - turn(b)), one = edge[0], two = edge[edge.length - 1]
        // The beam ends at the near side of the shape, never across what is lit
        const side = (px: number, py: number) => (two[0] - one[0]) * (py - one[1]) - (two[1] - one[1]) * (px - one[0])
        const near = edge.filter(p => p !== one && p !== two && side(p[0], p[1]) * side(lx, ly) > 0).map(p => `${p[0]}px ${p[1]}px,`).join("")
        const nx = -Math.sin(mid), ny = Math.cos(mid)
        // Plain boxes cut to shape: an SVG with new points and a new gradient every frame dropped frames on slow phones
        ;([...beam.current.children] as HTMLElement[]).forEach((shape, i) => {
          const n = 3 + i * 3, grow = i * 0.05
          const out = (p: [number, number]) => `${mx + (p[0] - mx) * (1 + grow)}px ${my + (p[1] - my) * (1 + grow)}px`
          shape.style.clipPath = `polygon(${lx - nx * n}px ${ly - ny * n}px,${out(one)},${near}${out(two)},${lx + nx * n}px ${ly + ny * n}px)`
          shape.style.backgroundImage = `radial-gradient(circle ${Math.max(1, far)}px at ${lx}px ${ly}px,${RAY})`
        })
        berry.current?.style.setProperty("--gx", `${((mx - lx) / far * 5).toFixed(1)}px`)
        berry.current?.style.setProperty("--gy", `${((my - ly) / far * 5).toFixed(1)}px`)
        berry.current?.style.setProperty("--tilt", `${((mx - lx) / far * 13).toFixed(1)}deg`)
      }
      layer.current.style.opacity = "1"
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the starting point is only used once
  }, [])

  // The berry stands on the last tall letter of the first line, wherever the words happen to break
  useLayoutEffect(() => {
    const block = words.current, one = berry.current
    if (!block || !one) return
    const stand = () => {
      // Offsets, not boxes: the words are still popping up
      const place = (l: HTMLElement) => {
        let x = 0, y = 0
        for (let e: HTMLElement | null = l; e && e !== block; e = e.offsetParent as HTMLElement | null) { x += e.offsetLeft; y += e.offsetTop }
        return { l, x, y }
      }
      const letters = [...block.querySelectorAll<HTMLElement>("[data-letter]")].map(place)
      const line = letters.filter(p => Math.abs(p.y - letters[0].y) < 4 && /[A-Zbdfhklt]/.test(p.l.textContent ?? ""))
      const on = line[line.length - 1]
      if (!on) return
      const size = parseFloat(getComputedStyle(on.l).fontSize), w = one.offsetWidth
      one.style.transform = `translate3d(${Math.min(block.clientWidth - w, on.x + on.l.offsetWidth / 2 - w / 2)}px,${on.y + size * 0.28 - w * 1.165}px,0)`
      one.style.opacity = "1"
    }
    stand()
    const watch = new ResizeObserver(stand)
    watch.observe(block)
    return () => watch.disconnect()
  }, [step, won])

  // Put the keyboard on the explanation, and bring what it is about into view: under the top bar, above the words
  // and the berry. The page may still be on its way.
  useEffect(() => {
    words.current?.focus({ preventScroll: true })
    let tries = 0
    const look = () => {
      const el = findSpot(step), page = el?.closest("main"), talk = words.current
      if (!el || !page || !talk) return ++tries > 40
      const z = pageZoom(), b = el.getBoundingClientRect()
      const free = talk.getBoundingClientRect().top / z - (berry.current?.offsetHeight ?? 0) - 12
      const by = b.top / z < 53 ? b.top / z - 58 : Math.max(0, b.bottom / z - free)
      if (by) page.scrollBy({ top: by, behavior: calm() ? "auto" : "smooth" })
      return true
    }
    if (look()) return
    const t = setInterval(() => { if (look()) clearInterval(t) }, 100)
    return () => clearInterval(t)
  }, [step])

  // Enjoy it for a moment, then go on. The button fills up meanwhile.
  const pause = step === "details" ? 1700 : 2500
  useEffect(() => {
    if (!won) return
    const t = setTimeout(nextStep, pause)
    return () => clearTimeout(t)
  }, [won, pause])

  // Tab goes round between the real button and the ones here. Escape puts the setup away.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.documentElement.hasAttribute("data-editing-profile")) return
      if (e.key === "Escape") { skipSetup(); return }
      if (e.key !== "Tab" || !layer.current) return
      e.preventDefault()
      const stops = [...layer.current.querySelectorAll<HTMLElement>("button")]
      const i = stops.indexOf(document.activeElement as HTMLElement)
      stops[(i + (e.shiftKey ? -1 : 1) + stops.length + (i < 0 && e.shiftKey ? 1 : 0)) % stops.length]?.focus({ preventScroll: true })
    }
    window.addEventListener("keydown", onKey, true)
    return () => window.removeEventListener("keydown", onKey, true)
  }, [])

  // A tap in the dark: the lamp blinks and the light gives a little push
  const nudge = () => {
    if (won || calm()) return
    hole.current?.firstElementChild?.animate([{ transform: "scale(1)" }, { transform: "scale(1.07)" }, { transform: "scale(1)" }], { duration: 360, easing: "ease-out" })
    beam.current?.animate([{ opacity: 1 }, { opacity: 0.2 }, { opacity: 1 }, { opacity: 0.4 }, { opacity: 1 }], { duration: 420 })
  }

  const copy = copyFor(step, person!)
  const says = won ? CHEERS[step] : copy
  return (
    <div ref={layer} data-hold={hold || undefined} role="dialog" aria-labelledby="setup-tip-title" aria-describedby="setup-tip-text" className="setup-tour fixed inset-0 z-[900] pointer-events-none overflow-hidden" style={{ opacity: from ? 1 : 0 }}>
      <div ref={hole} className="setup-hole absolute left-0 top-0">
        <span className={`absolute inset-0 rounded-[inherit] border-2 border-white ${won ? "" : "setup-ring"}`} />
        {won && (
          <span className="absolute inset-0 rounded-[inherit] pointer-events-auto">
            <span className="setup-burst absolute inset-0 rounded-[inherit] border-[3px] border-white" />
            <span className="setup-check absolute -right-1 -bottom-1 grid place-items-center w-9 h-9 rounded-full bg-white text-violet-700"><Check className="w-5 h-5" strokeWidth={3.2} aria-label="Saved" /></span>
          </span>
        )}
      </div>
      {[0, 1, 2, 3].map(i => <div key={i} ref={el => { walls.current[i] = el }} className="absolute pointer-events-auto touch-none" onClick={nudge} />)}
      <div aria-hidden="true" className="setup-dusk absolute inset-0" />
      <div ref={beam} aria-hidden="true" className="setup-beam absolute inset-0" data-won={won || undefined}>
        <div className="absolute inset-0" />
        <div className="absolute inset-0 opacity-35" />
      </div>

      <div className="setup-column setup-talk absolute bottom-0 px-6 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:pb-[9vh]">
        <div ref={words} tabIndex={-1} className="relative outline-none">
          <div ref={berry} className="setup-guide absolute left-0 top-0 w-[62px] md:w-[84px]" style={{ opacity: 0 }}>
            <div key={step} className="setup-leap"><div className="setup-tilt"><GuideBerry happy={won} lamp={lamp} /></div></div>
          </div>
          <div key={`${step}${won}`} aria-live="polite">
            <Headline byWord id="setup-tip-title" text={says.title} size="clamp(30px, min(calc((min(var(--screen-w), 600px) - 48px) / var(--n) / 0.61), 7.6svh), var(--cap3))" />
            <p id="setup-tip-text" className="setup-tip-text setup-rise mt-3 max-w-[34ch] text-[18px] leading-[25px] md:text-[20px] md:leading-7 font-medium text-pretty text-white/85" style={{ animationDelay: "260ms" }}>{says.text}</p>
          </div>
        </div>
        <div className="setup-acts mt-5 md:mt-7 flex flex-col md:flex-row md:items-center gap-1 md:gap-3">
          {won
            ? <button key="next" type="button" onClick={nextStep} className={`${PRIMARY} overflow-hidden pointer-events-auto`}>
                <span aria-hidden="true" className="setup-fill absolute inset-0 bg-violet-200" style={{ animationDuration: `${pause}ms` }} />
                <span className="relative">{step === "details" ? "Finish" : "Next"}</span>
              </button>
            : <button key="act" type="button" onClick={() => findSpot(step)?.click()} className={`${PRIMARY} pointer-events-auto`}>{copy.act}</button>}
          <button type="button" data-offline-ok onClick={nextStep} className={`${QUIET} pointer-events-auto ${won ? "invisible" : ""}`}>{copy.keep}</button>
        </div>
      </div>

      <div className="setup-column absolute top-0 flex items-center justify-between h-[53px] pl-5 pr-2">
        <ProgressGlyph did={setup!.did} step={step} />
        {/* Skipping the last step leads to the last screen, so there is nothing else to skip */}
        {!won && step !== "details" && <button type="button" data-offline-ok onClick={skipSetup} className={`${QUIET} setup-small pointer-events-auto`}>Skip setup</button>}
      </div>
    </div>
  )
}
