"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { animate, AnimatePresence, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion"
import { Check, ChevronDown, Clock3, Share2, Trophy, X, Zap, Minus, Sparkles, PenLine, Volume2, VolumeX } from "lucide-react"
import { playArenaSound, useArenaMute } from "@/lib/arena-sound"
import { takeArenaDone } from "@/lib/arena-finish"
import { Celebration } from "@/components/challenges/celebration"
import { ArenaMascot, MascotBubble, type MascotMood } from "./arena-mascot"
import { StageBackdrop } from "./quiz-screen"

type AttemptAnswer = { question_id: string; selected_option: string | null; is_correct: boolean }
type Attempt = { score: number; accuracy: number; time_taken: number; answers: AttemptAnswer[]; challenge_date?: string }
type ReviewQuestion = { id: string; question: string; options: string[]; correct_answer?: string; topic?: string; solution?: string | null }

const EASE_OUT = [0.16, 1, 0.3, 1] as const

type Tier = { name: string; tone: { from: string; to: string; ring: string; text: string }; mood: MascotMood; headline: string }

function tierFor(accuracy: number): Tier {
  if (accuracy >= 100) return { name: "Diamond", tone: { from: "#A5F3FC", to: "#22D3EE", ring: "#0E7490", text: "#CFFAFE" }, mood: "cheer", headline: "Flawless run." }
  if (accuracy >= 80) return { name: "Gold", tone: { from: "#FDE68A", to: "#F59E0B", ring: "#92400E", text: "#FEF3C7" }, mood: "cheer", headline: "Sharp work today." }
  if (accuracy >= 60) return { name: "Silver", tone: { from: "#F1F5F9", to: "#94A3B8", ring: "#334155", text: "#F1F5F9" }, mood: "happy", headline: "Solid run." }
  if (accuracy >= 40) return { name: "Bronze", tone: { from: "#FDBA74", to: "#C2410C", ring: "#7C2D12", text: "#FFEDD5" }, mood: "happy", headline: "You got through it." }
  return { name: "No medal", tone: { from: "#C4B5FD", to: "#7C3AED", ring: "#4C1D95", text: "#EDE9FE" }, mood: "sad", headline: "Tough one today." }
}

function formatDuration(seconds: number) {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return m > 0 ? `${m}m ${s}s` : `${s}s`
}

function useCountdownToUtcMidnight() {
  const [left, setLeft] = useState<string>("")
  useEffect(() => {
    const tick = () => {
      const now = new Date()
      const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)
      const diff = Math.max(0, Math.floor((next - now.getTime()) / 1000))
      const h = Math.floor(diff / 3600)
      const m = Math.floor((diff % 3600) / 60)
      const s = diff % 60
      setLeft(`${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`)
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [])
  return left
}

function CountUp({ to, reduce }: { to: number; reduce: boolean }) {
  const mv = useMotionValue(reduce ? to : 0)
  const rounded = useTransform(mv, v => Math.round(v).toString())
  useEffect(() => {
    if (reduce) return
    const controls = animate(mv, to, { duration: 1.4, ease: EASE_OUT, delay: 0.35 })
    return () => controls.stop()
  }, [mv, to, reduce])
  return <motion.span>{rounded}</motion.span>
}

function Medal({ tier, reduce }: { tier: Tier; reduce: boolean }) {
  const id = tier.name.replace(/\s+/g, "-") // "No medal": a space would break url(#...)
  return (
    <motion.div
      initial={reduce ? false : { scale: 0.4, rotate: -20, opacity: 0 }}
      animate={{ scale: 1, rotate: 0, opacity: 1 }}
      transition={{ type: "spring", stiffness: 220, damping: 14, delay: 0.9 }}
      className="relative h-[52px] w-[52px] shrink-0 sm:h-[76px] sm:w-[76px]"
      aria-hidden="true"
    >
      <svg viewBox="0 0 80 80" className="h-full w-full">
        <defs>
          <linearGradient id={`medal-${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={tier.tone.from} />
            <stop offset="100%" stopColor={tier.tone.to} />
          </linearGradient>
          <clipPath id={`medal-clip-${id}`}>
            <circle cx="40" cy="40" r="34" />
          </clipPath>
        </defs>
        <circle cx="40" cy="40" r="36" fill={tier.tone.ring} />
        <circle cx="40" cy="40" r="34" fill={`url(#medal-${id})`} />
        <circle cx="40" cy="40" r="25" fill="none" stroke="#fff" strokeOpacity="0.45" strokeWidth="1.5" strokeDasharray="2 3" />
        <g clipPath={`url(#medal-clip-${id})`}>
          <motion.rect
            x="-40" y="-10" width="22" height="100" fill="#fff" opacity="0.45"
            transform="rotate(25 40 40)"
            initial={{ x: -40 }}
            animate={reduce ? { x: -40 } : { x: [-40, 120] }}
            transition={{ duration: 1.1, delay: 1.3, ease: "easeInOut" }}
          />
        </g>
      </svg>
      <Trophy className="absolute left-1/2 top-1/2 h-5 w-5 sm:h-7 sm:w-7 -translate-x-1/2 -translate-y-1/2" style={{ color: tier.tone.ring }} strokeWidth={2.4} />
    </motion.div>
  )
}

export function ResultScreen({
  attempt,
  questions = [],
  isFirstAttempt = false,
  justFinished = false,
}: {
  attempt: Attempt
  profile?: unknown
  questions?: ReviewQuestion[]
  isFirstAttempt?: boolean
  /** This is the page load right after finishing. Every later visit shows the result as it is, without the show. */
  justFinished?: boolean
}) {
  const [fresh] = useState(justFinished)
  const lessMotion = !!useReducedMotion()
  const [party, setParty] = useState(false)
  const [settled, setSettled] = useState(!justFinished)
  // Left and came back: everything stands still. The pages stay alive in the background, and what has once come in
  // with an animation does so each time its page is shown again, so it is made anew without one.
  const [left, setLeft] = useState(false)
  useEffect(() => {
    const at = performance.now()
    return () => { if (performance.now() - at > 800) { setLeft(true); setParty(false); setSettled(true) } }
  }, [])
  const reduce = lessMotion || !fresh || left
  const countdown = useCountdownToUtcMidnight()
  const [openId, setOpenId] = useState<string | null>(null)
  const [shared, setShared] = useState<"idle" | "copied">("idle")

  const answers = attempt.answers || []
  const correctCount = answers.filter(a => a.is_correct).length
  const skippedCount = answers.filter(a => !a.selected_option).length
  const wrongCount = Math.max(0, answers.length - correctCount - skippedCount)
  const total = answers.length || 5
  const tier = tierFor(Number(attempt.accuracy))
  const speedDemon = attempt.time_taken < 180 && attempt.accuracy >= 60

  const timePenalty = attempt.time_taken * 0.5
  const ordered = questions.length
    ? questions.map(q => ({ q, a: answers.find(x => x.question_id === q.id) }))
    : answers.map(a => ({ q: undefined as ReviewQuestion | undefined, a }))

  const shareText = `I scored ${attempt.score} in today's Trackr Daily Arena: ${correctCount}/${total} correct in ${formatDuration(attempt.time_taken)}.`
  const onShare = async () => {
    const url = typeof window !== "undefined" ? `${window.location.origin}/challenges` : ""
    try {
      if (navigator.share) {
        await navigator.share({ title: "Trackr Daily Arena", text: shareText, url })
        return
      }
      await navigator.clipboard.writeText(`${shareText} ${url}`)
      setShared("copied")
      setTimeout(() => setShared("idle"), 2200)
    } catch {
      /* user closed the share sheet */
    }
  }

  // Right after finishing: a bright arpeggio for a strong run, a gentle chime otherwise
  const [isMuted, toggleMute] = useArenaMute()
  const played = useRef(false)
  useEffect(() => {
    // This runs again whenever you come back to the Arena
    if (played.current || !takeArenaDone() || !fresh) return
    played.current = true
    // First the page itself, then the show
    const show = () => {
      playArenaSound(attempt.accuracy >= 60 ? "win" : "done")
      setParty(attempt.accuracy >= 60)
    }
    setTimeout(() => ("requestIdleCallback" in window ? requestIdleCallback(show, { timeout: 1200 }) : show()), 450)
    setTimeout(() => setSettled(true), 6000)
  }, [attempt.accuracy, fresh])

  // Post the result straight to the feed (opens the composer, pre-filled)
  const isWin = attempt.accuracy >= 60
  const feedText = isWin
    ? `🏆 ${tier.name} run in today's Daily Arena: ${correctCount}/${total} correct in ${formatDuration(attempt.time_taken)}, ${attempt.score} points.${speedDemon ? " ⚡ Speed bonus vibes." : ""} Who's beating this? #DailyArena`
    : `Took on today's Daily Arena: ${correctCount}/${total} correct, ${attempt.score} points. Back tomorrow to beat it 💪 #DailyArena`
  const postToFeed = () => {
    playArenaSound("select")
    window.dispatchEvent(new CustomEvent("trackr:compose", { detail: { text: feedText } }))
  }

  const bubble =
    tier.mood === "sad"
      ? "Every miss is a topic to revisit."
      : tier.name === "Diamond"
        ? "Perfect. Not a single slip."
        : speedDemon
          ? "Fast and accurate!"
          : "Nice. Same time tomorrow?"

  return (
    <div key={left ? "still" : "first"} className="mx-auto w-full max-w-5xl space-y-3 sm:space-y-6">
      {party && <Celebration accuracy={attempt.accuracy} />}

      {/* ---------------- Hero ---------------- */}
      <section aria-labelledby="result-title" className="arena-stage relative overflow-hidden rounded-[24px] p-4 sm:rounded-[28px] sm:px-10 sm:py-10">
        <StageBackdrop />

        {/* Below lg the first column dissolves, so the mascot can stand beside the headline and score */}
        <div className="relative grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 max-lg:grid-rows-[auto_auto_auto_1fr_auto_auto] lg:gap-8 lg:grid-cols-[minmax(0,1fr)_240px] lg:items-center">
          <div className="max-lg:contents">
            <motion.div
              initial={reduce ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: EASE_OUT }}
              className="max-lg:col-span-2 flex flex-wrap items-center gap-1 sm:gap-2"
            >
              <span className="rounded-full px-2 py-[3px] text-[11px] sm:px-3 sm:py-1 sm:text-[12.5px] font-bold" style={{ background: `${tier.tone.to}26`, color: tier.tone.text }}>
                {tier.name}
              </span>
              {isFirstAttempt && (
                <span className="inline-flex items-center gap-1 sm:gap-1.5 rounded-full bg-white/[0.08] px-2 py-[3px] text-[11px] sm:px-3 sm:py-1 sm:text-[12.5px] font-semibold text-[#E6DEFF]">
                  <Sparkles className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-[#FCD34D]" /> First in the arena today
                </span>
              )}
              {speedDemon && (
                <span className="inline-flex items-center gap-1 sm:gap-1.5 rounded-full bg-[#F87171]/15 px-2 py-[3px] text-[11px] sm:px-3 sm:py-1 sm:text-[12.5px] font-semibold text-[#FECACA]">
                  <Zap className="h-3 w-3 sm:h-3.5 sm:w-3.5" /> Speed run
                </span>
              )}
            </motion.div>

            <motion.h1
              id="result-title"
              initial={reduce ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: EASE_OUT, delay: 0.08 }}
              className="max-lg:col-start-1 max-lg:row-start-2 mt-3 sm:mt-4 text-[24px] sm:text-[44px] font-extrabold leading-[1.05] tracking-[-0.035em] text-white text-balance"
            >
              {tier.headline}
            </motion.h1>
            <p className="max-lg:col-start-1 max-lg:row-start-3 mt-1 sm:mt-2 text-[14px] sm:text-[16px] text-[#CFC6EA]">
              {correctCount} of {total} correct in {formatDuration(attempt.time_taken)}.
            </p>

            <div className="max-lg:col-start-1 max-lg:row-start-4 max-lg:self-end mt-3 sm:mt-7 flex items-center gap-3 sm:gap-5">
              <Medal tier={tier} reduce={reduce} />
              <div>
                <p className="text-[12px] leading-4 sm:text-[13px] font-medium text-[#B9AEDB]">Score</p>
                <p className="text-[44px] sm:text-[76px] font-extrabold leading-none tracking-[-0.04em] tabular-nums text-white">
                  <CountUp to={attempt.score} reduce={reduce} />
                </p>
              </div>
            </div>

            {/* How the score was made */}
            <motion.p
              initial={reduce ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 1.6, duration: 0.5 }}
              className="max-lg:col-span-2 mt-3 sm:mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] sm:text-[14px] tabular-nums text-[#B9AEDB]"
            >
              <span className="text-[#6EE7B7]">+{correctCount * 100} correct</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#FCA5A5]">−{wrongCount * 20} wrong</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#FCD34D]">−{timePenalty % 1 === 0 ? timePenalty : timePenalty.toFixed(1)} time</span>
            </motion.p>

            {/* per-question pips */}
            <ol className="max-lg:col-span-2 mt-3 sm:mt-7 grid grid-cols-5 gap-1.5 sm:flex sm:flex-wrap sm:gap-2" aria-label="Your answers">
              {ordered.map(({ q, a }, i) => {
                const state = !a?.selected_option ? "skip" : a.is_correct ? "right" : "wrong"
                return (
                  <motion.li
                    key={q?.id || a?.question_id || i}
                    initial={reduce ? false : { opacity: 0, scale: 0.6 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.5 + i * 0.09, type: "spring", stiffness: 300, damping: 18 }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        const id = q?.id || null
                        setOpenId(id)
                        if (id) document.getElementById(`review-${id}`)?.scrollIntoView({ behavior: lessMotion ? "auto" : "smooth", block: "center" })
                      }}
                      aria-label={`Question ${i + 1}: ${state === "right" ? "correct" : state === "wrong" ? "wrong" : "skipped"}`}
                      className={`flex h-10 w-full items-center justify-center gap-1 sm:h-11 sm:w-auto sm:gap-2 rounded-xl border px-1 sm:px-3 text-[13px] font-semibold transition-colors cursor-pointer ${
                        state === "right"
                          ? "border-[#34D399]/30 bg-[#34D399]/12 text-[#A7F3D0] hover:bg-[#34D399]/20"
                          : state === "wrong"
                            ? "border-[#F87171]/30 bg-[#F87171]/12 text-[#FECACA] hover:bg-[#F87171]/20"
                            : "border-white/12 bg-white/[0.05] text-[#CFC6EA] hover:bg-white/10"
                      }`}
                    >
                      {state === "right" ? <Check className="h-4 w-4" strokeWidth={3} /> : state === "wrong" ? <X className="h-4 w-4" strokeWidth={3} /> : <Minus className="h-4 w-4" />}
                      Q{i + 1}
                    </button>
                  </motion.li>
                )
              })}
            </ol>
          </div>

          <div className="max-lg:col-start-2 max-lg:row-start-2 max-lg:row-span-3 max-lg:w-[116px] max-[340px]:!w-[96px] sm:max-lg:w-[180px] mt-3 lg:mt-0 flex flex-col items-center justify-end max-sm:[&_.arena-bubble]:px-2.5 max-sm:[&_.arena-bubble]:py-1.5 max-sm:[&_.arena-bubble]:text-[11.5px] max-lg:[&_.arena-bubble]:w-fit max-lg:[&_.arena-bubble]:text-balance">
            <div className="mb-2.5 sm:mb-3">
              <MascotBubble>{bubble}</MascotBubble>
            </div>
            <ArenaMascot mood={tier.mood} calm={settled} size={170} className="max-lg:!h-auto max-lg:!w-[118px] max-sm:!w-[76px] drop-shadow-[0_24px_40px_rgba(124,58,237,0.45)]" />
          </div>
        </div>

        <div className="relative mt-4 flex flex-col gap-3 border-t border-white/10 pt-4 sm:mt-9 sm:gap-4 sm:pt-6 sm:flex-row sm:items-center">
          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1fr)_44px] gap-2 sm:flex sm:flex-wrap sm:gap-3">
            <button
              type="button"
              onClick={postToFeed}
              className="col-span-3 inline-flex h-11 sm:h-12 items-center justify-center gap-2 rounded-2xl bg-white px-5 text-[15px] font-bold text-[#1E1640] shadow-[0_12px_30px_-12px_rgba(167,139,250,0.8)] transition-[background-color,transform] hover:bg-[#EDE7FF] active:scale-[0.97] cursor-pointer"
            >
              <PenLine className="h-4 w-4" /> {isWin ? "Post your win" : "Post to feed"}
            </button>
            <Link
              href="/leaderboard"
              className="min-w-0 inline-flex h-12 items-center justify-center gap-2 rounded-2xl border border-white/15 px-3 sm:px-5 text-[15px] font-semibold text-white transition-colors hover:bg-white/[0.08] max-sm:!h-11"
            >
              <Trophy className="h-4 w-4 shrink-0 max-[400px]:hidden" /> Leaderboard
            </Link>
            <button
              type="button"
              onClick={onShare}
              className="min-w-0 inline-flex h-12 items-center justify-center gap-2 rounded-2xl border border-white/15 px-3 sm:px-5 text-[15px] font-semibold text-white transition-colors hover:bg-white/[0.08] cursor-pointer max-sm:!h-11"
            >
              <Share2 className="h-4 w-4" /> {shared === "copied" ? "Copied" : "Share"}
            </button>
            <button
              type="button"
              onClick={toggleMute}
              aria-pressed={isMuted}
              aria-label={isMuted ? "Turn sound on" : "Mute sound"}
              className="grid h-11 w-11 sm:h-12 sm:w-12 place-items-center rounded-2xl border border-white/15 text-[#CFC6EA] transition-colors hover:bg-white/[0.08] cursor-pointer"
            >
              {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>
          <p className="flex items-center gap-1.5 max-sm:justify-center text-[13px] sm:gap-2 sm:text-[14px] text-[#B9AEDB] sm:ml-auto">
            <Clock3 className="h-4 w-4" /> Next arena in <span className="font-semibold tabular-nums text-white">{countdown}</span>
          </p>
        </div>
      </section>

      {/* ---------------- Review ---------------- */}
      {questions.length > 0 && (
        <section aria-labelledby="review-title" className="rounded-[24px] border border-[#ECE6FA] bg-white p-3 sm:p-4 dark:border-[#2D2B3B] dark:bg-[#0B0A10]">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 px-3 pb-3 pt-2">
            <h2 id="review-title" className="text-[18px] font-bold text-[#17152F] dark:text-white">Answers and solutions</h2>
            <p className="text-[13px] text-[#6B6584] dark:text-gray-400 tabular-nums">
              {correctCount} right · {wrongCount} wrong · {skippedCount} skipped
            </p>
          </div>

          <ul className="space-y-2">
            {ordered.map(({ q, a }, i) => {
              if (!q) return null
              const selected = a?.selected_option || null
              const state = !selected ? "skip" : a?.is_correct ? "right" : "wrong"
              const open = openId === q.id
              return (
                <li key={q.id} id={`review-${q.id}`} className="overflow-hidden rounded-2xl border border-[#F0ECFA] dark:border-[#2D2B3B]">
                  <button
                    type="button"
                    onClick={() => setOpenId(open ? null : q.id)}
                    aria-expanded={open}
                    className="flex w-full items-start gap-3 px-4 py-4 text-left transition-colors hover:bg-[#FAF8FF] dark:hover:bg-[#15131F] cursor-pointer"
                  >
                    <span
                      className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg ${
                        state === "right"
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
                          : state === "wrong"
                            ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
                            : "bg-gray-100 text-gray-600 dark:bg-[#2D2B3B] dark:text-gray-300"
                      }`}
                    >
                      {state === "right" ? <Check className="h-4 w-4" strokeWidth={3} /> : state === "wrong" ? <X className="h-4 w-4" strokeWidth={3} /> : <Minus className="h-4 w-4" />}
                    </span>
                    <span className="flex-1">
                      <span className="block text-[15.5px] font-semibold leading-snug text-[#17152F] dark:text-white">
                        <span className="tabular-nums text-[#8B84A8]">{i + 1}.</span> {q.question}
                      </span>
                      {!open && (
                        <span className="mt-1 block text-[13px] text-[#6B6584] dark:text-gray-400">
                          {state === "skip" ? "Skipped" : `Your answer: ${selected}`}
                          {state !== "right" && q.correct_answer ? ` · Correct: ${q.correct_answer}` : ""}
                        </span>
                      )}
                    </span>
                    <ChevronDown className={`mt-1 h-5 w-5 shrink-0 text-[#8B84A8] transition-transform ${open ? "rotate-180" : ""}`} />
                  </button>

                  {q.solution && (
                    <div className="px-4 pb-4 sm:pl-14">
                      <p className="text-[13px] font-semibold text-[#6D28D9] dark:text-[#C4B5FD]">Solution</p>
                      {q.solution.split("\n").map(step => (
                        <p key={step} className="mt-0.5 max-w-[68ch] text-[14.5px] leading-relaxed text-[#3B3656] [overflow-wrap:anywhere] dark:text-gray-300">{step}</p>
                      ))}
                    </div>
                  )}

                  <AnimatePresence initial={false}>
                    {open && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.28, ease: EASE_OUT }}
                      >
                        <div className="grid gap-2 px-4 pb-4 sm:pl-14">
                          {q.options.map(option => {
                            const isCorrect = option === q.correct_answer
                            const isMine = option === selected
                            return (
                              <div
                                key={option}
                                className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-[14.5px] ${
                                  isCorrect
                                    ? "border-emerald-200 bg-emerald-50 font-semibold text-emerald-900 dark:border-emerald-800/40 dark:bg-emerald-900/15 dark:text-emerald-300"
                                    : isMine
                                      ? "border-red-200 bg-red-50 text-red-900 dark:border-red-800/40 dark:bg-red-900/15 dark:text-red-300"
                                      : "border-[#F0ECFA] text-[#4B4563] dark:border-[#2D2B3B] dark:text-gray-400"
                                }`}
                              >
                                <span>{option}</span>
                                <span className="shrink-0 text-[12px] font-semibold">
                                  {isCorrect && isMine ? "Your answer · correct" : isCorrect ? "Correct" : isMine ? "Your answer" : ""}
                                </span>
                              </div>
                            )
                          })}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </div>
  )
}
