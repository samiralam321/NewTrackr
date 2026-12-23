'use client'

import React, { useState } from 'react'
import { Heart } from 'lucide-react'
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
  // `from`: the number that rolls out of view while the new one rolls in
  const [roll, setRoll] = useState<{ count: number; from: number | null }>({ count: likesCount, from: null })
  const [hasInteracted, setHasInteracted] = useState(false)
  const [likeAnimCount, setLikeAnimCount] = useState(0)

  if (likesCount !== roll.count) setRoll({ count: likesCount, from: roll.count })
  const way = roll.from !== null && likesCount < roll.from ? 'down' : 'up'

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation()
    if (disabled) return

    setHasInteracted(true)
    if (!isLiked) {
      setLikeAnimCount((c) => c + 1)
    }
    onToggle(e)
  }

  const shouldAnimateHeart = hasInteracted && isLiked

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={disabled}
      aria-pressed={isLiked}
      aria-label={isLiked ? "Unlike" : "Like"}
      className={`flex items-center gap-1.5 md:gap-0 text-[14px] font-medium transition-colors duration-150 cursor-pointer group/btn select-none ${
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
      <div className={`${likesCount ? "" : "md:invisible"} relative overflow-hidden h-[20px] min-w-[14px] inline-grid items-center justify-items-center leading-none`}>
        {roll.from !== null && (
          <span key={`out-${roll.from}-${likesCount}`} aria-hidden="true" data-way={way} className={`like-roll-out col-start-1 row-start-1 tabular-nums text-[14px] font-medium leading-none block select-none ${isLiked ? 'text-[#F91880]' : 'text-inherit'}`}>{roll.from}</span>
        )}
        <span key={likesCount} data-way={way} className={`${roll.from !== null ? 'like-roll-in' : ''} col-start-1 row-start-1 tabular-nums text-[14px] font-medium leading-none block select-none ${isLiked ? 'text-[#F91880]' : 'text-inherit'}`}>{likesCount}</span>
      </div>
    </button>
  )
}
