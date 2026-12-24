"use client"

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { Check, Copy, Download, LoaderCircle, Share, X } from "lucide-react"
import { useBackToClose } from "@/lib/overlay-history"
import { showToast } from "@/lib/toast"
import { getBadgeLevel, liveStreak } from "@/lib/utils/streak"
import { SHARE_TEXT, cardFileName, cardName, profilePath, type CardProfile } from "@/lib/share-card/profile"
import type { CardView } from "@/lib/share-card/scene"

const CLOSE_MS = 220

/** The code that draws the card; fetched ahead when the profile menu opens */
export const loadCard = () => Promise.all([import("@/lib/share-card/art"), import("@/lib/share-card/scene"), import("@/lib/share-card/link-card")])

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Older browsers, and pages without permission
    const box = document.createElement("textarea")
    box.value = text
    box.style.cssText = "position:fixed;opacity:0"
    document.body.appendChild(box)
    box.select()
    const ok = document.execCommand("copy")
    box.remove()
    return ok
  }
}

function saveFile(file: Blob, name: string) {
  const link = document.createElement("a")
  link.href = URL.createObjectURL(file)
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 30_000)
}

const openTab = (url: string) => window.open(url, "_blank", "noopener,noreferrer")

const XLogo = () => <svg viewBox="0 0 24 24" className="h-[17px] w-[17px]" fill="currentColor" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24h-6.66l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25h6.83l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" /></svg>
const WhatsAppLogo = () => <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" /></svg>
const TelegramLogo = () => <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor" aria-hidden="true"><path d="M20.66 3.72 2.93 10.56c-1.21.49-1.2 1.16-.22 1.46l4.55 1.42 10.53-6.64c.5-.3.95-.14.58.19l-8.53 7.7-.33 4.69c.48 0 .7-.22.96-.48l2.3-2.24 4.8 3.54c.88.49 1.52.24 1.74-.82l3.15-14.84c.32-1.29-.49-1.87-1.8-.82Z" /></svg>
const InstagramLogo = () => <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5.2" /><circle cx="12" cy="12" r="4.1" /><circle cx="17.2" cy="6.8" r="1.15" fill="currentColor" stroke="none" /></svg>

function AppButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="share-app">
      <span>{children}</span>
      {label}
    </button>
  )
}

export function ShareScreen({ profile, posts, followers, onClose }: { profile: CardProfile; posts: number; followers: number; onClose: () => void }) {
  // What the card shows is fixed while the screen is open
  const [me] = useState(() => ({ profile, numbers: { posts, followers, streak: liveStreak(profile) }, tick: getBadgeLevel(profile.consistency_score, profile) }))
  const [url] = useState(() => window.location.origin + profilePath(profile))
  const [state, setState] = useState<"drawing" | "ready" | "failed">("drawing")
  const [leaving, setLeaving] = useState(false)
  const [copied, setCopied] = useState(false)
  const [saving, setSaving] = useState(false)
  const stage = useRef<HTMLDivElement>(null), root = useRef<HTMLDivElement>(null)
  const view = useRef<CardView | null>(null)
  const picture = useRef<Promise<Blob> | null>(null)
  // Settled when the card is there or has failed, so a tap that comes earlier only waits for it
  const [card] = useState(() => {
    let done = () => {}
    const ready = new Promise<void>(go => { done = go })
    return { ready, done: () => done() }
  })

  const close = useCallback(() => {
    setLeaving(true)
    view.current?.stop()
    setTimeout(onClose, CLOSE_MS)
  }, [onClose])
  useBackToClose(!leaving, close)

  // Escape closes, Tab stays inside, and the focus goes back to where it was
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    root.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return close()
      if (e.key !== "Tab" || !root.current) return
      const all = [...root.current.querySelectorAll<HTMLElement>("button:not(:disabled)")]
      const at = all.indexOf(document.activeElement as HTMLElement)
      if (e.shiftKey ? at <= 0 : at === all.length - 1) { e.preventDefault(); all.at(e.shiftKey ? -1 : 0)?.focus() }
    }
    window.addEventListener("keydown", onKey)
    return () => { window.removeEventListener("keydown", onKey); before?.focus?.({ preventScroll: true }) }
  }, [close])

  // The PNG is made once, from the card on the screen
  const getPicture = useCallback(() => {
    if (!picture.current) {
      picture.current = (async () => {
        await card.ready
        if (!view.current) throw new Error("not ready")
        const [, , { toBlob }] = await loadCard()
        return toBlob(await view.current.picture(), "image/png")
      })()
      picture.current.catch(() => { picture.current = null })
    }
    return picture.current
  }, [card])

  useEffect(() => {
    let gone = false
    let later: ReturnType<typeof setTimeout> | undefined
    const watch = new ResizeObserver(() => fit())
    const ratio = Math.min(2, Math.max(1.5, window.devicePixelRatio || 1))
    const fit = () => {
      const box = stage.current
      if (box && view.current && box.clientWidth) view.current.size(box.clientWidth, box.clientHeight, ratio)
    }
    const onHide = () => { if (document.hidden) view.current?.stop(); else view.current?.start(false) }
    ;(async () => {
      try {
        const [{ makeArt }, { makeView }, { saveLinkCard }] = await loadCard()
        if (gone) return
        const drawing = makeArt(me.profile, me.numbers, me.tick, url)
        const box = stage.current!
        const making = makeView(drawing, { width: box.clientWidth || 300, height: box.clientHeight || 375, ratio })
        making.catch(() => {}) // awaited below
        const art = await drawing
        if (gone || !root.current) return void making.then(v => v.dispose())
        const back = art.backdrop(180, 225)
        back.className = "share-back"
        root.current.querySelector("[data-share-back]")!.replaceChildren(back)
        const made = await making
        if (gone || !stage.current) return made.dispose()
        view.current = made
        stage.current.appendChild(made.canvas)
        fit()
        watch.observe(stage.current)
        document.addEventListener("visibilitychange", onHide)
        made.start(true)
        setState("ready")
        card.done()
        // Once the card has landed: make the picture, so the download button only has to hand it over, then keep the
        // link's preview picture up to date
        later = setTimeout(async () => {
          await getPicture().catch(() => {})
          if (gone) return
          try { await saveLinkCard(me.profile, made) }
          catch (error) { if (!gone) console.warn("The link's preview picture was not saved:", error) }
        }, 1300)
      } catch (error) {
        console.warn("The profile card could not be drawn:", error)
        if (!gone) setState("failed")
        card.done()
      }
    })()
    return () => {
      gone = true
      clearTimeout(later)
      watch.disconnect()
      document.removeEventListener("visibilitychange", onHide)
      view.current?.canvas.remove()
      view.current?.dispose()
      view.current = null
      picture.current = null
    }
  }, [me, url, card, getPicture])

  // Turn the card: a finger or the pressed mouse pulls it, a mouse passing over tilts it a little
  const from = useRef<{ x: number; y: number } | null>(null)
  const turn = (e: React.PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect()
    const x = e.clientX / box.width, y = e.clientY / box.height
    if (e.type === "pointerdown") { from.current = { x, y }; e.currentTarget.setPointerCapture(e.pointerId) }
    const clamp = (n: number) => Math.max(-1, Math.min(1, n))
    if (from.current) view.current?.turn({ x: clamp((x - from.current.x) * 2), y: clamp((y - from.current.y) * 1.6) })
    else if (e.pointerType === "mouse") view.current?.turn({ x: clamp(((e.clientX - box.left) / box.width - 0.5) * 0.8), y: clamp(((e.clientY - box.top) / box.height - 0.5) * 0.6) })
  }
  const letGo = () => { from.current = null; view.current?.turn(null) }

  const copyLink = async () => {
    if (!(await copyText(url))) { showToast({ text: "Couldn't copy the link", tone: "error", over: true }); return }
    setCopied(true)
    showToast({ text: "Link copied!", over: true })
    setTimeout(() => setCopied(false), 2000)
  }

  const download = async () => {
    setSaving(true)
    try {
      saveFile(await getPicture(), cardFileName(me.profile, "png"))
      showToast({ text: "Card downloaded", over: true })
    } catch { showToast({ text: "Couldn't make the picture. Try again.", tone: "error", over: true }) }
    setSaving(false)
  }

  const share = async () => {
    if (!navigator.share) return copyLink()
    try { await navigator.share({ title: `${cardName(me.profile)} on Trackr`, text: SHARE_TEXT, url }) }
    catch (error) { if ((error as Error)?.name !== "AbortError") copyLink() }
  }

  // Instagram takes pictures, not links: hand it the card and keep the link ready to paste
  const instagram = async () => {
    setSaving(true)
    try {
      const file = new File([await getPicture()], cardFileName(me.profile, "png"), { type: "image/png" })
      const link = await copyText(url)
      if (navigator.canShare?.({ files: [file] }) && matchMedia("(pointer: coarse)").matches) {
        if (link) showToast({ text: "Link copied! Paste it in Instagram", over: true })
        await navigator.share({ files: [file] })
      } else {
        saveFile(file, file.name)
        showToast({ text: "Card downloaded and link copied", over: true })
      }
    } catch (error) {
      if ((error as Error)?.name !== "AbortError") showToast({ text: "Couldn't open Instagram. Download the card instead.", tone: "error", over: true })
    }
    setSaving(false)
  }

  const link = encodeURIComponent(url), text = encodeURIComponent(SHARE_TEXT)
  const noCard = state === "failed" || saving

  return createPortal(
    <div className="share-screen fixed inset-0 z-[200] md:grid md:place-items-center" data-leaving={leaving || undefined}>
      <div className="absolute inset-0 hidden bg-black/60 md:block" onClick={close} />
      <div ref={root} role="dialog" aria-modal="true" aria-label="Share your profile" tabIndex={-1} className="share-panel">
        <div data-share-back="" className="absolute inset-0" aria-hidden="true" />
        <button type="button" onClick={close} aria-label="Close" className="share-close"><X className="h-5 w-5" /></button>

        <div
          ref={stage}
          className="share-stage"
          role="img"
          aria-label={`Profile card of ${cardName(me.profile)}`}
          onPointerDown={turn} onPointerMove={turn} onPointerUp={letGo} onPointerCancel={letGo} onPointerLeave={letGo}
        >
          {state === "drawing" && <div className="share-wait" />}
          {state === "failed" && <p className="px-8 text-center text-[15px] leading-6 text-white/80">Your card couldn&apos;t be drawn on this device. Your link still works.</p>}
        </div>

        <div className="share-actions">
          <div className="share-head hidden md:block">
            <h2 className="text-[26px] font-extrabold leading-8 tracking-[-0.02em]">Share your profile</h2>
            <p className="mt-1.5 text-[15px] leading-[22px] text-white/75">Anyone with your link can see your profile, even without an account.</p>
          </div>
          <div className="share-link">
            <span className="min-w-0 flex-1 truncate">{url.replace(/^https?:\/\/(www\.)?/, "")}</span>
            <button type="button" onClick={copyLink} aria-label="Copy profile link">
              {copied ? <Check className="h-4 w-4" strokeWidth={3} /> : <Copy className="h-4 w-4" strokeWidth={2.4} />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <button type="button" onClick={download} disabled={noCard} className="share-btn">{saving ? <LoaderCircle className="h-[18px] w-[18px] animate-spin" strokeWidth={2.3} /> : <Download className="h-[18px] w-[18px]" strokeWidth={2.3} />}Download card</button>
            <button type="button" onClick={() => openTab(`https://x.com/intent/post?text=${text}&url=${link}`)} className="share-btn"><XLogo />Share on X</button>
          </div>
          <button type="button" onClick={share} className="share-btn share-main"><Share className="h-[18px] w-[18px]" strokeWidth={2.5} />Share</button>
          <div className="grid grid-cols-3">
            <AppButton label="WhatsApp" onClick={() => openTab(`https://wa.me/?text=${text}%20${link}`)}><WhatsAppLogo /></AppButton>
            <AppButton label="Instagram" onClick={() => { if (!noCard) instagram() }}><InstagramLogo /></AppButton>
            <AppButton label="Telegram" onClick={() => openTab(`https://t.me/share/url?url=${link}&text=${text}`)}><TelegramLogo /></AppButton>
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}
