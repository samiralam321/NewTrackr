'use client'

import { smallImage } from "@/lib/small-image"
import { searchText } from "@/lib/utils/search"
import { useState, useEffect, useRef } from "react"
import { Search, X } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"

/** Search for the right column. Theme, notifications and profile live in the side menu. */
export function SearchBar() {
  const router = useRouter()
  const [query, setQuery] = useState("")
  const [searchResults, setSearchResults] = useState<any[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [showDropdown, setShowDropdown] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const supabase = createClient()

  // Live debounced search across profiles and tags
  useEffect(() => {
    if (!query.trim()) {
      setSearchResults([])
      setShowDropdown(false)
      return
    }

    const timer = setTimeout(async () => {
      setIsSearching(true)
      const q = searchText(query)
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, full_name, avatar_url, college')
        .ilike('full_name', `%${q}%`)
        .limit(4)

      setSearchResults(profiles || [])
      setIsSearching(false)
      setShowDropdown(true)
    }, 250)

    return () => clearTimeout(timer)
  }, [query])

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowDropdown(false)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && query.trim()) {
      setShowDropdown(false)
      router.push(`/explore?q=${encodeURIComponent(query.trim())}`)
    }
  }

  return (
    <div className="flex items-center gap-2 w-full relative" ref={dropdownRef}>
      {/* Search Input Box */}
      <div className="relative flex-1">
        <Search className="w-[18px] h-[18px] text-[#536471] dark:text-[#71767b] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => query.trim() && setShowDropdown(true)}
          placeholder="Search"
          aria-label="Search people and posts"
          data-global-search
          className="w-full h-[44px] pl-11 pr-8 text-[15px] font-normal rounded-full bg-[#eff3f4] dark:bg-[#202327] border border-transparent text-[#0f1419] dark:text-[#e7e9ea] placeholder:font-normal placeholder-[#536471] dark:placeholder-[#71767b] focus:bg-white dark:focus:bg-black focus:border-violet-600 focus:outline-none transition-all"
        />
        {query && (
          <button
            onClick={() => { setQuery(""); setShowDropdown(false); }}
            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#536471] dark:text-[#71767b] hover:text-[#0f1419] dark:hover:text-white p-0.5 rounded-full"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        {/* Live Search Results Dropdown */}
        {showDropdown && (
          <div className="absolute top-full left-0 right-0 mt-2 bg-white dark:bg-[#16181c] rounded-2xl border border-[#eff3f4] dark:border-[#2f3336] shadow-xl z-50 overflow-hidden py-1.5 animate-in fade-in duration-150">
            {searchResults.length > 0 ? (
              searchResults.map((user) => (
                <Link
                  key={user.id}
                  href={`/profile/${user.id}`}
                  onClick={() => setShowDropdown(false)}
                  className="flex items-center gap-3 px-4 py-2.5 hover:bg-black/[0.04] dark:hover:bg-white/[0.04] transition-colors"
                >
                  <img
                    src={smallImage(user.avatar_url, 128) || `https://ui-avatars.com/api/?name=${encodeURIComponent(user.full_name || 'User')}&background=7C3AED&color=fff`}
                    alt={user.full_name || "User"}
                    className="w-9 h-9 rounded-full object-cover shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-bold text-[#0f1419] dark:text-[#e7e9ea] truncate">
                      {user.full_name || "Student"}
                    </p>
                    <p className="text-[13px] font-normal text-[#536471] dark:text-[#71767b] truncate">
                      {user.college || "Trackr Student"}
                    </p>
                  </div>
                </Link>
              ))
            ) : (
              <div className="px-4 py-3 text-center text-[14px] font-normal text-[#536471] dark:text-[#71767b]">
                {isSearching ? "Searching..." : `No students found for "${query}"`}
              </div>
            )}
            <Link
              href={`/explore?q=${encodeURIComponent(query.trim())}`}
              onClick={() => setShowDropdown(false)}
              className="block text-center text-[14px] font-semibold text-violet-600 hover:text-violet-700 py-2.5 border-t border-[#eff3f4] dark:border-[#2f3336] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] transition-colors"
            >
              Search all posts for &ldquo;{query}&rdquo; →
            </Link>
          </div>
        )}
      </div>
    </div>
  )
}
