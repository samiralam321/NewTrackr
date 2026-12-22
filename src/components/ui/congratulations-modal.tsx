'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { TickTrack } from '@/components/streak/tick-progress'
import { VerifiedBadge } from '@/components/ui/verified-badge'
import { useBackToClose } from '@/lib/overlay-history'
import { TICKS, plural } from '@/lib/utils/streak'

const RAYS = Array.from({ length: 16 }, (_, i) => i)

/** Shown once, at the moment a post completes the days for a tick ('badge-earned', sent by lib/utils/streak) */
export function CongratulationsModal() {
  const [won, setWon] = useState<{ level: number; streak: number } | null>(null)
  const close = useCallback(() => setWon(null), [])
  const still = useReducedMotion()
  const button = useRef<HTMLButtonElement>(null)
  useBackToClose(!!won, close)

  useEffect(() => {
    let timer = 0
    const onEarned = (e: Event) => {
      const d = (e as CustomEvent).detail
      // The composer is still sliding away
      if (d) timer = window.setTimeout(() => setWon(d), 450)
    }
    window.addEventListener('badge-earned', onEarned)
    return () => { clearTimeout(timer); window.removeEventListener('badge-earned', onEarned) }
  }, [])

  useEffect(() => {
    if (!won) return
    button.current?.focus({ preventScroll: true })
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [won, close])

  const tick = TICKS.find(t => t.level === won?.level)
  const next = TICKS.find(t => t.level === (won?.level ?? 0) + 1)

  return (
    <AnimatePresence>
      {won && tick && (
        <motion.div
          key="won"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-[10000] grid place-items-center p-5 bg-black/70"
          onClick={close}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="tick-title"
            initial={still ? false : { scale: 0.92, y: 16 }}
            animate={{ scale: 1, y: 0 }}
            exit={still ? undefined : { scale: 0.96 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            onClick={e => e.stopPropagation()}
            className="w-full max-w-[360px] rounded-[24px] bg-white dark:bg-[#16181c] px-6 pt-9 pb-6 text-center overflow-hidden"
          >
            <div className="relative mx-auto w-24 h-24 grid place-items-center">
              {!still && RAYS.map(i => (
                <span key={i} className="absolute left-1/2 top-1/2" style={{ transform: `rotate(${i * 22.5}deg)` }}>
                  <motion.span
                    className={`absolute -left-[2px] rounded-full w-1 ${i % 2 ? 'h-2.5' : 'h-4'}`}
                    style={{ background: tick.color }}
                    initial={{ y: -34, opacity: 0, scaleY: 0.4 }}
                    animate={{ y: i % 2 ? -72 : -86, opacity: [0, 1, 0], scaleY: 1 }}
                    transition={{ delay: 0.32, duration: 0.75, ease: 'easeOut' }}
                  />
                </span>
              ))}
              <motion.div initial={still ? false : { scale: 0, rotate: -50 }} animate={{ scale: 1, rotate: 0 }} transition={{ delay: 0.12, duration: 0.5, ease: [0.2, 1.2, 0.3, 1] }}>
                <VerifiedBadge level={tick.level} className="[&_svg]:w-24 [&_svg]:h-24" />
              </motion.div>
            </div>
            <h2 id="tick-title" className="mt-6 text-[24px] leading-7 font-extrabold tracking-[-0.01em] text-[#0f1419] dark:text-[#e7e9ea]">You earned the {tick.name}</h2>
            <p className="mt-2 text-[15px] leading-[21px] text-[#536471] dark:text-[#8b98a5]">
              {won.streak} days in a row. It now shows next to your name on every post.
            </p>
            <div className="mt-6 text-left"><TickTrack streak={won.streak} /></div>
            <p className="mt-3 text-[14px] text-[#536471] dark:text-[#8b98a5]">
              {next ? `Next is the ${next.name}, ${plural(next.days - won.streak)} away.` : 'That is the highest tick on Trackr.'}
            </p>
            <button ref={button} type="button" onClick={close} className="mt-5 w-full h-12 rounded-full bg-violet-600 hover:bg-violet-700 text-white text-[16px] font-bold active:scale-[0.98] transition-[background-color,transform] cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-violet-600">
              Keep going
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
