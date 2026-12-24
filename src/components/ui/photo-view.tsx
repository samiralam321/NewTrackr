'use client'

import { useEffect, useState } from "react"
import { createPortal } from "react-dom"
import { X } from "lucide-react"
import { useBackToClose } from "@/lib/overlay-history"
import { smallImage } from "@/lib/small-image"

/** One photo over everything. Tap anywhere, press Back or Escape to close. */
export function PhotoView({ url, onClose }: { url: string | null; onClose: () => void }) {
  const [shown, setShown] = useState(false)
  useBackToClose(!!url, onClose)
  useEffect(() => {
    if (!url) return
    // Before anything underneath hears it: Escape closes the photo, not the conversation too
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopImmediatePropagation(); onClose() } }
    window.addEventListener("keydown", esc, true)
    return () => { window.removeEventListener("keydown", esc, true); setShown(false) }
  }, [url, onClose])
  if (!url) return null
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Photo" onClick={onClose} className="post-menu-container fixed inset-0 z-[10040] grid cursor-zoom-out place-items-center bg-black/92 p-3 animate-in fade-in duration-150">
      {!shown && <span className="absolute h-7 w-7 animate-spin rounded-full border-2 border-white border-t-transparent" role="status" aria-label="Loading photo" />}
      {/* eslint-disable-next-line @next/next/no-img-element -- user uploads */}
      <img src={smallImage(url, 2048)} alt="" onLoad={() => setShown(true)} className={`max-h-[88dvh] max-w-full rounded-xl object-contain transition-opacity duration-150 ${shown ? "" : "opacity-0"}`} />
      <button type="button" onClick={onClose} aria-label="Close photo" autoFocus className="absolute right-3 top-[max(0.75rem,env(safe-area-inset-top,0px))] grid h-11 w-11 cursor-pointer place-items-center rounded-full bg-black/60 text-white hover:bg-black/80">
        <X className="h-5 w-5" aria-hidden="true" />
      </button>
    </div>,
    document.body
  )
}
