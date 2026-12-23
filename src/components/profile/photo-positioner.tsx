'use client'

/**
 * Move and zoom a picture until it sits right, then get exactly that part of it back.
 * Drag, pinch, scroll, the slider or the arrow keys. What falls outside stays visible, darkened.
 */

import { useCallback, useEffect, useRef, useState } from "react"
import { ArrowLeft, Loader2, Minus, Plus } from "lucide-react"
import { canvasPhoto } from "@/lib/shrink-image"
import { pageZoom } from "@/lib/layout-width"

const MAX_ZOOM = 4
const OUT = { avatar: { w: 800, h: 800 }, banner: { w: 1500, h: 500 } }
type View = { x: number; y: number; zoom: number }

export function PhotoPositioner({ file, kind, face, onDone, onBack }: {
  file: File
  kind: "avatar" | "banner"
  /** The profile photo, which covers a corner of the banner */
  face?: string
  onDone: (photo: File) => void
  onBack: () => void
}) {
  const [url, setUrl] = useState("")
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)
  const [frame, setFrame] = useState({ w: 0, h: 0 })
  const [view, setView] = useState<View>({ x: 0, y: 0, zoom: 1 })
  const [moving, setMoving] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const stage = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const u = URL.createObjectURL(file)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- made and freed together
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [file])

  useEffect(() => {
    const el = stage.current
    if (!el) return
    const measure = () => {
      const w = el.clientWidth, h = el.clientHeight
      const side = Math.min(w - 48, h - 40, 340)
      const wide = Math.min(w - 24, 640)
      setFrame(kind === "avatar" ? { w: side, h: side } : { w: wide, h: wide / 3 })
    }
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(el)
    return () => watch.disconnect()
  }, [kind])

  // Just large enough to fill the frame, times the zoom
  const fill = size && frame.w ? Math.max(frame.w / size.w, frame.h / size.h) : 1
  const keepInside = useCallback((v: View): View => {
    if (!size) return v
    const zoom = Math.min(MAX_ZOOM, Math.max(1, v.zoom))
    const mx = Math.max(0, (size.w * fill * zoom - frame.w) / 2)
    const my = Math.max(0, (size.h * fill * zoom - frame.h) / 2)
    return { zoom, x: Math.min(mx, Math.max(-mx, v.x)), y: Math.min(my, Math.max(-my, v.y)) }
  }, [size, fill, frame])
  const shown = keepInside(view)

  /** Zoom around a point (from the middle of the frame), so what is under the fingers stays there */
  const zoomTo = useCallback((next: number | ((now: number) => number), px = 0, py = 0) => setView(old => {
    const v = keepInside(old)
    const zoom = Math.min(MAX_ZOOM, Math.max(1, typeof next === "function" ? next(v.zoom) : next))
    const k = zoom / v.zoom
    return keepInside({ zoom, x: px - (px - v.x) * k, y: py - (py - v.y) * k })
  }), [keepInside])

  const fingers = useRef(new Map<number, { x: number; y: number }>())
  const middle = () => {
    const r = stage.current!.getBoundingClientRect()
    const all = [...fingers.current.values()]
    const x = all.reduce((s, p) => s + p.x, 0) / all.length, y = all.reduce((s, p) => s + p.y, 0) / all.length
    const z = pageZoom()
    return { x: (x - r.left - r.width / 2) / z, y: (y - r.top - r.height / 2) / z, apart: all.length > 1 ? Math.hypot(all[0].x - all[1].x, all[0].y - all[1].y) : 0 }
  }
  const down = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    setMoving(true)
  }
  const move = (e: React.PointerEvent) => {
    if (!fingers.current.has(e.pointerId)) return
    const a = middle()
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const b = middle()
    setView(old => {
      const v = keepInside(old)
      const zoom = a.apart ? Math.min(MAX_ZOOM, Math.max(1, v.zoom * b.apart / a.apart)) : v.zoom
      const k = zoom / v.zoom
      return keepInside({ zoom, x: b.x - (a.x - v.x) * k, y: b.y - (a.y - v.y) * k })
    })
  }
  const up = (e: React.PointerEvent) => {
    fingers.current.delete(e.pointerId)
    if (!fingers.current.size) setMoving(false)
  }

  // React listens to the wheel passively, which would let the page zoom along
  useEffect(() => {
    const el = stage.current
    if (!el) return
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect(), s = pageZoom()
      zoomTo(z => z * Math.exp(-e.deltaY * 0.0015), (e.clientX - r.left - r.width / 2) / s, (e.clientY - r.top - r.height / 2) / s)
    }
    el.addEventListener("wheel", wheel, { passive: false })
    return () => el.removeEventListener("wheel", wheel)
  }, [zoomTo])

  const keys = (e: React.KeyboardEvent) => {
    const by = e.shiftKey ? 40 : 10
    const go: Record<string, () => void> = {
      ArrowLeft: () => setView(v => keepInside({ ...v, x: v.x - by })),
      ArrowRight: () => setView(v => keepInside({ ...v, x: v.x + by })),
      ArrowUp: () => setView(v => keepInside({ ...v, y: v.y - by })),
      ArrowDown: () => setView(v => keepInside({ ...v, y: v.y + by })),
      "+": () => zoomTo(shown.zoom + 0.2), "=": () => zoomTo(shown.zoom + 0.2), "-": () => zoomTo(shown.zoom - 0.2),
    }
    if (go[e.key]) { e.preventDefault(); go[e.key]() }
  }

  const finish = async () => {
    if (!size || busy) return
    setBusy(true)
    setError("")
    try {
      const scale = fill * shown.zoom
      const w = frame.w / scale, h = frame.h / scale
      const x = (size.w - w) / 2 - shown.x / scale, y = (size.h - h) / 2 - shown.y / scale
      const out = OUT[kind]
      const small = Math.min(1, w / out.w) // never larger than the picture really is
      const canvas = document.createElement("canvas")
      canvas.width = Math.max(1, Math.round(out.w * small))
      canvas.height = Math.max(1, Math.round(out.h * small))
      const ctx = canvas.getContext("2d")!
      ctx.imageSmoothingQuality = "high"
      ctx.fillStyle = "#fff"
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      const picture = await createImageBitmap(file)
      ctx.drawImage(picture, x, y, w, h, 0, 0, canvas.width, canvas.height)
      picture.close()
      const photo = await canvasPhoto(canvas)
      onDone(new File([photo], `${kind}.${photo.type.split("/")[1]}`, { type: photo.type }))
    } catch {
      setError("This picture couldn't be opened. Try another one.")
      setBusy(false)
    }
  }

  const small = size && size.w < (kind === "avatar" ? 200 : 600)
  const ink = "text-[#0f1419] dark:text-[#e7e9ea]"
  return (
    <section aria-label={kind === "avatar" ? "Position your photo" : "Position your banner"} className="ep-screen absolute inset-0 z-[15] flex flex-col bg-white dark:bg-black">
      <header className="shrink-0 flex items-center gap-2 h-14 px-2 sm:px-3">
        <button type="button" data-offline-ok aria-label="Pick another picture" onClick={onBack} className={`grid place-items-center w-10 h-10 shrink-0 rounded-full cursor-pointer hover:bg-black/[0.05] dark:hover:bg-white/[0.08] active:scale-95 transition-transform ${ink}`}><ArrowLeft className="w-[22px] h-[22px]" aria-hidden="true" /></button>
        <h2 className={`flex-1 text-[19px] font-extrabold tracking-[-0.01em] ${ink}`}>{kind === "avatar" ? "Position your photo" : "Position your banner"}</h2>
        <button type="button" data-offline-ok onClick={finish} disabled={!size || busy} className="relative mr-1.5 h-9 px-5 rounded-full bg-violet-600 text-white text-[14px] font-bold cursor-pointer active:scale-[0.96] transition-[transform,opacity] disabled:opacity-40">
          <span className={busy ? "invisible" : ""}>Use it</span>
          {busy && <Loader2 className="absolute inset-0 m-auto w-4 h-4 animate-spin" aria-label="Preparing" />}
        </button>
      </header>

      <div
        ref={stage}
        tabIndex={0}
        role="application"
        aria-label="Drag to move the picture. Arrow keys move it, plus and minus zoom."
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={keys}
        className="relative flex-1 min-h-0 overflow-hidden bg-[#0f1419] touch-none select-none cursor-grab active:cursor-grabbing outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-500"
      >
        {url && (
          // eslint-disable-next-line @next/next/no-img-element -- a picture on this device
          <img
            src={url}
            alt=""
            draggable={false}
            onLoad={e => setSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
            onError={() => setError("This picture couldn't be opened. Try another one.")}
            className="absolute left-1/2 top-1/2 max-w-none pointer-events-none"
            style={size ? { width: size.w * fill, height: size.h * fill, transform: `translate(-50%,-50%) translate(${shown.x}px,${shown.y}px) scale(${shown.zoom})` } : { opacity: 0 }}
          />
        )}
        <div
          aria-hidden="true"
          className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none overflow-hidden outline-2 outline-white/90 shadow-[0_0_0_2000px_rgba(15,20,25,0.62)] ${kind === "avatar" ? "rounded-full" : "rounded-md"}`}
          style={{ width: frame.w, height: frame.h }}
        >
          <span className={`absolute inset-0 grid grid-cols-3 grid-rows-3 transition-opacity duration-200 ${moving ? "opacity-100" : "opacity-0"}`}>
            {Array.from({ length: 9 }, (_, i) => <span key={i} className="border-[0.5px] border-white/35" />)}
          </span>
        </div>
        {kind === "banner" && face && frame.w > 0 && (
          // Where the profile photo will be
          // eslint-disable-next-line @next/next/no-img-element -- avatars come from several hosts
          <img src={face} alt="" draggable={false} className="absolute rounded-full object-cover bg-white border-[3px] border-white pointer-events-none opacity-90" style={{ width: frame.w * 0.24, height: frame.w * 0.24, left: `calc(50% - ${frame.w / 2 - frame.w * 0.04}px)`, top: `calc(50% + ${frame.h / 2 - frame.w * 0.14}px)` }} />
        )}
      </div>

      <div className="shrink-0 px-4 sm:px-6 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        {error
          ? <p role="alert" className="mb-3 text-[14px] leading-5 text-rose-600 dark:text-rose-400">{error}</p>
          : <p className="mb-3 text-center text-[14px] leading-5 text-[#536471] dark:text-[#71767b]">{small ? "This picture is small, so it may look blurry." : "Drag to move it. Pinch or slide to zoom."}</p>}
        <div className={`flex items-center gap-3 max-w-[420px] mx-auto ${ink}`}>
          <button type="button" data-offline-ok aria-label="Zoom out" onClick={() => zoomTo(shown.zoom - 0.25)} className="grid place-items-center w-10 h-10 shrink-0 rounded-full cursor-pointer hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"><Minus className="w-5 h-5" aria-hidden="true" /></button>
          <input
            type="range" min={1} max={MAX_ZOOM} step={0.01} value={shown.zoom} aria-label="Zoom"
            onChange={e => zoomTo(Number(e.target.value))}
            className="zoom-slider flex-1 min-w-0"
            style={{ "--at": `${((shown.zoom - 1) / (MAX_ZOOM - 1)) * 100}%` } as React.CSSProperties}
          />
          <button type="button" data-offline-ok aria-label="Zoom in" onClick={() => zoomTo(shown.zoom + 0.25)} className="grid place-items-center w-10 h-10 shrink-0 rounded-full cursor-pointer hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"><Plus className="w-5 h-5" aria-hidden="true" /></button>
        </div>
      </div>
    </section>
  )
}
