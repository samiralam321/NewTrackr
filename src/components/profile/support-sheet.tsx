'use client'

import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { Bug, Lightbulb, MessageSquareText, UserRound, X, Check, Loader2, ArrowUp } from "lucide-react"
import { BottomSheet } from "@/components/ui/smooth-sheet"
import { createClient } from "@/lib/supabase/client"

const TOPICS = [
  { id: "bug", label: "Report a bug", icon: Bug },
  { id: "feedback", label: "Feedback", icon: MessageSquareText },
  { id: "idea", label: "Feature idea", icon: Lightbulb },
  { id: "account", label: "Account", icon: UserRound },
] as const
type TopicId = (typeof TOPICS)[number]["id"]

const PLACEHOLDER: Record<TopicId, string> = {
  bug: "What happened, and what did you expect? Steps to repeat it help a lot.",
  feedback: "What's working, what isn't?",
  idea: "What would you like Trackr to do?",
  account: "What do you need help with on your account?",
}
const MAX = 2000

function SupportForm({ onClose }: { onClose: () => void }) {
  const [topic, setTopic] = useState<TopicId>("feedback")
  const [email, setEmail] = useState("")
  const [message, setMessage] = useState("")
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle")
  const [error, setError] = useState("")
  const textRef = useRef<HTMLTextAreaElement>(null)

  // Fill in the signed-in email; it can still be changed
  useEffect(() => {
    let alive = true
    createClient().auth.getUser().then(({ data }) => {
      if (alive && data.user?.email) setEmail(e => e || data.user!.email!)
    }).catch(() => {})
    return () => { alive = false }
  }, [])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (message.trim().length < 2 || state === "sending") return
    setError("")
    setState("sending")
    try {
      const label = TOPICS.find(t => t.id === topic)!.label
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, topic: label, subject: `Help & Support: ${label}`, message }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body?.error || "Couldn't send. Try again in a moment.")
      }
      setState("sent")
      setTimeout(onClose, 2200)
    } catch (err) {
      setState("idle")
      setError(err instanceof Error ? err.message : "Couldn't send. Try again in a moment.")
    }
  }

  if (state === "sent") {
    return (
      <div className="flex flex-col items-center text-center px-6 pt-8 pb-10" role="status">
        <div className="sup-pop grid place-items-center w-16 h-16 rounded-full bg-emerald-500 text-white shadow-[0_10px_30px_-10px_rgba(16,185,129,.7)]">
          <Check className="w-8 h-8" strokeWidth={3} aria-hidden="true" />
        </div>
        <p className="mt-4 text-[19px] font-extrabold text-[#0f1419] dark:text-[#e7e9ea]">Message sent</p>
        <p className="mt-1 text-[14px] leading-5 text-[#536471] dark:text-[#71767b] max-w-[260px]">
          {email ? <>We&rsquo;ll reply to <span className="font-semibold text-[#0f1419] dark:text-[#e7e9ea] break-all">{email}</span>.</> : "Thanks, we read every message."}
        </p>
      </div>
    )
  }

  const left = MAX - message.length
  return (
    <form onSubmit={submit} className="flex flex-col">
      <div className="px-5 pt-1 pb-4">
        <p className="text-[13px] font-semibold text-[#536471] dark:text-[#71767b] mb-2">What&rsquo;s it about?</p>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Topic">
          {TOPICS.map(t => {
            const on = t.id === topic
            const Icon = t.icon
            return (
              <button
                key={t.id}
                type="button"
                role="radio"
                aria-checked={on}
                data-offline-ok
                onClick={() => { setTopic(t.id); textRef.current?.focus({ preventScroll: true }) }}
                className={`flex items-center gap-2 h-11 px-3 rounded-xl text-[14px] font-semibold text-left transition-[background-color,box-shadow,color] duration-150 active:scale-[0.98] ${
                  on
                    ? "bg-violet-50 text-violet-700 ring-2 ring-violet-500 dark:bg-violet-950/40 dark:text-violet-300"
                    : "bg-[#f7f9f9] text-[#0f1419] ring-1 ring-[#eff3f4] hover:bg-[#eff3f4] dark:bg-[#16181c] dark:text-[#e7e9ea] dark:ring-[#2f3336] dark:hover:bg-[#202327]"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{t.label}</span>
              </button>
            )
          })}
        </div>

        <label className="block mt-4">
          <span className="text-[13px] font-semibold text-[#536471] dark:text-[#71767b]">Your message</span>
          <div className="mt-2 rounded-2xl ring-1 ring-[#eff3f4] bg-[#f7f9f9] focus-within:ring-2 focus-within:ring-violet-500 focus-within:bg-white dark:bg-[#16181c] dark:ring-[#2f3336] dark:focus-within:bg-black transition-[box-shadow,background-color]">
            <textarea
              ref={textRef}
              value={message}
              onChange={e => setMessage(e.target.value.slice(0, MAX))}
              placeholder={PLACEHOLDER[topic]}
              rows={4}
              required
              className="block w-full resize-none bg-transparent px-4 pt-3 pb-1 text-[15px] leading-[22px] text-[#0f1419] dark:text-[#e7e9ea] placeholder:text-[#8b98a5] focus:outline-none min-h-[112px] max-h-[40vh]"
            />
            <div className={`px-4 pb-2 text-right text-[12px] tabular-nums ${left < 100 ? "text-amber-600" : "text-[#8b98a5]"}`}>{left}</div>
          </div>
        </label>

        <label className="block mt-3">
          <span className="text-[13px] font-semibold text-[#536471] dark:text-[#71767b]">Reply to</span>
          <input
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder="name@example.com"
            autoComplete="email"
            className="mt-2 w-full h-11 rounded-xl px-4 text-[15px] bg-[#f7f9f9] ring-1 ring-[#eff3f4] text-[#0f1419] placeholder:text-[#8b98a5] focus:outline-none focus:ring-2 focus:ring-violet-500 focus:bg-white dark:bg-[#16181c] dark:ring-[#2f3336] dark:text-[#e7e9ea] dark:focus:bg-black transition-[box-shadow,background-color]"
          />
        </label>

        {error && <p role="alert" className="mt-3 text-[13px] font-medium text-red-600 dark:text-red-400">{error}</p>}
      </div>

      <div className="sticky bottom-0 flex items-center gap-2 px-5 pt-3 pb-[max(16px,env(safe-area-inset-bottom))] border-t border-[#eff3f4] dark:border-[#2f3336] bg-white dark:bg-black">
        <p className="flex-1 text-[12px] leading-4 text-[#8b98a5]">Goes straight to the Trackr team. Usually answered within a day.</p>
        <button
          type="submit"
          disabled={message.trim().length < 2 || state === "sending"}
          className="shrink-0 inline-flex items-center gap-1.5 h-10 pl-4 pr-3.5 rounded-full bg-violet-600 text-white text-[15px] font-bold transition-[opacity,transform] active:scale-95 disabled:opacity-45"
        >
          {state === "sending" ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : null}
          {state === "sending" ? "Sending" : "Send"}
          {state !== "sending" && <ArrowUp className="w-4 h-4" strokeWidth={2.6} aria-hidden="true" />}
        </button>
      </div>
    </form>
  )
}

function Header({ onClose }: { onClose: () => void }) {
  return (
    <div className="flex items-start gap-3 px-5 pt-4 pb-3">
      <div className="min-w-0 flex-1">
        <h2 className="text-[20px] font-extrabold tracking-[-0.01em] text-[#0f1419] dark:text-[#e7e9ea]">Help &amp; Support</h2>
        <p className="mt-0.5 text-[14px] leading-5 text-[#536471] dark:text-[#71767b]">Found a bug or have an idea? Tell us.</p>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        data-offline-ok
        className="-mr-2 -mt-1 grid place-items-center w-9 h-9 rounded-full text-[#0f1419] hover:bg-[#0f1419]/10 dark:text-[#e7e9ea] dark:hover:bg-white/10 transition-colors"
      >
        <X className="w-5 h-5" aria-hidden="true" />
      </button>
    </div>
  )
}

export function SupportSheet({ open, onClose, isPhone }: { open: boolean; onClose: () => void; isPhone: boolean }) {
  // Remount the form each time it opens so it starts clean
  const [session, setSession] = useState(0)
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setSession(s => s + 1)
  }

  useEffect(() => {
    if (!open || isPhone) return
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose() }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, isPhone, onClose])

  if (isPhone) {
    return (
      <BottomSheet open={open} onClose={onClose} label="Help and support" zIndex={210}>
        <Header onClose={onClose} />
        <SupportForm key={session} onClose={onClose} />
      </BottomSheet>
    )
  }

  if (!open || typeof document === "undefined") return null
  return createPortal(
    <div className="fixed inset-0 z-[210] grid place-items-center p-4" role="dialog" aria-modal="true" aria-label="Help and support">
      <div className="absolute inset-0 bg-[#0f1419]/40 dark:bg-[#5b7083]/30 animate-in fade-in duration-150" onClick={onClose} />
      <div className="relative w-full max-w-[460px] overflow-hidden rounded-2xl bg-white dark:bg-black shadow-[0_20px_60px_-20px_rgba(0,0,0,.45)] dark:ring-1 dark:ring-[#2f3336] animate-in fade-in zoom-in-95 duration-200">
        <Header onClose={onClose} />
        <SupportForm key={session} onClose={onClose} />
      </div>
    </div>,
    document.body
  )
}
