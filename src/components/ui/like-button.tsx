'use client'

import React, { useState } from 'react'
import { Heart } from 'lucide-react'
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'
import { ActionTooltip } from '@/components/ui/action-tooltip'

interface LikeButtonProps {
  isLiked: boolean
  likesCount: number
  onToggle: (e: React.MouseEvent<HTMLButtonElement>) => void
  disabled?: boolean
  className?: string
}

export function LikeButton({
  isLiked,
  likesCount,
  onToggle,
  disabled = false,
  className = ''
}: LikeButtonProps) {
  const [prevCount, setPrevCount] = useState(likesCount)
  const [direction, setDirection] = useState<number>(1)
  const [hasInteracted, setHasInteracted] = useState(false)
  const [likeAnimCount, setLikeAnimCount] = useState(0)
  const shouldReduceMotion = useReducedMotion()

  // Update roll direction synchronously on prop change so exit/enter match direction immediately
  if (likesCount !== prevCount) {
    setDirection(likesCount > prevCount ? 1 : -1)
    setPrevCount(likesCount)
  }

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation()
    if (disabled) return

    setHasInteracted(true)
    if (!isLiked) {
      setLikeAnimCount((c) => c + 1)
    }
    onToggle(e)
  }

  const shouldAnimateHeart = hasInteracted && isLiked && !shouldReduceMotion

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={disabled}
      aria-pressed={isLiked}
      aria-label={isLiked ? "Unlike" : "Like"}
      className={`flex items-center gap-1.5 text-[14px] font-medium transition-colors duration-150 cursor-pointer group/btn select-none ${
        isLiked
          ? 'text-[#F91880]'
          : 'hover:text-[#F91880] text-[#536471] dark:text-[#71767b]'
      } ${className}`}
    >
      {/* Heart Icon Wrapper with GPU-composited Liquid Elastic Pop */}
      <ActionTooltip label={isLiked ? 'Unlike' : 'Like'} disabled={disabled}>
        <div className="p-2 rounded-full group-hover/btn:bg-[#F91880]/10 transition-colors duration-150">
          <div
            key={shouldAnimateHeart ? `liked-${likeAnimCount}` : 'idle'}
            className={`relative flex items-center justify-center shrink-0 ${
              shouldAnimateHeart ? 'animate-trackr-heart-like' : ''
            }`}
          >
            <Heart
              strokeWidth={2.1}
              className={`w-[19px] h-[19px] ${
                isLiked
                  ? 'fill-[#F91880] text-[#F91880]'
                  : 'fill-transparent text-current'
              }`}
            />
          </div>
        </div>
      </ActionTooltip>

      {/* Vertical Rolling Counter (Zero-Layout-Shift Grid Stack) */}
      <div className="relative overflow-hidden h-[20px] min-w-[14px] inline-grid items-center justify-items-center leading-none">
        <AnimatePresence mode="sync" custom={direction} initial={false}>
          <motion.span
            key={likesCount}
            custom={direction}
            variants={
              shouldReduceMotion
                ? {
                    initial: { opacity: 0 },
                    animate: { opacity: 1 },
                    exit: { opacity: 0 },
                  }
                : {
                    initial: (dir: number) => ({
                      y: dir > 0 ? '100%' : '-100%',
                      opacity: 0,
                    }),
                    animate: {
                      y: '0%',
                      opacity: 1,
                    },
                    exit: (dir: number) => ({
                      y: dir > 0 ? '-100%' : '100%',
                      opacity: 0,
                    }),
                  }
            }
            initial="initial"
            animate="animate"
            exit="exit"
            transition={
              shouldReduceMotion
                ? { duration: 0.12 }
                : {
                    duration: 0.22,
                    ease: [0.22, 1, 0.36, 1],
                  }
            }
            style={{ willChange: 'transform, opacity' }}
            className={`col-start-1 row-start-1 tabular-nums text-[14px] font-medium leading-none block select-none ${
              isLiked ? 'text-[#F91880]' : 'text-inherit'
            }`}
          >
            {likesCount}
          </motion.span>
        </AnimatePresence>
      </div>
    </button>
  )
}
