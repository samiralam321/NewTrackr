'use client'

/**
 * The "How it works" film on the landing page: one day on Trackr, shown with the real app.
 *  - `FilmButton` opens it. It is a normal link to the section, so it still works before the page is ready.
 *  - Nothing is downloaded until someone presses it. Phones held upright get the tall version, other screens the wide one.
 *  - It fills the window, so the app's own text is as large as it can be. The controls fade while it plays.
 *  - The film has no sound. Tap or Space pauses, the arrow keys move 5 seconds, Esc, ✕ or the phone's Back button closes.
 */

import Link from "next/link"
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react"
import { createPortal } from "react-dom"
import { ArrowRight, Maximize, Minimize, Pause, Play, RotateCcw, X } from "lucide-react"
import { openPage, useBackToClose } from "@/lib/overlay-history"

// The folder name carries the version: a new film gets a new folder, because browsers keep these files for a year
const DIR = "/film/v2"
const FILMS = {
  wide: { w: 2560, h: 1440 },
  tall: { w: 1440, h: 2560 },
}

/** The sharpest file (AV1, 1440p) is for devices with a chip that plays it. Everyone else gets H.264 at 1080p. */
async function pickFile(kind: keyof typeof FILMS) {
  const { w, h } = FILMS[kind]
  try {
    const can = await navigator.mediaCapabilities.decodingInfo({
      type: "file",
      video: { contentType: 'video/mp4; codecs="av01.0.12M.08"', width: w, height: h, bitrate: 1_500_000, framerate: 60 },
    })
    if (can.supported && can.smooth && can.powerEfficient) return `${DIR}/${kind}.av1.mp4`
  } catch {}
  return `${DIR}/${kind}.mp4`
}

export function FilmButton({ className, children, label }: { className?: string; children: ReactNode; label?: string }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLAnchorElement>(null)
  const close = useCallback(() => setOpen(false), [])
  return (
    <>
      <a
        ref={ref}
        href="#how-it-works"
        aria-haspopup="dialog"
        aria-label={label}
        className={className}
        onClick={e => {
          if (e.metaKey || e.ctrlKey || e.shiftKey) return
          e.preventDefault()
          setOpen(true)
        }}
      >
        {children}
      </a>
      {open && createPortal(<Film onClose={close} opener={ref} />, document.body)}
    </>
  )
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`

function Film({ onClose, opener }: { onClose: () => void; opener: RefObject<HTMLAnchorElement | null> }) {
  const box = useRef<HTMLDivElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const bar = useRef<HTMLInputElement>(null)
  const time = useRef<HTMLSpanElement>(null)
  // Chosen once, so turning the phone does not start the film again
  const [kind] = useState<keyof typeof FILMS>(() => (window.innerWidth / window.innerHeight < 0.8 ? "tall" : "wide"))
  const [playing, setPlaying] = useState(false)
  const [ended, setEnded] = useState(false)
  const [waiting, setWaiting] = useState(true)
  const [failed, setFailed] = useState(false)
  // The big Play button is for a film that stopped or could not start, not for the moment before it starts by itself
  const [offerPlay, setOfferPlay] = useState(false)
  const [full, setFull] = useState(false)
  const [idle, setIdle] = useState(false)
  const { w, h } = FILMS[kind]
  useBackToClose(true, onClose)

  const toggle = useCallback(() => {
    const v = video.current
    if (!v) return
    if (v.paused || v.ended) v.play().catch(() => {})
    else v.pause()
  }, [])
  const seek = useCallback((to: number) => {
    const v = video.current
    if (v?.duration) v.currentTime = Math.max(0, Math.min(v.duration, to))
  }, [])

  // The page behind stays still, and is not drawn at all once the film covers it. Focus starts here and goes back after.
  useEffect(() => {
    const root = document.documentElement
    const was = root.style.overflow
    const button = opener.current
    root.style.overflow = "hidden"
    const covered = setTimeout(() => root.classList.add("film-open"), 260)
    box.current?.focus({ preventScroll: true })
    return () => {
      clearTimeout(covered)
      root.classList.remove("film-open")
      root.style.overflow = was
      button?.focus({ preventScroll: true })
    }
  }, [opener])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const on = document.activeElement
      if (e.key === "Escape") { e.preventDefault(); onClose() }
      else if (e.key === " " && !(on instanceof HTMLButtonElement || on instanceof HTMLAnchorElement)) { e.preventDefault(); toggle() }
      else if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); seek((video.current?.currentTime ?? 0) + (e.key === "ArrowRight" ? 5 : -5)) }
      else if (e.key === "Tab") {
        const all = [...(box.current?.querySelectorAll<HTMLElement>("button, input, a[href]") ?? [])]
        const first = all[0], last = all[all.length - 1]
        if (e.shiftKey ? on === first || on === box.current : on === last) { e.preventDefault(); (e.shiftKey ? last : first)?.focus() }
      }
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [onClose, toggle, seek])

  // Plays by itself, except for people who asked their device for less motion
  useEffect(() => {
    let gone = false
    pickFile(kind).then(src => {
      const v = video.current
      if (gone || !v) return
      v.src = src
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setOfferPlay(true)
      else v.play().catch(() => setOfferPlay(true))
    })
    return () => { gone = true }
  }, [kind])

  // The controls leave while the film plays, and come back with any movement, tap or key
  useEffect(() => {
    if (!playing) return
    const el = box.current
    let id: ReturnType<typeof setTimeout>
    const wake = () => {
      setIdle(false)
      clearTimeout(id)
      id = setTimeout(() => setIdle(true), 2400)
    }
    wake()
    const on = ["pointermove", "pointerdown", "keydown"] as const
    on.forEach(n => el?.addEventListener(n, wake))
    return () => {
      clearTimeout(id)
      on.forEach(n => el?.removeEventListener(n, wake))
      setIdle(false)
    }
  }, [playing])

  useEffect(() => {
    const onFull = () => setFull(!!document.fullscreenElement)
    document.addEventListener("fullscreenchange", onFull)
    return () => {
      document.removeEventListener("fullscreenchange", onFull)
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    }
  }, [])

  // The bar follows the film without redrawing anything else
  useEffect(() => {
    if (!playing) return
    let id = 0
    const step = () => {
      const v = video.current, b = bar.current
      if (v?.duration && b) {
        const p = v.currentTime / v.duration
        b.value = String(p * 1000)
        b.style.setProperty("--p", `${p * 100}%`)
        if (time.current) time.current.textContent = clock(v.currentTime)
      }
      id = requestAnimationFrame(step)
    }
    id = requestAnimationFrame(step)
    return () => cancelAnimationFrame(id)
  }, [playing])

  const moveTo = (value: string) => {
    const v = video.current
    if (!v?.duration) return
    bar.current?.style.setProperty("--p", `${Number(value) / 10}%`)
    if (time.current) time.current.textContent = clock(v.duration * Number(value) / 1000)
    seek(v.duration * Number(value) / 1000)
  }

  return (
    <div
      ref={box}
      role="dialog"
      aria-modal="true"
      aria-label="How Trackr works, a short film"
      tabIndex={-1}
      className="film"
      data-kind={kind}
      data-idle={idle || undefined}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
    >
      <button type="button" className="film-x" onClick={onClose} aria-label="Close">
        <X className="h-5 w-5" />
      </button>

      <div className="film-screen">
        <video
          ref={video}
          width={w}
          height={h}
          poster={`${DIR}/${kind}.webp`}
          muted
          playsInline
          disablePictureInPicture
          disableRemotePlayback
          preload="auto"
          aria-label="A student's day on Trackr: writing down what they learned, getting help from another student, saving an internship, answering the Daily Arena, earning the Blue Tick after five days and opening their profile card."
          onClick={toggle}
          onPlay={() => { setPlaying(true); setEnded(false); setOfferPlay(true) }}
          onPlaying={() => setWaiting(false)}
          onCanPlay={() => setWaiting(false)}
          onSeeking={e => { if (e.currentTarget.currentTime < e.currentTarget.duration - 0.1) setEnded(false) }}
          onPause={() => setPlaying(false)}
          onWaiting={() => setWaiting(true)}
          onEnded={() => { setPlaying(false); setEnded(true) }}
          onError={e => {
            const v = e.currentTarget
            if (!v.src.endsWith(".av1.mp4")) return setFailed(true)
            v.src = `${DIR}/${kind}.mp4`
            v.play().catch(() => {})
          }}
        />

        {waiting && playing && !failed && <span className="film-wait" aria-hidden="true" />}
        {failed && <p className="film-fail">The film could not load. Check your connection and try again.</p>}
        {offerPlay && !playing && !ended && !failed && (
          <button type="button" className="film-play" onClick={toggle} aria-label="Play">
            <Play className="h-7 w-7 translate-x-[2px] fill-current" />
          </button>
        )}
        {ended && (
          <div className="film-end">
            <Link
              href="/auth"
              className="film-start"
              onClick={e => { if (!e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); openPage("/auth") } }}
            >
              Start Your Journey <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        )}
      </div>

      <div className="film-bar">
        <button type="button" onClick={toggle} aria-label={ended ? "Watch again" : playing ? "Pause" : "Play"}>
          {ended ? <RotateCcw className="h-[18px] w-[18px]" /> : playing ? <Pause className="h-[18px] w-[18px] fill-current" /> : <Play className="h-[18px] w-[18px] fill-current" />}
        </button>
        <input ref={bar} type="range" min={0} max={1000} step={1} defaultValue={0} aria-label="Move through the film" onChange={e => moveTo(e.target.value)} />
        <span ref={time} className="film-time">0:00</span>
        {kind === "wide" && document.fullscreenEnabled && (
          <button
            type="button"
            aria-label={full ? "Leave full screen" : "Full screen"}
            onClick={() => { (full ? document.exitFullscreen() : box.current?.requestFullscreen())?.catch(() => {}) }}
          >
            {full ? <Minimize className="h-[18px] w-[18px]" /> : <Maximize className="h-[18px] w-[18px]" />}
          </button>
        )}
      </div>
    </div>
  )
}
