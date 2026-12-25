'use client'

import { useEffect, useRef, useState } from "react"
import { ArrowUp, ChevronLeft, X } from "lucide-react"
import { TrackyBehind, TrackyFront, type Pose } from "@/components/guide/tracky"

const ACTIONS = [
  { id: "write", label: "Make it a post" },
  { id: "fix", label: "Fix mistakes" },
  { id: "clearer", label: "Clearer" },
  { id: "shorter", label: "Shorter" },
  { id: "english", label: "In English" },
] as const
type Action = (typeof ACTIONS)[number]["id"]

const INK = "text-[#0f1419] dark:text-[#e7e9ea]"
const MUTED = "text-[#536471] dark:text-[#8b98a5]"
const CHIP = "min-h-10 shrink-0 cursor-pointer rounded-full px-4 text-[15px] font-bold transition-[background-color,transform] active:scale-[0.97]"

/**
 * Tracky helps with the post that is being written: he sits on a small tray under the text. He only suggests. Nothing
 * changes until "Use this" is tapped, and nothing is ever posted from here.
 */
export function WriteHelp({ text, onUse, onClose, className = "" }: {
  /** What is in the box now, as plain text */
  text: string
  onUse: (text: string) => void
  onClose: () => void
  className?: string
}) {
  const draft = text.trim()
  const [notes, setNotes] = useState("")
  const [pose, setPose] = useState<Pose>("wave")
  const [busy, setBusy] = useState(false)
  const [made, setMade] = useState<{ all: string[]; at: number; from: string; action: Action; notes: boolean } | null>(null)
  const [error, setError] = useState("")
  const box = useRef<HTMLTextAreaElement>(null)
  const call = useRef<AbortController | null>(null)
  const empty = !draft
  // Whoever writes on in the meantime doesn't lose it: the suggestion belongs to the text it was made from
  const idea = made && (made.notes ? empty : made.from === draft) ? { ...made, text: made.all[made.at] } : null
  const shown = idea?.text

  useEffect(() => {
    if (pose !== "wave" && pose !== "talk") return
    const t = setTimeout(() => setPose("idle"), 1600)
    return () => clearTimeout(t)
  }, [pose, shown])
  useEffect(() => () => call.current?.abort(), [])
  // The keyboard is already up: it moves over to this box
  const asksForNotes = empty && !busy && !idea
  useEffect(() => {
    const el = box.current
    if (!asksForNotes || !el) return
    el.focus({ preventScroll: true })
    el.style.height = `${Math.min(el.scrollHeight, 100)}px`
  }, [asksForNotes])

  const ask = async (action: Action, from: string, before: string[] = []) => {
    if (busy || from.trim().length < 2) return
    if (!navigator.onLine) { setError("You're offline. I need a connection for this."); setPose("shrug"); return }
    if (from.length > 2000) { setError("That's a bit long for me. I can work with up to 2,000 letters."); setPose("shrug"); return }
    setError("")
    setBusy(true)
    setPose("think")
    call.current?.abort()
    const mine = (call.current = new AbortController())
    const tooLong = setTimeout(() => mine.abort("late"), 28_000)
    try {
      const res = await fetch("/api/ai/write", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, text: from, before: before.slice(-9) }),
        signal: mine.signal,
      })
      const data = await res.json().catch(() => ({}))
      if (mine.signal.aborted) return
      if (res.ok && data.text) { setMade({ all: [...before, data.text, ...(Array.isArray(data.more) ? data.more : [])], at: before.length, from, action, notes: empty }); setPose("talk") }
      else { setError(data.error || "That didn't work. Try again."); setPose("shrug") }
    } catch {
      if (mine.signal.aborted && mine.signal.reason !== "late") return
      setError("That didn't work. Check your connection and try again.")
      setPose("shrug")
    }
    clearTimeout(tooLong)
    setBusy(false)
  }

  // The next version is mostly here already. After the last one he writes new ones, knowing all that was shown.
  const turn = (by: 1 | -1) => {
    if (!made) return
    setError("")
    if (made.all[made.at + by] === undefined) { if (by > 0) void ask(made.action, made.from, made.all); return }
    setMade({ ...made, at: made.at + by })
    setPose("talk")
  }

  const same = !!idea && idea.text === draft
  // Taps keep the keyboard where it is
  const keep = (e: React.PointerEvent | React.MouseEvent) => e.preventDefault()
  const plain = `${CHIP} bg-white dark:bg-black ${INK}`

  return (
    <div role="group" aria-label="Writing help" className={`relative ${className}`} style={{ "--lx": idea || notes ? -0.75 : 0, "--ly": idea || notes ? 0.75 : 0 } as React.CSSProperties}>
      <span aria-hidden="true" data-pose={pose} className="jm-perch jm-perch-back jm-in absolute -top-[46px] right-14 z-0"><TrackyBehind /></span>
      <div className="jm-rise relative z-10 rounded-[22px] bg-[#f2f1f8] dark:bg-[#1b1a24] p-4">
        <button type="button" onMouseDown={keep} onClick={onClose} aria-label="Close writing help" className={`absolute right-1.5 top-1.5 grid h-10 w-10 cursor-pointer place-items-center rounded-full ${MUTED} hover:bg-black/[0.05] dark:hover:bg-white/[0.08]`}><X className="h-[18px] w-[18px]" /></button>
        {busy ? (
          <p role="status" className={`pr-28 text-[16px] leading-[23px] ${MUTED}`}>Writing…</p>
        ) : idea ? (
          <>
            <div aria-live="polite" tabIndex={0} className={`max-h-[min(30vh,220px)] overflow-y-auto overscroll-contain whitespace-pre-wrap min-h-[50px] pr-9 pt-1 text-[16px] leading-[23px] outline-none [overflow-wrap:anywhere] ${INK}`}>{same ? "Nothing to change. It reads well as it is." : idea.text}</div>
            {!same && idea.text.includes("___") && <p className={`mt-2 text-[14px] leading-[19px] ${MUTED}`}>Fill in ___ with your own words before you post.</p>}
            {idea.at > 0 && <button type="button" onMouseDown={keep} onClick={() => turn(-1)} aria-label="Previous version" title="Previous version" className={`absolute right-1.5 top-[46px] grid h-10 w-10 cursor-pointer place-items-center rounded-full ${MUTED} hover:bg-black/[0.05] dark:hover:bg-white/[0.08]`}><ChevronLeft className="h-5 w-5" /></button>}
            <div className="mt-3.5 flex flex-wrap gap-2">
              {!same && <button type="button" onMouseDown={keep} onClick={() => onUse(idea.text)} className={`${CHIP} bg-violet-600 text-white hover:bg-violet-700`}>Use this</button>}
              {/* There is only one right spelling */}
              {idea.action !== "fix" && <button type="button" onMouseDown={keep} onClick={() => turn(1)} className={plain}>Try another</button>}
              <button type="button" onMouseDown={keep} onClick={() => { setMade(null); setError("") }} className={`${CHIP} px-3 ${MUTED} hover:bg-black/[0.05] dark:hover:bg-white/[0.08]`}>Back</button>
            </div>
          </>
        ) : empty ? (
          <>
            <label htmlFor="tracky-notes" className={`block pr-28 text-[16px] leading-[22px] font-bold ${INK}`}>What did you do today?</label>
            <div className="mt-2.5 flex items-end gap-1 rounded-[22px] bg-white dark:bg-black p-1 pl-3.5">
              <textarea
                id="tracky-notes"
                ref={box}
                rows={1}
                value={notes}
                maxLength={600}
                enterKeyHint="go"
                onChange={e => { setNotes(e.target.value); e.target.style.height = "auto"; e.target.style.height = `${Math.min(e.target.scrollHeight, 100)}px` }}
                onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void ask("write", notes) } }}
                placeholder="3 graph problems, stuck on Dijkstra"
                className={`no-scrollbar min-w-0 flex-1 resize-none self-center bg-transparent py-2 text-[16px] leading-[22px] outline-none caret-violet-600 placeholder:text-[#667784] dark:placeholder:text-[#8b98a5] ${INK}`}
              />
              <button type="button" onMouseDown={keep} onClick={() => void ask("write", notes)} disabled={notes.trim().length < 2} aria-label="Write the post" className={`grid h-10 w-10 shrink-0 place-items-center rounded-full transition-colors ${notes.trim().length < 2 ? "text-[#8b98a5]" : "cursor-pointer bg-violet-600 text-white hover:bg-violet-700"}`}><ArrowUp className="h-[20px] w-[20px]" strokeWidth={2.4} /></button>
            </div>
            <p className={`mt-2 text-[13px] leading-[17px] ${MUTED}`}>A few words are enough, in any language. An AI writes it, you decide.</p>
          </>
        ) : (
          <>
            <p className={`pr-28 text-[16px] leading-[22px] font-bold ${INK}`}>What should I do with it?</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {ACTIONS.map(a => <button key={a.id} type="button" onMouseDown={keep} onClick={() => void ask(a.id, draft)} className={`${plain} hover:bg-violet-600/[0.08] dark:hover:bg-violet-400/[0.16]`}>{a.label}</button>)}
            </div>
            <p className={`mt-2.5 text-[13px] leading-[17px] ${MUTED}`}>Your text goes to an AI when you tap one. You see the result first.</p>
          </>
        )}
        {error && !busy && <p role="alert" className="mt-2.5 text-[14px] leading-[19px] font-medium text-[#c81e2b] dark:text-[#ff7a83]">{error}</p>}
      </div>
      <span aria-hidden="true" data-pose={pose} className="jm-perch jm-perch-front jm-in absolute -top-[46px] right-14 z-20"><TrackyFront /></span>
    </div>
  )
}
