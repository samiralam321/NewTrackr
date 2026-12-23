"use client"

import { useEffect, useId, useState } from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"

export type MascotMood = "idle" | "focus" | "happy" | "worried" | "cheer" | "sad"

/**
 * The Trackr berry from the logo, drawn as SVG so it can react.
 * Mood drives the eyes, mouth and body motion; blinking is random.
 */
export function ArenaMascot({
  mood = "idle",
  size = 120,
  className = "",
  pulseKey = 0,
  calm = false,
}: {
  mood?: MascotMood
  /** Change this number to replay the "happy" hop */
  pulseKey?: number
  /** Still happy, but no more jumping */
  calm?: boolean
  size?: number
  className?: string
}) {
  const reduce = useReducedMotion()
  const uid = useId().replace(/:/g, "")
  const [blink, setBlink] = useState(false)

  // Natural, irregular blinking
  useEffect(() => {
    if (reduce) return
    let t: ReturnType<typeof setTimeout>
    const loop = () => {
      t = setTimeout(() => {
        setBlink(true)
        setTimeout(() => setBlink(false), 140)
        loop()
      }, 2200 + Math.random() * 2600)
    }
    loop()
    return () => clearTimeout(t)
  }, [reduce])

  const bodyMotion = reduce
    ? {}
    : mood === "cheer" && !calm
      ? { y: [0, -14, 0, -8, 0], rotate: [0, -4, 4, -2, 0], transition: { duration: 1.1, repeat: Infinity, repeatDelay: 0.6, ease: "easeOut" as const } }
      : mood === "happy"
        ? { y: [0, -7, 0], scaleY: [1, 1.04, 1], transition: { duration: 0.45, ease: "easeOut" as const } }
        : mood === "worried"
          ? { x: [0, -1.5, 1.5, -1, 0], transition: { duration: 0.5, repeat: Infinity, repeatDelay: 1.4 } }
          : mood === "sad"
            ? { y: [0, 2, 0], transition: { duration: 3, repeat: Infinity, ease: "easeInOut" as const } }
            : { y: [0, -3, 0], transition: { duration: 3.2, repeat: Infinity, ease: "easeInOut" as const } }

  // Where the pupils look
  const look = mood === "focus" ? { x: 3, y: -2 } : mood === "sad" ? { x: 0, y: 2.5 } : { x: 0, y: 0 }
  const eyesClosedHappy = mood === "cheer"

  return (
    <motion.svg
      viewBox="0 0 120 124"
      width={size}
      height={size * (124 / 120)}
      className={`overflow-visible select-none ${className}`}
      aria-hidden="true"
      key={mood === "happy" ? `happy-${pulseKey}` : "steady"}
      animate={bodyMotion}
    >
      <defs>
        <radialGradient id={`body-${uid}`} cx="38%" cy="30%" r="75%">
          <stop offset="0%" stopColor="#CDB6FF" />
          <stop offset="55%" stopColor="#A47BFA" />
          <stop offset="100%" stopColor="#7C4DEB" />
        </radialGradient>
        <linearGradient id={`leaf-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#A6E57A" />
          <stop offset="100%" stopColor="#5DB24A" />
        </linearGradient>
      </defs>

      {/* ground shadow */}
      <ellipse cx="60" cy="118" rx="30" ry="4" fill="#000" opacity="0.18" />

      {/* sprout */}
      <motion.g
        style={{ transformOrigin: "60px 34px" }}
        animate={reduce ? {} : { rotate: mood === "worried" ? [0, -6, 6, 0] : [0, 4, -3, 0] }}
        transition={{ duration: mood === "worried" ? 0.6 : 4, repeat: Infinity, ease: "easeInOut" }}
      >
        <path d="M60 36 C60 30 60 26 61 22" stroke="#3F8F35" strokeWidth="5" strokeLinecap="round" fill="none" />
        <path d="M60 24 C48 8 30 10 27 18 C25 26 42 32 60 25 Z" fill={`url(#leaf-${uid})`} stroke="#2F7A2A" strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M61 24 C72 7 91 9 94 17 C96 25 79 32 61 25 Z" fill={`url(#leaf-${uid})`} stroke="#2F7A2A" strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M33 19 C42 18 50 20 58 24" stroke="#2F7A2A" strokeWidth="1.4" fill="none" opacity="0.55" />
        <path d="M88 18 C79 17 71 19 63 24" stroke="#2F7A2A" strokeWidth="1.4" fill="none" opacity="0.55" />
      </motion.g>

      {/* body */}
      <ellipse cx="60" cy="74" rx="44" ry="40" fill={`url(#body-${uid})`} stroke="#5531C9" strokeWidth="3.2" />
      <ellipse cx="40" cy="52" rx="12" ry="7" fill="#fff" opacity="0.35" transform="rotate(-25 40 52)" />
      <circle cx="84" cy="56" r="2.6" fill="#fff" opacity="0.4" />

      {/* cheeks */}
      <AnimatePresence>
        {(mood === "happy" || mood === "cheer" || mood === "idle") && (
          <motion.g initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <ellipse cx="34" cy="84" rx="7" ry="4.2" fill="#FF8FB8" opacity="0.55" />
            <ellipse cx="86" cy="84" rx="7" ry="4.2" fill="#FF8FB8" opacity="0.55" />
          </motion.g>
        )}
      </AnimatePresence>

      {/* worried brows */}
      {mood === "worried" && (
        <g stroke="#2A1B4D" strokeWidth="2.6" strokeLinecap="round">
          <path d="M38 60 L50 64" />
          <path d="M82 60 L70 64" />
        </g>
      )}

      {/* eyes */}
      {eyesClosedHappy ? (
        <g stroke="#2A1B4D" strokeWidth="3.4" strokeLinecap="round" fill="none">
          <path d="M37 75 Q44 67 51 75" />
          <path d="M69 75 Q76 67 83 75" />
        </g>
      ) : (
        <motion.g
          animate={{ x: look.x, y: look.y, scaleY: blink ? 0.1 : 1 }}
          transition={{ type: "spring", stiffness: 400, damping: 28 }}
          style={{ transformOrigin: "60px 75px" }}
        >
          <ellipse cx="44" cy="75" rx="7.5" ry={mood === "happy" ? 9 : 8.5} fill="#2A1B4D" />
          <ellipse cx="76" cy="75" rx="7.5" ry={mood === "happy" ? 9 : 8.5} fill="#2A1B4D" />
          <circle cx="46.5" cy="71.5" r="2.6" fill="#fff" />
          <circle cx="78.5" cy="71.5" r="2.6" fill="#fff" />
          <circle cx="42" cy="78.5" r="1.1" fill="#fff" opacity="0.7" />
          <circle cx="74" cy="78.5" r="1.1" fill="#fff" opacity="0.7" />
        </motion.g>
      )}

      {/* mouth */}
      <AnimatePresence mode="wait">
        <motion.g
          key={mood}
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.6 }}
          transition={{ duration: 0.18 }}
          style={{ transformOrigin: "60px 92px" }}
        >
          {mood === "cheer" || mood === "happy" ? (
            <path d="M48 88 Q60 104 72 88 Z" fill="#2A1B4D" stroke="#2A1B4D" strokeWidth="2.4" strokeLinejoin="round" />
          ) : mood === "worried" ? (
            <path d="M50 94 Q55 90 60 94 Q65 98 70 94" stroke="#2A1B4D" strokeWidth="2.8" strokeLinecap="round" fill="none" />
          ) : mood === "sad" ? (
            <path d="M51 96 Q60 89 69 96" stroke="#2A1B4D" strokeWidth="3" strokeLinecap="round" fill="none" />
          ) : mood === "focus" ? (
            <ellipse cx="62" cy="93" rx="3.6" ry="3" fill="#2A1B4D" />
          ) : (
            <path d="M51 90 Q60 99 69 90" stroke="#2A1B4D" strokeWidth="3" strokeLinecap="round" fill="none" />
          )}
        </motion.g>
      </AnimatePresence>
    </motion.svg>
  )
}

/** Small speech bubble that sits next to the mascot */
export function MascotBubble({ children, side = "left" }: { children: React.ReactNode; side?: "left" | "bottom" }) {
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={String(children)}
        initial={{ opacity: 0, y: 6, scale: 0.96, filter: "blur(4px)" }}
        animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
        exit={{ opacity: 0, y: -4, filter: "blur(4px)" }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        className={`arena-bubble relative max-w-[220px] rounded-2xl bg-white px-3.5 py-2 text-[13px] font-semibold leading-snug text-[#1E1640] shadow-[0_8px_24px_-8px_rgba(17,10,40,0.45)] ${side === "left" ? "rounded-bl-md" : "rounded-tl-md"}`}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  )
}
