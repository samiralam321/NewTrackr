'use client'

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { ArrowRight, ArrowUp, Check, Copy, RotateCcw, X } from "lucide-react"
import { Tracky, TrackyBehind, TrackyFront, type Pose } from "@/components/guide/tracky"
import { useAi, useViewer } from "@/components/layout/viewer-context"
import { VerifiedBadge } from "@/components/ui/verified-badge"
import { findTopics, isSure, smallTalk } from "@/lib/guide/match"
import { startersFor, topic, type Run, type Step } from "@/lib/guide/topics"
import { pageZoom } from "@/lib/layout-width"
import { splitCode } from "@/lib/ai/tidy"
import { useBackToClose } from "@/lib/overlay-history"
import { TICKS, dayEndsAt, getStreakStatus, mergeStreak, plural, type StreakFields } from "@/lib/utils/streak"

type Turn = {
  id: number
  q: string
  /** Not there yet while he thinks */
  a?: string
  steps?: string[]
  ticks?: boolean
  go?: Step[]
  next?: string[]
  /** Written by the AI, not by us */
  ai?: boolean
  pose?: Pose
}

const INK = "text-[#0f1419] dark:text-[#e7e9ea]"
const MUTED = "text-[#536471] dark:text-[#8b98a5]"
const WORD_MS = 26

/** Words that come in one by one. A screen reader gets them in one piece. */
function Words({ text, from, live }: { text: string; from: number; live: boolean }) {
  if (!live) return <>{text}</>
  return <>{text.split(/(\s+)/).map((w, i) => (/\S/.test(w) ? <span key={i} className="jm-word inline-block" style={{ animationDelay: `${(from + i / 2) * WORD_MS}ms` }}>{w}</span> : w))}</>
}
/** A line of an answer, with `code` in it shown as code */
function Line({ text, from, live }: { text: string; from: number; live: boolean }) {
  if (!text.includes("`")) return <Words text={text} from={from} live={live} />
  return <>{text.split(/(`[^`\n]+`)/).map((part, i) => (i % 2
    ? <code key={i} className="rounded-[6px] bg-white dark:bg-black px-1.5 py-0.5 font-mono text-[14px]">{part.slice(1, -1)}</code>
    : <Words key={i} text={part} from={from} live={live} />))}</>
}

/** Code in an answer: scrolls sideways, and can be copied */
function CodeBlock({ block }: { block: string }) {
  const [copied, setCopied] = useState(false)
  const code = block.replace(/^```[^\n]*\n?/, "").replace(/\n?```\s*$/, "")
  const copy = async () => {
    try { await navigator.clipboard.writeText(code) } catch { return }
    setCopied(true)
    setTimeout(() => setCopied(false), 1600)
  }
  return (
    <div className="relative mt-3 overflow-hidden rounded-2xl bg-white dark:bg-black">
      <button type="button" data-offline-ok onClick={() => void copy()} aria-label={copied ? "Copied" : "Copy code"} className={`absolute right-1 top-1 grid h-10 w-10 cursor-pointer place-items-center rounded-full bg-white dark:bg-black ${MUTED} hover:bg-[#eff3f4] dark:hover:bg-[#16181c]`}>{copied ? <Check className="h-[17px] w-[17px] text-violet-600 dark:text-violet-400" /> : <Copy className="h-[17px] w-[17px]" />}</button>
      <pre tabIndex={0} className={`overflow-x-auto overscroll-x-contain py-3 pl-3.5 pr-12 font-mono text-[13.5px] leading-[20px] outline-none ${INK}`}><code>{code}</code></pre>
    </div>
  )
}
const count = (t: string) => t.split(/\s+/).length

/** The three ticks, and where this person stands */
function TickRow({ me }: { me: StreakFields }) {
  const { streak, held, next, left } = getStreakStatus(me)
  return (
    <div className="mt-3">
      <div className="grid grid-cols-3 gap-2">
        {TICKS.map(t => {
          const got = held >= t.level
          return (
            <div key={t.level} className={`rounded-2xl px-3 py-2.5 ${got ? "bg-violet-600/[0.12] dark:bg-violet-400/[0.18]" : "bg-white dark:bg-black"}`}>
              <VerifiedBadge level={t.level} size="lg" />
              <p className={`mt-1.5 text-[14px] leading-[18px] font-bold ${INK}`}>{t.name.replace(" Tick", "")}</p>
              <p className={`text-[13px] leading-[17px] ${MUTED}`}>{got ? "Yours" : `${t.days} days`}</p>
            </div>
          )
        })}
      </div>
      <p className={`mt-2.5 text-[15px] leading-[21px] font-semibold ${INK}`}>
        {streak ? `You're on day ${streak}.` : "You're at day 0."} {next ? `${plural(left)} to go for ${next.name.split(" ")[0]}.` : "You have them all."}
      </p>
    </div>
  )
}

/** Remembered until the page is loaded again, so closing him loses nothing */
let kept: Turn[] = []
let lastId = 0

export default function GuideChat({ open, phone, asked, onClose, onRun }: {
  open: boolean; phone: boolean
  /** A question asked from outside the chat. `n` tells two of the same apart. */
  asked: { id: string; n: number } | null
  onClose: () => void
  onRun: (what: { href?: string; run?: Run }) => void
}) {
  const profile = useViewer()
  const ai = useAi()
  const [me, setMe] = useState<StreakFields>(profile ?? {})
  const [turns, setTurns] = useState<Turn[]>(kept)
  const [text, setText] = useState("")
  const [pose, setPose] = useState<Pose>("idle")
  const [shown, setShown] = useState(false)
  const [left, setLeft] = useState(296)
  const area = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const calmDown = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const first = String(profile?.full_name ?? "").trim().split(/\s+/)[0] ?? ""
  const last = turns.at(-1)
  const thinking = !!last && last.a === undefined

  useBackToClose(open && phone, onClose)
  useEffect(() => { kept = turns }, [turns])

  // The streak can grow while he is around
  useEffect(() => {
    const onUpdate = (e: Event) => setMe(m => ({ ...m, ...(e as CustomEvent<StreakFields>).detail }))
    window.addEventListener("profile-updated", onUpdate)
    return () => window.removeEventListener("profile-updated", onUpdate)
  }, [])
  const mine = useMemo(() => mergeStreak((profile ?? {}) as StreakFields, me), [profile, me])

  const feel = useCallback((next: Pose, ms = 0) => {
    clearTimeout(calmDown.current)
    setPose(next)
    if (ms) calmDown.current = setTimeout(() => setPose("idle"), ms)
  }, [])
  useEffect(() => () => clearTimeout(calmDown.current), [])

  // Mounted closed, then opened a frame later, so that it slides in the first time too
  useLayoutEffect(() => {
    if (!open) { setShown(false); return } // eslint-disable-line react-hooks/set-state-in-effect -- closing has to follow at once
    const aside = document.querySelector("aside")?.getBoundingClientRect()
    if (!phone && aside) setLeft(aside.right / pageZoom() + 12)
    const r = requestAnimationFrame(() => requestAnimationFrame(() => {
      setShown(true)
      feel("wave", 2000)
      if (!phone) input.current?.focus({ preventScroll: true })
    }))
    return () => cancelAnimationFrame(r)
  }, [open, phone, feel])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) onClose() }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onClose])

  // On phones the box to write in stays above the keyboard
  useEffect(() => {
    const vv = window.visualViewport
    if (!open || !phone || !vv) return
    const fit = () => {
      const el = area.current, z = pageZoom()
      if (!el) return
      el.style.top = `${Math.round(vv.offsetTop / z)}px`
      el.style.height = `${Math.round(vv.height / z)}px`
      if (list.current) list.current.scrollTop = list.current.scrollHeight
    }
    vv.addEventListener("resize", fit)
    vv.addEventListener("scroll", fit)
    return () => { vv.removeEventListener("resize", fit); vv.removeEventListener("scroll", fit) }
  }, [open, phone])

  // The newest question goes to the top of the view, with the answer under it
  useEffect(() => {
    const box = list.current
    const row = box && [...box.querySelectorAll<HTMLElement>("[data-turn]")].at(-1)
    if (box && row) box.scrollTo({ top: row.offsetTop - 12, behavior: turns.length > 1 ? "smooth" : "auto" })
  }, [turns.length, thinking])

  useLayoutEffect(() => {
    const el = input.current
    if (!el) return
    el.style.height = "auto"
    el.style.height = `${Math.min(el.scrollHeight, 104)}px`
  }, [text])

  const speak = useCallback((words: number, how: Pose = "talk") => feel(how, Math.min(5200, 500 + words * WORD_MS * 1.6)), [feel])
  const fromTopic = useCallback((id: string): Partial<Turn> => {
    const t = topic(id)!
    if (id === "help-writing" && !ai) return { a: "Not yet, sorry. But I have a few openings that make it easier to start.", go: t.go, next: ["ideas", "post"] }
    return { a: t.a.replace("{dayEnd}", dayEndsAt()), steps: t.steps, ticks: t.show === "ticks", go: t.go, next: t.next }
  }, [ai])

  // Only what fits this person: no writing help without an AI, no Blue Tick for who has it
  const { held } = getStreakStatus(mine)
  const fits = useCallback((ids: string[] = []) => ids.filter(id => ai || id !== "help-writing").map(id => (id === "ticks" && held ? "streak" : id)).filter((id, i, all) => all.indexOf(id) === i), [ai, held])

  const asking = useRef(false)
  const ask = useCallback(async (question: string, id?: string) => {
    const q = question.trim()
    if (!q || asking.current) return
    asking.current = true
    const turn: Turn = { id: ++lastId, q }
    const before = kept.filter(t => t.a)
    setTurns(ts => [...ts.slice(-29), turn])
    setText("")
    const finish = (part: Partial<Turn>) => {
      asking.current = false
      setTurns(ts => ts.map(t => (t.id === turn.id ? { ...t, a: "", ...part } : t)))
      speak(count(`${part.a ?? ""} ${(part.steps ?? []).join(" ")}`), part.pose)
    }
    // He looks up for a moment, also when he knows it right away
    feel("think")
    const pause = new Promise(r => setTimeout(r, 420))
    if (id) { await pause; return finish(fromTopic(id)) }

    const hello = smallTalk(q, first)
    if (hello) { await pause; return finish({ a: hello, next: before.length ? undefined : startersFor(window.location.pathname).slice(0, 3), pose: /joke|ladder/i.test(q + hello) ? "happy" : "talk" }) }

    const found = findTopics(q)
    if (isSure(found[0], q, ai && navigator.onLine)) { await pause; return finish(fromTopic(found[0].topic.id)) }

    const near = found.slice(0, 3).map(m => m.topic.id)
    let why = navigator.onLine ? "none" : "offline"
    if (ai && navigator.onLine) {
      try {
        const res = await fetch("/api/ai/ask", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question: q.slice(0, 400), history: before.slice(-2).map(t => ({ q: t.q.slice(0, 400), a: (t.a ?? "").slice(0, 600) })) }),
          signal: AbortSignal.timeout(28_000),
        })
        const data = await res.json()
        if (res.ok && data.text) {
          const t = data.go ? topic(data.go) : undefined
          return finish({ a: data.text, go: t?.go, next: t?.next?.slice(0, 2), ai: true })
        }
        why = data.error
      } catch { why = "busy" }
    } else await pause

    // No answer from there: what he knows himself, if it is close
    if (found[0] && !found[0].weak && found[0].covers >= 0.3) return finish(fromTopic(found[0].topic.id))
    finish({
      a: why === "day" ? "You've asked me a lot today, and I need a rest from the hard ones until tomorrow. About Trackr itself I can still answer."
        : why === "minute" ? "That was quick! Give me a minute, then ask me that again."
        : why === "used-up" ? "Everyone together has worn me out for now, so the hard ones have to wait a few hours. About Trackr itself I can still answer."
        : why === "busy" ? "I can't think that one through right now. Try again in a minute, or ask me something about Trackr."
        : why === "offline" ? "You're offline, so I only have what I know by heart. That one isn't in there."
        : "I don't know that one. If it's about Trackr, the creator does.",
      go: why === "none" ? [{ label: "Write to the creator", run: "contact" }] : undefined,
      next: near.length ? near : startersFor(window.location.pathname).slice(0, 3),
      pose: "shrug",
    })
  }, [ai, first, feel, fromTopic, speak])

  // Asked from somewhere else in the app
  const answered = useRef(0)
  useEffect(() => {
    if (!open || !asked || asked.n === answered.current) return
    const t = topic(asked.id)
    answered.current = asked.n
    if (t) void ask(t.q, t.id)
  }, [open, asked, ask])

  // Pull the sheet down by its head to close it
  const drag = useRef<{ y: number; t: number } | null>(null)
  const pull = {
    onPointerDown: (e: React.PointerEvent) => {
      if (!phone || e.pointerType === "mouse" || (e.target as Element).closest("button")) return
      drag.current = { y: e.clientY, t: performance.now() }
      e.currentTarget.setPointerCapture(e.pointerId)
      if (panel.current) panel.current.style.transition = "none"
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (drag.current && panel.current) panel.current.style.transform = `translate3d(0,${Math.max(0, e.clientY - drag.current.y) / pageZoom()}px,0)`
    },
    onPointerUp: (e: React.PointerEvent) => {
      const d = drag.current
      drag.current = null
      if (!d || !panel.current) return
      panel.current.style.transition = panel.current.style.transform = ""
      const by = e.clientY - d.y
      if (by > 90 || (by > 24 && by / (performance.now() - d.t) > 0.5)) onClose()
    },
  }

  const starters = fits(startersFor(typeof window === "undefined" ? "/" : window.location.pathname))
  const { streak, postedToday, next, left: toGo } = getStreakStatus(mine)
  const about = !streak ? "Your streak starts with your next post." : next && toGo > 0 ? `You're ${plural(toGo)} away from your ${next.name}.` : `Day ${streak}. You have every tick there is.`
  const ready = !!text.trim() && !thinking

  return createPortal(
    <div className="jm-chat" data-state={shown ? "open" : "closed"} data-wide={phone ? undefined : ""} inert={!open}>
      {phone && <div className="jm-shade fixed inset-0 z-[120] bg-black/45 dark:bg-[#5b7083]/35" onClick={onClose} aria-hidden="true" />}
      <div ref={area} className={phone ? "pointer-events-none fixed inset-x-0 top-0 z-[121] h-[100dvh]" : "fixed bottom-4 z-[90] h-[min(640px,calc(100dvh-2rem))] w-[392px]"} style={phone ? undefined : { left }}>
        <section
          ref={panel}
          role="dialog"
          aria-modal={phone || undefined}
          aria-label="Ask Tracky"
          className={`jm-panel pointer-events-auto flex flex-col overflow-hidden bg-white dark:bg-black ${phone ? "absolute inset-x-0 bottom-0 top-[max(2.5rem,calc(env(safe-area-inset-top,0px)+0.75rem))] rounded-t-[26px]" : "h-full rounded-[26px] shadow-[0_18px_50px_-12px_rgba(15,20,25,0.35)] ring-1 ring-[#eff3f4] dark:ring-[#2f3336]"}`}
        >
          <header {...pull} className={`relative flex shrink-0 items-center gap-1 pl-5 pr-2.5 ${phone ? "h-[60px] touch-none pt-1.5" : "h-[56px]"}`}>
            {phone && <span aria-hidden="true" className="absolute left-1/2 top-2 -ml-5 h-1 w-10 rounded-full bg-[#cfd9de] dark:bg-[#333639]" />}
            <h2 className={`flex-1 text-[19px] font-extrabold tracking-[-0.02em] ${INK}`}>Tracky</h2>
            {turns.length > 0 && !thinking && (
              <button type="button" data-offline-ok onClick={() => { setTurns([]); feel("wave", 1800) }} aria-label="Start over" title="Start over" className={`grid h-10 w-10 cursor-pointer place-items-center rounded-full ${MUTED} hover:bg-black/[0.05] active:bg-black/[0.08] dark:hover:bg-white/[0.08]`}><RotateCcw className="h-[18px] w-[18px]" /></button>
            )}
            <button type="button" data-offline-ok onClick={onClose} aria-label="Close" className={`grid h-10 w-10 cursor-pointer place-items-center rounded-full ${INK} hover:bg-black/[0.05] active:bg-black/[0.08] dark:hover:bg-white/[0.08]`}><X className="h-5 w-5" /></button>
          </header>

          {/* He looks down at what is being typed */}
          <div ref={list} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5" aria-live="polite" style={{ "--lx": text ? 0.5 : 0, "--ly": text ? 1 : 0 } as React.CSSProperties}>
            {!turns.length ? (
              <div className="flex min-h-full flex-col">
                {/* He stands on a small hill, next to what he says */}
                <div className="relative -mx-5 mb-5 flex h-[172px] shrink-0 items-end overflow-hidden pl-6 pr-5">
                  <span aria-hidden="true" className="absolute -left-[12%] bottom-0 h-[62px] w-[124%] rounded-[50%_50%_0_0/100%_100%_0_0] bg-violet-600/[0.09] dark:bg-violet-400/[0.16]" />
                  <button type="button" data-offline-ok onClick={() => feel("happy", 1500)} aria-label="Tickle Tracky" className="relative mb-3 w-[122px] shrink-0 cursor-pointer outline-none"><Tracky pose={pose} className="block w-full" /></button>
                  <div className="jm-rise relative mb-[70px] ml-4 min-w-0">
                    <p className={`text-[24px] leading-[27px] font-extrabold tracking-[-0.025em] ${INK}`}>Hi{first ? ` ${first}` : ""},<br />I&apos;m Tracky.</p>
                  </div>
                </div>
                <p className={`text-[16px] leading-[23px] ${INK}`}>I know every corner of Trackr{ai ? ", and I'm not bad at studies either" : ""}. {about}{streak && !postedToday ? " Today's post is still open." : ""}</p>
                <div className="mt-4 -mx-2">
                  {starters.map(id => (
                    <button key={id} type="button" data-offline-ok onClick={() => void ask(topic(id)!.q, id)} className={`group flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-2xl px-2 py-2 text-left text-[16px] leading-[21px] font-semibold ${INK} hover:bg-violet-600/[0.06] active:bg-violet-600/[0.1] dark:hover:bg-violet-400/[0.12]`}>
                      <span className="flex-1">{topic(id)!.q}</span>
                      <ArrowRight className="h-[18px] w-[18px] shrink-0 text-violet-600 dark:text-violet-400 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </div>
            ) : turns.map(t => {
              const now = t === last
              const start = t.a ? count(t.a) : 0
              return (
                <div key={t.id} data-turn="" className="pt-3">
                  <div className="flex justify-end"><p className={`${now ? "jm-rise" : ""} max-w-[84%] rounded-[20px] rounded-br-[6px] bg-violet-600 px-4 py-2.5 text-[16px] leading-[22px] text-white [overflow-wrap:anywhere]`}>{t.q}</p></div>
                  <div className={`relative ${now ? "mt-[58px]" : "mt-3"}`}>
                    {/* He sits on his newest answer */}
                    {now && <span aria-hidden="true" data-pose={pose} className="jm-perch jm-perch-back jm-in absolute -top-[46px] left-3 z-0"><TrackyBehind /></span>}
                    <div className={`relative z-10 rounded-[22px] bg-[#f2f1f8] dark:bg-[#1b1a24] px-4 pb-4 pt-[18px] ${now ? "jm-rise" : ""}`}>
                      {t.a === undefined ? (
                        <p className={`text-[16px] leading-[23px] ${MUTED}`}>Let me think…</p>
                      ) : (
                        <>
                          {splitCode(t.a).map((part, n, parts) => {
                            if (n % 2) return <CodeBlock key={n} block={part} />
                            const before = count(parts.slice(0, n).filter((_, k) => k % 2 === 0).join(" "))
                            return part.split("\n").filter(l => l.trim()).map((l, i, all) => {
                              const item = l.match(/^\s*[-•]\s+(.*)/)
                              const from = before + count(all.slice(0, i).join(" "))
                              return item
                                ? <p key={`${n}-${i}`} className={`mt-1.5 flex gap-2.5 text-[16px] leading-[23px] ${INK}`}><span aria-hidden="true" className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-violet-500" /><span className="min-w-0 [overflow-wrap:anywhere]"><Line text={item[1]} from={from} live={now} /></span></p>
                                : <p key={`${n}-${i}`} className={`${n || i ? "mt-2" : ""} text-[16px] leading-[23px] [overflow-wrap:anywhere] ${INK}`}><Line text={l} from={from} live={now} /></p>
                            })
                          })}
                          {t.steps && (
                            <ul className="mt-2 space-y-1.5">
                              {t.steps.map((s, i) => <li key={s} className={`flex gap-2.5 text-[16px] leading-[23px] ${INK} ${now ? "jm-rise" : ""}`} style={{ animationDelay: `${start * WORD_MS + i * 90}ms` }}><span aria-hidden="true" className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-violet-500" />{s}</li>)}
                            </ul>
                          )}
                          {t.ticks && <div className={now ? "jm-rise" : ""} style={{ animationDelay: `${start * WORD_MS}ms` }}><TickRow me={mine} /></div>}
                          {!!t.go?.length && (
                            <div className={`mt-3.5 flex flex-wrap gap-2 ${now ? "jm-rise" : ""}`} style={{ animationDelay: `${start * WORD_MS + 80}ms` }}>
                              {t.go.map((g, i) => (
                                <button key={g.label} type="button" onClick={() => onRun(g)} className={`inline-flex min-h-10 cursor-pointer items-center rounded-full px-4 text-[15px] font-bold transition-transform active:scale-[0.97] ${i ? `bg-white dark:bg-black ${INK}` : "bg-violet-600 text-white hover:bg-violet-700"}`}>{g.label}</button>
                              ))}
                            </div>
                          )}
                          {t.ai && <p className={`mt-3 text-[13px] leading-[17px] ${MUTED}`}>Written by AI, so check what matters.</p>}
                        </>
                      )}
                    </div>
                    {now && <span aria-hidden="true" data-pose={pose} className="jm-perch jm-perch-front jm-in absolute -top-[46px] left-3 z-20"><TrackyFront /></span>}
                  </div>
                  {now && t.a !== undefined && !!fits(t.next).length && (
                    <div className="jm-rise mt-3 flex flex-wrap gap-2" style={{ animationDelay: `${start * WORD_MS + 220}ms` }}>
                      {fits(t.next).map(id => <button key={id} type="button" data-offline-ok onClick={() => void ask(topic(id)!.q, id)} className="min-h-10 cursor-pointer rounded-[20px] border border-violet-600/30 px-3.5 py-1.5 text-left text-[15px] leading-[20px] font-semibold text-violet-700 hover:bg-violet-600/[0.07] active:bg-violet-600/[0.12] dark:border-violet-400/40 dark:text-violet-300">{topic(id)!.q}</button>)}
                    </div>
                  )}
                </div>
              )
            })}
            {/* Room to bring the newest question to the top */}
            {turns.length > 1 && <div aria-hidden="true" className="h-[24vh]" />}
          </div>

          <form className="shrink-0 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] pt-2" onSubmit={e => { e.preventDefault(); void ask(text) }}>
            <div className="flex items-end gap-1 rounded-[26px] bg-[#eff3f4] dark:bg-[#202327] p-1.5 pl-4">
              <textarea
                ref={input}
                rows={1}
                value={text}
                maxLength={400}
                enterKeyHint="send"
                aria-label="Ask Tracky"
                placeholder={ai ? "Ask me anything" : "Ask about Trackr"}
                onChange={e => setText(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void ask(text) } }}
                className={`no-scrollbar min-w-0 flex-1 resize-none self-center bg-transparent py-2 text-[16px] leading-[22px] outline-none caret-violet-600 placeholder:text-[#536471] dark:placeholder:text-[#8b98a5] ${INK}`}
              />
              <button type="submit" data-offline-ok disabled={!ready} onMouseDown={e => e.preventDefault()} aria-label="Ask" className={`grid h-10 w-10 shrink-0 place-items-center rounded-full transition-[background-color,color,transform] active:scale-90 ${ready ? "cursor-pointer bg-violet-600 text-white hover:bg-violet-700" : "text-[#8b98a5]"}`}>
                <ArrowUp className="h-[21px] w-[21px]" strokeWidth={2.4} aria-hidden="true" />
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>,
    document.body
  )
}
