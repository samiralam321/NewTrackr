'use client'

/**
 * "Contact the creator": name, email and a message, emailed straight to the creator by /api/contact.
 * Phones get a bottom sheet, desktop a centred card. Portalled to <body> so no transformed parent can clip it.
 */

import { useEffect, useState, useSyncExternalStore } from "react"
import { createPortal } from "react-dom"
import { Bug, Check, Lightbulb, Loader2, MessageCircleHeart, Send, X } from "lucide-react"
import { useBackToClose } from "@/lib/overlay-history"
import { createClient } from "@/lib/supabase/client"

const TOPICS = [
  { id: "feedback", label: "Feedback", icon: MessageCircleHeart },
  { id: "bug", label: "Report a bug", icon: Bug },
  { id: "idea", label: "Feature idea", icon: Lightbulb },
] as const
type Topic = (typeof TOPICS)[number]["id"]

const MAX = 2000
const noop = () => () => {}

export function ContactCreatorDialog({
  open,
  onClose,
  defaultName = "",
  defaultEmail = "",
}: {
  open: boolean
  onClose: () => void
  defaultName?: string
  defaultEmail?: string
}) {
  const mounted = useSyncExternalStore(noop, () => true, () => false)
  // null = untouched, so the signed-in person's details show until they type
  const [nameInput, setName] = useState<string | null>(null)
  const [emailInput, setEmail] = useState<string | null>(null)
  const [accountEmail, setAccountEmail] = useState("")
  const name = nameInput ?? defaultName
  const email = emailInput ?? (defaultEmail || accountEmail)
  const [topic, setTopic] = useState<Topic>("feedback")
  const [message, setMessage] = useState("")
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle")
  const [error, setError] = useState<string | null>(null)

  // Signed in? Use the account's address so a reply can reach them
  useEffect(() => {
    if (!open || defaultEmail || accountEmail) return
    let live = true
    createClient().auth.getUser().then(({ data }) => {
      const addr = data.user?.email
      if (live && addr) setAccountEmail(addr)
    }, () => {})
    return () => { live = false }
  }, [open, defaultEmail, accountEmail])

  const close = () => {
    if (status === "sending") return
    // After a sent message, the next opening starts fresh
    if (status === "sent") { setStatus("idle"); setMessage("") }
    setError(null)
    onClose()
  }
  useBackToClose(open, close)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close() }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) { setError("Please enter a valid email so the creator can reply."); return }
    if (message.trim().length < 2) { setError("Write a short message first."); return }
    setStatus("sending")
    try {
      const topicLabel = TOPICS.find(t => t.id === topic)?.label || "Feedback"
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), email: email.trim(), topic: topicLabel, message: message.trim() }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) throw new Error(data.error || "Could not send your message.")
      setStatus("sent")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send your message.")
      setStatus("idle")
    }
  }

  if (!mounted || !open) return null

  const field =
    "w-full h-12 rounded-xl border border-[#cfd9de] dark:border-[#333639] bg-white dark:bg-black px-3.5 text-[15px] text-[#0f1419] dark:text-[#e7e9ea] placeholder:text-[#8b98a5] focus:outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/25 transition"

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="contact-title">
      <div className="absolute inset-0 bg-[#0f1419]/50 animate-in fade-in duration-200" onClick={close} />

      <div className="relative w-full sm:max-w-[460px] max-h-[92dvh] overflow-y-auto overscroll-contain rounded-t-[28px] sm:rounded-[28px] bg-white dark:bg-[#0b0b0f] shadow-[0_24px_80px_-20px_rgba(15,20,25,0.5)] animate-in slide-in-from-bottom-8 sm:slide-in-from-bottom-0 sm:zoom-in-95 fade-in duration-250 pb-[env(safe-area-inset-bottom,0px)]">
        {/* Header */}
        <div className="relative overflow-hidden px-6 pt-6 pb-5 bg-gradient-to-br from-[#F5F0FF] via-white to-white dark:from-[#1a1030] dark:via-[#0b0b0f] dark:to-[#0b0b0f]">
          <div className="sm:hidden mx-auto -mt-3 mb-4 h-1.5 w-10 rounded-full bg-[#cfd9de] dark:bg-[#333639]" />
          <button
            type="button"
            onClick={close}
            aria-label="Close"
            className="absolute right-4 top-4 grid place-items-center w-9 h-9 rounded-full text-[#536471] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-3.5">
            <div className="relative shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo-160.webp" alt="" className="w-14 h-14 rounded-2xl bg-white dark:bg-[#16181c] p-1.5 object-contain shadow-[0_8px_20px_-8px_rgba(124,58,237,0.5)] border border-violet-100 dark:border-violet-900/40" />
              <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-emerald-500 border-[3px] border-white dark:border-[#0b0b0f]" aria-hidden="true" />
            </div>
            <div className="min-w-0 pr-8">
              <h2 id="contact-title" className="text-[21px] font-extrabold tracking-[-0.01em] text-[#0f1419] dark:text-[#e7e9ea]">Contact the creator</h2>
              <p className="text-[14px] text-[#536471] dark:text-[#71767b]">Goes straight to Samir&rsquo;s inbox. Usually replies within a day.</p>
            </div>
          </div>
        </div>

        {status === "sent" ? (
          <div className="px-6 pt-4 pb-7 text-center animate-in fade-in zoom-in-95 duration-300">
            <div className="mx-auto grid place-items-center w-16 h-16 rounded-full bg-emerald-50 dark:bg-emerald-950/40">
              <Check className="w-8 h-8 text-emerald-500" strokeWidth={3} />
            </div>
            <h3 className="mt-4 text-[20px] font-extrabold text-[#0f1419] dark:text-[#e7e9ea]">Message sent</h3>
            <p className="mt-1 text-[15px] text-[#536471] dark:text-[#71767b]">
              Thanks{name ? `, ${name.split(" ")[0]}` : ""}! The reply will come to <span className="font-semibold text-[#0f1419] dark:text-[#e7e9ea]">{email}</span>.
            </p>
            <button
              type="button"
              onClick={close}
              className="mt-6 h-12 w-full rounded-full bg-[#0f1419] dark:bg-white text-white dark:text-black text-[16px] font-bold active:scale-[0.98] transition cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="px-6 pt-2 pb-6 flex flex-col gap-4" noValidate>
            <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-1 px-1" role="radiogroup" aria-label="What is it about?">
              {TOPICS.map(t => {
                const active = topic === t.id
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setTopic(t.id)}
                    className={`shrink-0 inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full text-[14px] font-semibold border transition cursor-pointer ${
                      active
                        ? "bg-violet-600 border-violet-600 text-white"
                        : "border-[#cfd9de] dark:border-[#333639] text-[#0f1419] dark:text-[#e7e9ea] hover:bg-black/[0.03] dark:hover:bg-white/[0.05]"
                    }`}
                  >
                    <t.icon className="w-4 h-4" /> {t.label}
                  </button>
                )
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="block mb-1.5 text-[13px] font-semibold text-[#536471] dark:text-[#71767b]">Your name</span>
                <input value={name} onChange={e => setName(e.target.value)} maxLength={100} required placeholder="Your name" autoComplete="name" className={field} />
              </label>
              <label className="block">
                <span className="block mb-1.5 text-[13px] font-semibold text-[#536471] dark:text-[#71767b]">Your email</span>
                <input type="email" value={email} onChange={e => setEmail(e.target.value)} maxLength={254} required placeholder="name@example.com" autoComplete="email" inputMode="email" className={field} />
              </label>
            </div>

            <label className="block">
              <span className="flex items-baseline justify-between mb-1.5 text-[13px] font-semibold text-[#536471] dark:text-[#71767b]">
                Message
                <span className={`font-normal tabular-nums ${message.length > MAX - 100 ? "text-[#f4212e]" : ""}`}>{message.length}/{MAX}</span>
              </span>
              <textarea
                value={message}
                onChange={e => setMessage(e.target.value.slice(0, MAX))}
                required
                rows={5}
                placeholder={topic === "bug" ? "What happened, and what did you expect?" : topic === "idea" ? "What would make Trackr better for you?" : "Tell the creator what you think…"}
                className={`${field} h-auto min-h-[132px] py-3 leading-[1.45] resize-none`}
              />
            </label>

            {error && <p role="alert" className="-mt-1 text-[14px] text-[#f4212e]">{error}</p>}

            <button
              type="submit"
              disabled={status === "sending"}
              className="h-12 rounded-full bg-violet-600 hover:bg-violet-700 disabled:opacity-60 text-white text-[16px] font-bold inline-flex items-center justify-center gap-2 shadow-[0_10px_24px_-10px_rgba(124,58,237,0.7)] active:scale-[0.98] transition cursor-pointer"
            >
              {status === "sending" ? <><Loader2 className="w-4 h-4 animate-spin" /> Sending…</> : <><Send className="w-4 h-4" /> Send message</>}
            </button>
          </form>
        )}
      </div>
    </div>,
    document.body
  )
}
