"use client"

import { useState, useEffect, useCallback, useMemo, useRef } from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock3,
  Eye,
  Layers,
  Loader2,
  Play,
  Repeat2,
  ShieldAlert,
  Timer,
  Volume2,
  VolumeX,
} from "lucide-react"
import { playArenaSound, useArenaMute } from "@/lib/arena-sound"
import { ArenaMascot, MascotBubble, type MascotMood } from "./arena-mascot"

type Question = {
  id: string
  topic: string
  difficulty: string
  question: string
  options: string[]
}

const TOTAL_SECONDS = 600
const LETTERS = ["A", "B", "C", "D", "E", "F"]
const EASE_OUT = [0.16, 1, 0.3, 1] as const

function shuffle<T>(items: T[]): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function formatClock(seconds: number) {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${s.toString().padStart(2, "0")}`
}

export function QuizScreen({
  questions,
  challengeDate,
  topBarNode,
}: {
  questions: Question[]
  challengeDate: string
  userId: string
  topBarNode?: React.ReactNode
}) {
  const reduce = useReducedMotion()
  const [isMuted, toggleMute] = useArenaMute()
  const [started, setStarted] = useState(false)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [direction, setDirection] = useState(1)
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, string>>({})
  const [timeLeft, setTimeLeft] = useState(TOTAL_SECONDS)
  const [warning, setWarning] = useState<null | "first" | "final">(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [pulse, setPulse] = useState(0)
  const [recentlyPicked, setRecentlyPicked] = useState(false)
  const [shuffledQuestions, setShuffledQuestions] = useState<Question[]>([])

  // Shuffle on the client only, so server and client markup match
  useEffect(() => {
    if (questions.length === 0) return
    const next = shuffle(questions).map(q => ({ ...q, options: shuffle(q.options) }))
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time client-only shuffle
    setShuffledQuestions(next)
  }, [questions])

  const total = shuffledQuestions.length || questions.length || 5
  const currentQ = shuffledQuestions[currentIndex]
  const answeredCount = Object.keys(selectedAnswers).length
  const unanswered = total - answeredCount
  const topics = useMemo(() => Array.from(new Set(questions.map(q => q.topic))), [questions])

  // ---- Anti-cheat: leaving the tab. The ref always holds the latest submit.
  const submitRef = useRef<() => void>(() => {})
  const warningRef = useRef(0)
  useEffect(() => {
    if (!started || submitting) return
    const onVisibility = () => {
      if (!document.hidden) return
      warningRef.current += 1
      if (warningRef.current >= 2) {
        setWarning("final")
        submitRef.current()
      } else {
        setWarning("first")
      }
    }
    document.addEventListener("visibilitychange", onVisibility)
    return () => document.removeEventListener("visibilitychange", onVisibility)
  }, [started, submitting])

  // ---- Timer
  useEffect(() => {
    if (!started || submitting) return
    if (timeLeft <= 0) {
      submitRef.current()
      return
    }
    const t = setTimeout(() => setTimeLeft(prev => prev - 1), 1000)
    return () => clearTimeout(t)
  }, [started, timeLeft, submitting])

  // While the quiz is running it owns the whole phone screen: the bottom tab bar steps aside
  useEffect(() => {
    if (!started) return
    const root = document.documentElement
    root.classList.add("arena-live")
    return () => root.classList.remove("arena-live")
  }, [started])

  // Clock ticks through the last 10 seconds
  useEffect(() => {
    if (started && !submitting && timeLeft > 0 && timeLeft <= 10) playArenaSound("tick")
  }, [started, submitting, timeLeft])

  const handleStart = () => {
    playArenaSound("start")
    setStarted(true)
    fetch("/api/challenges/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ challengeDate }),
    }).catch(() => {})
  }

  const goTo = useCallback((index: number) => {
    setConfirmOpen(false)
    setCurrentIndex(prev => {
      const next = Math.max(0, Math.min(total - 1, index))
      if (next !== prev) playArenaSound("move")
      setDirection(next >= prev ? 1 : -1)
      return next
    })
  }, [total])

  const select = useCallback((qId: string, option: string) => {
    playArenaSound("select")
    setSelectedAnswers(prev => ({ ...prev, [qId]: option }))
    setPulse(p => p + 1)
    setRecentlyPicked(true)
  }, [])

  useEffect(() => {
    if (!recentlyPicked) return
    const t = setTimeout(() => setRecentlyPicked(false), 1100)
    return () => clearTimeout(t)
  }, [recentlyPicked, pulse])

  const handleSubmit = useCallback(async () => {
    if (submitting) return
    playArenaSound("submit")
    setSubmitting(true)
    setSubmitError(null)
    const timeTaken = Math.min(TOTAL_SECONDS, Math.max(0, TOTAL_SECONDS - timeLeft))
    try {
      const res = await fetch("/api/challenges/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeDate, answers: selectedAnswers, clientTimeTaken: timeTaken }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || "We couldn't submit your answers.")
      }
      // Reload to show the server-graded result (results play their sound once)
      try { sessionStorage.setItem("trackr_arena_just_submitted", "1") } catch {}
      window.location.reload()
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "We couldn't submit your answers.")
      setSubmitting(false)
    }
  }, [selectedAnswers, timeLeft, challengeDate, submitting])

  useEffect(() => {
    submitRef.current = handleSubmit
  }, [handleSubmit])

  const isLast = currentIndex === total - 1
  const requestFinish = useCallback(() => {
    if (unanswered > 0) setConfirmOpen(true)
    else handleSubmit()
  }, [unanswered, handleSubmit])

  // ---- Keyboard: A–D / 1–4 to answer, arrows and Enter to move
  useEffect(() => {
    if (!started || submitting || !currentQ) return
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const key = e.key.toLowerCase()
      const letterIdx = "abcdef".indexOf(key)
      const numIdx = "123456".indexOf(key)
      const idx = letterIdx >= 0 ? letterIdx : numIdx
      if (idx >= 0 && idx < currentQ.options.length) {
        e.preventDefault()
        select(currentQ.id, currentQ.options[idx])
      } else if (key === "arrowright" || key === "enter") {
        e.preventDefault()
        if (isLast) requestFinish()
        else goTo(currentIndex + 1)
      } else if (key === "arrowleft") {
        e.preventDefault()
        goTo(currentIndex - 1)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [started, submitting, currentQ, currentIndex, isLast, goTo, select, requestFinish])

  // ---- Mascot
  const mood: MascotMood = submitting
    ? "focus"
    : timeLeft <= 60
      ? "worried"
      : recentlyPicked
        ? "happy"
        : "focus"

  const picked = currentQ ? selectedAnswers[currentQ.id] : undefined
  const pickedLetter = currentQ && picked ? LETTERS[currentQ.options.indexOf(picked)] : null
  const bubble = submitting
    ? "Scoring your run…"
    : timeLeft <= 60
      ? "Under a minute left!"
      : recentlyPicked && pickedLetter
        ? `Locked in ${pickedLetter}.`
        : isLast && unanswered > 0
          ? `${unanswered} still open. Go back or finish.`
          : isLast
            ? "Last one. Make it count."
            : currentIndex === 0 && answeredCount === 0
              ? "Press A–D to answer."
              : "Read it twice, answer once."

  const timeFraction = timeLeft / TOTAL_SECONDS
  const timeTone = timeLeft <= 60 ? "danger" : timeLeft <= 120 ? "warn" : "ok"

  // ======================= INTRO =======================
  if (!started) {
    const dateLabel = new Date(`${challengeDate}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" })
    return (
      <div className="flex flex-col w-full">
        {topBarNode}

        <section
          aria-labelledby="arena-title"
          className="arena-stage relative overflow-hidden rounded-[24px] md:rounded-[28px] px-4 py-5 sm:px-8 sm:py-8 lg:px-11 lg:py-10"
        >
          <StageBackdrop />
          <div className="relative grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-center">
            <div className="min-w-0">
              {/* Heading with the mascot beside it (phones); large mascot on the right from lg up */}
              <div className="flex items-center gap-3 lg:block">
                <div className="lg:hidden shrink-0 -my-1">
                  <ArenaMascot mood="idle" size={78} className="drop-shadow-[0_12px_22px_rgba(124,58,237,0.5)]" />
                </div>
                <div className="min-w-0">
                  <div className="lg:hidden mb-1.5 inline-block rounded-xl rounded-bl-sm bg-white px-2.5 py-1 text-[12px] font-semibold leading-tight text-[#1E1640] shadow-[0_6px_18px_-8px_rgba(17,10,40,0.5)]">
                    Ready when you are.
                  </div>
                  <p className="text-[12.5px] md:text-[13px] font-medium text-[#B9AEDB] truncate">{dateLabel}</p>
                  <h1 id="arena-title" className="mt-0.5 md:mt-2 text-[30px] sm:text-[44px] lg:text-[52px] font-extrabold leading-[1.02] tracking-[-0.035em] text-white">
                    Daily Arena
                  </h1>
                </div>
              </div>

              <p className="mt-3 max-w-[46ch] text-[14.5px] md:text-[16px] leading-[1.45] md:leading-relaxed text-[#CFC6EA]">
                Five questions, ten minutes, one shot. A fresh set every day, scored on the server the moment you finish.
              </p>

              <ul className="mt-3.5 md:mt-5 flex flex-wrap gap-1.5 md:gap-2" aria-label="Today's topics">
                {topics.map(t => (
                  <li key={t} className="rounded-full border border-white/12 bg-white/[0.06] px-2.5 md:px-3 py-0.5 md:py-1 text-[12px] md:text-[12.5px] font-semibold text-[#E6DEFF]">
                    {t}
                  </li>
                ))}
              </ul>

              {/* Questions · Minutes · Attempt in one strip */}
              <dl className="mt-4 md:mt-6 grid max-w-md grid-cols-3 divide-x divide-white/10 rounded-2xl border border-white/10 bg-white/[0.04]">
                {[
                  { icon: Layers, label: "Questions", value: "5" },
                  { icon: Clock3, label: "Minutes", value: "10" },
                  { icon: Repeat2, label: "Attempt", value: "1" },
                ].map(({ icon: Icon, label, value }) => (
                  <div key={label} className="flex flex-col items-center md:items-start px-2 md:px-4 py-2.5 md:py-3">
                    <dt className="flex items-center gap-1.5 text-[11.5px] md:text-[12px] font-medium text-[#B9AEDB]">
                      <Icon className="h-3.5 w-3.5" /> {label}
                    </dt>
                    <dd className="mt-0.5 md:mt-1 text-[19px] md:text-[22px] font-bold leading-tight tabular-nums text-white">{value}</dd>
                  </div>
                ))}
              </dl>

              <div className="mt-4 md:mt-7 flex flex-col md:flex-row md:items-center gap-2 md:gap-4">
                <motion.button
                  type="button"
                  onClick={handleStart}
                  disabled={questions.length === 0}
                  whileHover={reduce ? undefined : { y: -2 }}
                  whileTap={reduce ? undefined : { scale: 0.97 }}
                  className="group inline-flex h-12 md:h-14 w-full md:w-auto items-center justify-center md:justify-start gap-3 rounded-2xl bg-white pl-6 pr-4 md:pr-5 text-[16px] font-bold text-[#1E1640] shadow-[0_12px_30px_-10px_rgba(167,139,250,0.7)] transition-shadow hover:shadow-[0_18px_40px_-12px_rgba(167,139,250,0.9)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-violet-300/60 disabled:opacity-50 cursor-pointer"
                >
                  Enter the arena
                  <span className="grid h-8 w-8 place-items-center rounded-xl bg-violet-600 text-white transition-transform group-hover:translate-x-0.5">
                    <Play className="h-4 w-4 fill-white" />
                  </span>
                </motion.button>
                <p className="text-center md:text-left text-[12.5px] md:text-[13px] text-[#B9AEDB]">The timer starts when you enter.</p>
              </div>
            </div>

            <div className="relative hidden lg:flex flex-col items-center">
              <div className="mb-3 self-start ml-6">
                <MascotBubble>Ready when you are.</MascotBubble>
              </div>
              <ArenaMascot mood="idle" size={190} className="drop-shadow-[0_24px_40px_rgba(124,58,237,0.45)]" />
            </div>
          </div>

          {/* Sound + scoring rules in one compact bar */}
          <div className="relative mt-4 md:mt-8 flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-3.5 py-3 md:px-5 md:py-4">
            <div className="min-w-0 flex-1 grid gap-1.5 md:gap-x-6 md:gap-y-2 md:grid-cols-3 text-[12.5px] md:text-[13.5px] leading-snug text-[#CFC6EA]">
              <p className="flex gap-2"><Eye className="mt-0.5 h-3.5 w-3.5 md:h-4 md:w-4 shrink-0 text-violet-400" /> Stay on this tab. Leaving twice submits your answers.</p>
              <p className="flex gap-2"><Check className="mt-0.5 h-3.5 w-3.5 md:h-4 md:w-4 shrink-0 text-violet-400" /> Correct +100, wrong −20, skipped 0.</p>
              <p className="flex gap-2"><Timer className="mt-0.5 h-3.5 w-3.5 md:h-4 md:w-4 shrink-0 text-violet-400" /> Every second costs 0.5 points.</p>
            </div>
            <button
              type="button"
              onClick={toggleMute}
              aria-pressed={isMuted}
              data-offline-ok
              className="shrink-0 inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.06] px-3 py-1.5 text-[12.5px] font-semibold text-[#E6DEFF] hover:bg-white/[0.1] active:scale-95 transition cursor-pointer"
            >
              {isMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              {isMuted ? "Sound off" : "Sound on"}
            </button>
          </div>
        </section>
      </div>
    )
  }

  // ======================= QUIZ =======================
  return (
    <section
      aria-label="Daily Arena quiz"
      data-arena-live=""
      className="arena-stage relative mx-auto w-full max-w-5xl overflow-hidden rounded-[28px] max-md:fixed max-md:inset-0 max-md:z-[60] max-md:max-w-none max-md:rounded-none max-md:flex max-md:flex-col max-md:pt-[env(safe-area-inset-top,0px)]"
      onCopy={e => e.preventDefault()}
      style={{ userSelect: "none" }}
    >
      <StageBackdrop />

      {/* Header: progress rail + timer */}
      <div className="relative shrink-0 px-5 pt-5 sm:px-8 sm:pt-7 max-md:px-4 max-md:pt-3">
        <div className="flex items-center gap-4 max-md:gap-3">
          <div className="flex items-center gap-3 lg:hidden">
            <ArenaMascot mood={mood} pulseKey={pulse} size={36} />
          </div>
          <p className="text-[15px] font-semibold text-white">
            Question <span className="tabular-nums">{currentIndex + 1}</span>
            <span className="text-[#8F84B5]"> of {total}</span>
          </p>
          <button
            type="button"
            onClick={toggleMute}
            aria-pressed={isMuted}
            aria-label={isMuted ? "Turn sound on" : "Mute sound"}
            title={isMuted ? "Sound off" : "Sound on"}
            className="ml-auto grid h-9 w-9 place-items-center rounded-full bg-white/[0.07] text-[#CFC6EA] hover:bg-white/[0.12] hover:text-white active:scale-90 transition cursor-pointer"
          >
            {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <div
            role="timer"
            aria-live={timeLeft <= 60 ? "assertive" : "off"}
            aria-label={`${formatClock(timeLeft)} remaining`}
            className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[17px] font-bold tabular-nums transition-colors ${
              timeTone === "danger"
                ? "bg-[#F87171]/15 text-[#FCA5A5]"
                : timeTone === "warn"
                  ? "bg-[#FBBF24]/12 text-[#FCD34D]"
                  : "bg-white/[0.07] text-white"
            }`}
          >
            <motion.span
              animate={timeTone === "danger" && !reduce ? { scale: [1, 1.2, 1] } : { scale: 1 }}
              transition={{ duration: 1, repeat: Infinity }}
              className="inline-flex"
            >
              <Timer className="h-4 w-4" />
            </motion.span>
            {formatClock(timeLeft)}
          </div>
        </div>

        {/* time remaining */}
        <div className="mt-4 max-md:mt-3 h-1 w-full overflow-hidden rounded-full bg-white/[0.08]" aria-hidden="true">
          <div
            className={`h-full rounded-full transition-[width,background-color] duration-1000 ease-linear ${
              timeTone === "danger" ? "bg-[#F87171]" : timeTone === "warn" ? "bg-[#FBBF24]" : "bg-violet-400"
            }`}
            style={{ width: `${timeFraction * 100}%` }}
          />
        </div>

        {/* question rail */}
        <nav aria-label="Questions" className="mt-4 max-md:mt-2 grid gap-2" style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }}>
          {shuffledQuestions.map((q, i) => {
            const done = !!selectedAnswers[q.id]
            const active = i === currentIndex
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => goTo(i)}
                aria-current={active ? "step" : undefined}
                aria-label={`Question ${i + 1}${done ? ", answered" : ""}`}
                className="group relative h-9 max-md:h-7 rounded-xl text-[12px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300 cursor-pointer"
              >
                <span
                  className={`absolute inset-x-0 bottom-0 h-1.5 rounded-full transition-colors ${
                    active ? "bg-white" : done ? "bg-violet-400" : "bg-white/12 group-hover:bg-white/25"
                  }`}
                />
                <span className={`relative ${active ? "text-white" : done ? "text-[#CDBEFF]" : "text-[#8F84B5]"}`}>
                  {done && !active ? <Check className="inline h-3.5 w-3.5" /> : i + 1}
                </span>
              </button>
            )
          })}
        </nav>
      </div>

      {/* Tab-leave warning */}
      <AnimatePresence>
        {warning && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            role="alert"
            className="relative mx-5 mt-4 flex items-start gap-3 rounded-2xl border border-[#FBBF24]/30 bg-[#FBBF24]/10 px-4 py-3 text-[14px] text-[#FDE68A] sm:mx-8"
          >
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
            <p className="flex-1">
              {warning === "first"
                ? "You left the tab. If you leave once more, your answers are submitted automatically."
                : "You left the tab again, so your answers are being submitted."}
            </p>
            {warning === "first" && (
              <button type="button" onClick={() => setWarning(null)} className="text-[13px] font-semibold text-[#FDE68A] underline underline-offset-4 cursor-pointer">
                Got it
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Body */}
      <div className="relative grid gap-6 px-5 pb-6 pt-6 sm:px-8 sm:pb-8 lg:grid-cols-[minmax(0,1fr)_190px] lg:gap-10 max-md:flex-1 max-md:min-h-0 max-md:overflow-y-auto max-md:overscroll-contain max-md:px-4 max-md:pt-4 max-md:pb-4">
        <div className="md:min-h-[420px]">
          <AnimatePresence mode="wait" custom={direction} initial={false}>
            {currentQ && (
              <motion.div
                key={currentQ.id}
                custom={direction}
                initial={reduce ? { opacity: 0 } : { opacity: 0, x: direction * 48, filter: "blur(6px)" }}
                animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, x: direction * -48, filter: "blur(6px)" }}
                transition={{ duration: 0.38, ease: EASE_OUT }}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-white/[0.08] px-2.5 py-1 text-[12px] font-semibold text-[#E6DEFF]">{currentQ.topic}</span>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[12px] font-semibold ${
                      currentQ.difficulty === "Hard" ? "bg-[#FB923C]/15 text-[#FDBA74]" : "bg-[#34D399]/12 text-[#6EE7B7]"
                    }`}
                  >
                    {currentQ.difficulty}
                  </span>
                </div>

                <h2 className="mt-4 max-md:mt-3 max-w-[34ch] text-[20px] sm:text-[27px] font-bold leading-[1.3] tracking-[-0.015em] text-white text-pretty">
                  {currentQ.question}
                </h2>

                <div role="radiogroup" aria-label="Answer options" className="mt-7 max-md:mt-5 grid gap-3 max-md:gap-2.5">
                  {currentQ.options.map((option, idx) => {
                    const isSelected = picked === option
                    return (
                      <motion.button
                        key={option}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => select(currentQ.id, option)}
                        initial={reduce ? false : { opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: reduce ? 0 : 0.06 * idx + 0.1, duration: 0.32, ease: EASE_OUT }}
                        whileTap={reduce ? undefined : { scale: 0.985 }}
                        className={`group flex w-full items-center gap-4 max-md:gap-3 rounded-2xl border px-4 py-3.5 max-md:px-3 max-md:py-2.5 text-left transition-[background-color,border-color,transform] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300 cursor-pointer ${
                          isSelected
                            ? "border-violet-400 bg-violet-600/25"
                            : "border-white/10 bg-white/[0.035] hover:border-white/25 hover:bg-white/[0.07] hover:translate-x-1"
                        }`}
                      >
                        <span
                          className={`grid h-9 w-9 max-md:h-8 max-md:w-8 shrink-0 place-items-center rounded-xl text-[14px] font-bold transition-colors ${
                            isSelected ? "bg-violet-400 text-[#1E1640]" : "bg-white/[0.08] text-[#CFC6EA] group-hover:bg-white/15"
                          }`}
                        >
                          {isSelected ? <Check className="h-4.5 w-4.5" strokeWidth={3} /> : LETTERS[idx]}
                        </span>
                        <span className={`text-[16px] max-md:text-[15px] leading-snug ${isSelected ? "font-semibold text-white" : "text-[#E6DEFF]"}`}>{option}</span>
                      </motion.button>
                    )
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Mascot column (desktop) */}
        <aside className="hidden lg:flex lg:flex-col lg:items-center lg:pt-10" aria-live="polite">
          <div className="mb-3 min-h-[44px]">
            <MascotBubble>{bubble}</MascotBubble>
          </div>
          <ArenaMascot mood={mood} pulseKey={pulse} size={150} className="drop-shadow-[0_20px_32px_rgba(124,58,237,0.45)]" />
          <p className="mt-6 text-center text-[12.5px] leading-relaxed text-[#8F84B5]">
            <span className="tabular-nums text-[#CFC6EA]">{answeredCount}</span> of {total} answered
          </p>
        </aside>
      </div>

      {/* Footer */}
      <div className="relative shrink-0 border-t border-white/10 px-5 py-4 sm:px-8 max-md:px-4 max-md:py-3 max-md:pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]">
        <AnimatePresence>
          {confirmOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-white/12 bg-white/[0.05] p-4 sm:flex-row sm:items-center">
                <p className="flex-1 text-[14px] text-[#E6DEFF]">
                  {unanswered === 1 ? "1 question is" : `${unanswered} questions are`} unanswered and will score 0. Submit anyway?
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const firstOpen = shuffledQuestions.findIndex(q => !selectedAnswers[q.id])
                      goTo(firstOpen >= 0 ? firstOpen : 0)
                    }}
                    className="h-10 rounded-xl px-4 text-[14px] font-semibold text-white hover:bg-white/10 cursor-pointer"
                  >
                    Answer them
                  </button>
                  <button
                    type="button"
                    onClick={handleSubmit}
                    className="h-10 rounded-xl bg-white px-4 text-[14px] font-bold text-[#1E1640] hover:bg-[#EDE7FF] cursor-pointer"
                  >
                    Submit now
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {submitError && (
          <p role="alert" className="mb-3 text-[14px] text-[#FCA5A5]">
            {submitError} Your answers are still here. Try again.
          </p>
        )}

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => goTo(currentIndex - 1)}
            disabled={currentIndex === 0 || submitting}
            className="inline-flex h-12 items-center gap-2 rounded-2xl px-4 text-[15px] font-semibold text-[#CFC6EA] transition-colors hover:bg-white/[0.07] hover:text-white disabled:pointer-events-none disabled:opacity-30 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" /> Back
          </button>

          <p className="mx-auto hidden text-[12.5px] text-[#8F84B5] md:block">
            <kbd className="arena-kbd">A</kbd>–<kbd className="arena-kbd">D</kbd> answer · <kbd className="arena-kbd">Enter</kbd> next
          </p>

          {isLast ? (
            <motion.button
              type="button"
              onClick={requestFinish}
              disabled={submitting}
              whileTap={reduce ? undefined : { scale: 0.97 }}
              className="ml-auto inline-flex h-12 items-center gap-2 rounded-2xl bg-white px-6 text-[15px] font-bold text-[#1E1640] shadow-[0_10px_26px_-10px_rgba(167,139,250,0.8)] transition-colors hover:bg-[#EDE7FF] disabled:opacity-70 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Scoring…
                </>
              ) : (
                <>
                  Finish <Check className="h-4 w-4" strokeWidth={3} />
                </>
              )}
            </motion.button>
          ) : (
            <motion.button
              type="button"
              onClick={() => goTo(currentIndex + 1)}
              disabled={submitting}
              whileTap={reduce ? undefined : { scale: 0.97 }}
              className="ml-auto inline-flex h-12 items-center gap-2 rounded-2xl bg-violet-600 px-6 text-[15px] font-bold text-white transition-colors hover:bg-violet-700 cursor-pointer"
            >
              {picked ? "Next" : "Skip"} <ArrowRight className="h-4 w-4" />
            </motion.button>
          )}
        </div>
      </div>
    </section>
  )
}

/** Soft light pools behind the stage content */
export function StageBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      {/* Big blurs are costly to paint on phones; phones get the same glow as plain gradients */}
      <div className="hidden md:block absolute -top-32 -left-24 h-[420px] w-[420px] rounded-full bg-violet-600/30 blur-[110px]" />
      <div className="hidden md:block absolute -bottom-40 right-0 h-[380px] w-[480px] rounded-full bg-[#4F46E5]/20 blur-[120px]" />
      <div className="md:hidden absolute inset-0 bg-[radial-gradient(circle_at_0%_0%,rgba(124,58,237,0.32),transparent_55%),radial-gradient(circle_at_100%_100%,rgba(79,70,229,0.2),transparent_55%)]" />
      <div
        className="absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage: "radial-gradient(rgba(255,255,255,0.09) 1px, transparent 1px)",
          backgroundSize: "22px 22px",
          maskImage: "radial-gradient(ellipse at 70% 20%, black 20%, transparent 70%)",
          WebkitMaskImage: "radial-gradient(ellipse at 70% 20%, black 20%, transparent 70%)",
        }}
      />
    </div>
  )
}
