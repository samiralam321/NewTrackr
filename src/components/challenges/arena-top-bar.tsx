"use client"

import { stillAvatar } from "@/lib/still-avatar"
import { StreakFlame } from "@/components/ui/streak-flame"
import React, { useState } from "react"
import { Search, Shield, Calendar } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { PhoneMenuButton } from "@/components/layout/viewer-context"

interface ArenaTopBarProps {
  streak?: number
  rank?: string | number
  solvedCount?: number
  userAvatar?: string | null
  userName?: string | null
}

export function ArenaTopBar({
  streak = 3,
  rank = "Silver",
  solvedCount = 12,
  userAvatar,
  userName = "User"
}: ArenaTopBarProps) {
  const [searchQuery, setSearchQuery] = useState("")
  const router = useRouter()

  return (
    <div className="w-full flex flex-col md:flex-row items-center justify-between gap-2.5 md:gap-4 mb-3 md:mb-7">
      {/* Phone: avatar menu and page title, like the other tabs */}
      <div className="md:hidden w-full flex items-center gap-3">
        <PhoneMenuButton />
        <h1 className="text-[20px] font-extrabold tracking-[-0.01em] text-[#17152F]">Daily Arena</h1>
      </div>

      {/* Left: Search (hands off to Explore, which searches students, colleges and posts) */}
      <form
        role="search"
        className="hidden md:block w-full md:w-auto md:min-w-[360px] lg:min-w-[390px]"
        onSubmit={(e) => {
          e.preventDefault()
          const q = searchQuery.trim()
          router.push(q ? `/explore?q=${encodeURIComponent(q.slice(0, 80))}` : '/explore')
        }}
      >
        <div className="w-full bg-white border border-[#EBE6F7] rounded-2xl px-4 py-2.5 flex items-center gap-3 shadow-xs shadow-purple-900/5 transition-all focus-within:border-[#7628F5] focus-within:ring-2 focus-within:ring-purple-100">
          <Search className="w-4 h-4 text-gray-400 shrink-0" />
          <input
            type="text"
            inputMode="search"
            enterKeyHint="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search students, topics or posts"
            aria-label="Search students, topics or posts"
            className="w-full bg-transparent text-[13.5px] text-[#17152F] placeholder:text-gray-400 font-normal outline-none"
          />
        </div>
      </form>

      {/* Right: Quick Stats Pills & Profile Avatar */}
      <div className="flex items-center gap-2 sm:gap-3 justify-start md:justify-end w-full md:w-auto shrink-0 overflow-x-auto no-scrollbar [&>div]:shrink-0 [&>div]:whitespace-nowrap max-md:[&>div]:px-2.5 max-md:[&>div]:py-1.5 max-md:[&>div]:rounded-xl">
        {/* Streak Pill */}
        <div className="bg-white border border-[#EBE6F7] rounded-2xl px-3.5 py-2 flex items-center gap-2 shadow-xs shadow-purple-900/5 select-none hover:border-purple-200 transition-colors">
          <StreakFlame days={streak} className="w-4 h-4" />
          <span className="text-[13px] font-bold text-[#17152F]">
            {streak} {streak === 1 ? 'Day' : 'Days'}
          </span>
        </div>

        {/* Rank Pill */}
        <div className="bg-white border border-[#EBE6F7] rounded-2xl px-3.5 py-2 flex items-center gap-2 shadow-xs shadow-purple-900/5 select-none hover:border-purple-200 transition-colors">
          <Shield className="w-4 h-4 text-[#7628F5] stroke-[2.2] shrink-0" />
          <span className="text-[13px] font-bold text-[#17152F]">
            {rank}
          </span>
        </div>

        {/* Solved Count Pill */}
        <div className="bg-white border border-[#EBE6F7] rounded-2xl px-3.5 py-2 flex items-center gap-2 shadow-xs shadow-purple-900/5 select-none hover:border-purple-200 transition-colors">
          <Calendar className="w-4 h-4 text-[#7628F5] stroke-[2.2] shrink-0" />
          <span className="text-[13px] font-bold text-[#17152F]">
            {solvedCount} Solved
          </span>
        </div>

        {/* Avatar */}
        <Link
          href="/profile"
          aria-label="Your profile"
          className="hidden md:flex items-center pl-1 pr-1 py-1 rounded-full hover:opacity-90 transition-opacity cursor-pointer shrink-0"
        >
          <img
            src={stillAvatar(userAvatar) || `https://ui-avatars.com/api/?name=${encodeURIComponent(userName || "User")}&background=7628F5&color=fff&size=80`}
            alt={userName || "User"}
            className="w-9 h-9 rounded-full object-cover ring-2 ring-purple-100 shadow-xs"
          />
        </Link>
      </div>
    </div>
  )
}
