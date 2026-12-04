'use client'

import React, { useRef, useState, useEffect } from 'react'
import { Heart } from 'lucide-react'
import { motion, AnimatePresence, useAnimationControls, useReducedMotion } from 'framer-motion'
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
  const prevIsLikedRef = useRef(isLiked)
  const controls = useAnimationControls()
  const shouldReduceMotion = useReducedMotion()

  // Update roll direction synchronously on prop change so the transition frame uses the right direction
  if (likesCount !== prevCount) {
    setDirection(likesCount > prevCount ? 1 : -1)
    setPrevCount(likesCount)
  }

  // Trigger heart squash-stretch-tilt-bloom on like, and snappy recoil on unlike
  useEffect(() => {
    if (prevIsLikedRef.current === isLiked) return
    prevIsLikedRef.current = isLiked

    if (shouldReduceMotion) {
      controls.set({ scaleX: 1, scaleY: 1, rotate: 0, y: 0 })
      return
    }

    controls.stop()

    if (isLiked) {
      controls.set({ scaleX: 0.16, scaleY: 0.16, rotate: 0, y: 1 })
      void controls.start({
        scaleX: [0.16, 0.82, 1.44, 1.1, 1],
        scaleY: [0.16, 1.52, 1.32, 1.08, 1],
        rotate: [0, -18, 4, -1, 0],
        y: [1, -3.5, -1, 0, 0],
        transition: {
          duration: 0.62,
          times: [0, 0.24, 0.52, 0.78, 1],
          ease: [
            [0.22, 1, 0.36, 1],
            [0.22, 1, 0.36, 1],
            [0.22, 1, 0.36, 1],
            [0.22, 1, 0.36, 1],
          ],
        },
      })
    } else {
      controls.set({ scaleX: 0.86, scaleY: 0.86, rotate: 0, y: 0 })
      void controls.start({
        scaleX: 1,
        scaleY: 1,
        rotate: 0,
        y: 0,
        transition: {
          duration: 0.18,
          ease: [0.23, 1, 0.32, 1],
        },
      })
    }
  }, [isLiked, shouldReduceMotion, controls])

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation()
    if (disabled) return
    onToggle(e)
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={disabled}
      aria-pressed={isLiked}
      className={`flex items-center gap-1.5 text-[14px] font-medium transition-colors cursor-pointer group/btn select-none ${
        isLiked
          ? 'text-[#F91880]'
          : 'hover:text-[#F91880] text-[#536471] dark:text-[#71767b]'
      } ${className}`}
    >
      {/* Heart Icon Wrapper with Elastic Squash-Stretch-Tilt Animation */}
      <ActionTooltip label={isLiked ? 'Unlike' : 'Like'} disabled={disabled}>
        <div className="p-2 rounded-full group-hover/btn:bg-[#F91880]/10 transition-colors">
          <motion.div
            animate={controls}
            initial={false}
            style={{ transformOrigin: '50% 80%' }}
            className="relative flex items-center justify-center shrink-0"
          >
            <Heart
              strokeWidth={2.1}
              className={`w-[19px] h-[19px] transition-colors duration-100 ${
                isLiked
                  ? 'fill-[#F91880] text-[#F91880]'
                  : 'fill-transparent text-current'
              }`}
            />
          </motion.div>
        </div>
      </ActionTooltip>

      {/* Vertical Rolling Counter */}
      <div className="relative overflow-hidden h-[20px] min-w-[14px] inline-flex items-center justify-center leading-none">
        <AnimatePresence mode="popLayout" custom={direction} initial={false}>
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
                    type: 'spring',
                    stiffness: 450,
                    damping: 30,
                    mass: 0.8,
                  }
            }
            style={{ willChange: 'transform, opacity' }}
            className={`tabular-nums text-[14px] font-medium leading-none block select-none ${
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
