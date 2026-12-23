'use client'

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Keyboard, X } from "lucide-react"
import { openMainFeed } from "@/lib/nav/main-feed"
import { inView } from "@/lib/utils/scroll"

const NAV_SHORTCUTS: Record<string, { href: string; label: string }> = {
  h: { href: "/dashboard", label: "Home feed" },
  e: { href: "/explore", label: "Explore" },
  n: { href: "/notifications", label: "Notifications" },
  m: { href: "/messages", label: "Messages" },
  a: { href: "/challenges", label: "Daily Arena" },
  l: { href: "/leaderboard", label: "Leaderboard" },
  b: { href: "/saved", label: "Saved posts" },
  p: { href: "/profile", label: "Your profile" },
}

function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false
  const tag = el.tagName
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable
}

/**
 * Desktop keyboard shortcuts (X/Twitter style):
 *   c        new post
 *   /        focus search
 *   g then h home, e explore, n notifications, m messages, a arena, l leaderboard, b saved, p profile
 *   ?        show this help
 */
export function KeyboardShortcuts() {
  const router = useRouter()
  const [helpOpen, setHelpOpen] = useState(false)
  const pendingG = useRef<number | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return
      if (document.querySelector('[role="dialog"]') && e.key !== "Escape") return
      // A running Arena quiz owns the keyboard (A–D answers, Enter next)
      if (document.querySelector("[data-arena-live]")) return

      if (pendingG.current !== null) {
        window.clearTimeout(pendingG.current)
        pendingG.current = null
        const target = NAV_SHORTCUTS[e.key.toLowerCase()]
        if (target) {
          e.preventDefault()
          if (target.href === "/dashboard") openMainFeed()
          router.push(target.href)
        }
        return
      }

      switch (e.key) {
        case "g":
          pendingG.current = window.setTimeout(() => { pendingG.current = null }, 1200)
          break
        case "c":
          e.preventDefault()
          window.dispatchEvent(new CustomEvent("open-post-modal"))
          break
        case "/": {
          const input = Array.from(document.querySelectorAll<HTMLInputElement>("[data-global-search]")).find(inView)
          if (input && input.offsetParent !== null) {
            e.preventDefault()
            input.focus()
          }
          break
        }
        case "?":
          e.preventDefault()
          setHelpOpen(open => !open)
          break
        case "Escape":
          setHelpOpen(false)
          break
      }
    }
    window.addEventListener("keydown", onKey)
    return () => {
      window.removeEventListener("keydown", onKey)
      if (pendingG.current !== null) window.clearTimeout(pendingG.current)
    }
  }, [router])

  if (!helpOpen) return null

  const rows: Array<[string, string]> = [
    ["c", "New post"],
    ["/", "Search"],
    ...Object.entries(NAV_SHORTCUTS).map(([k, v]) => [`g ${k}`, v.label] as [string, string]),
    ["?", "Show / hide shortcuts"],
  ]

  return (
    <div
      className="fixed inset-0 z-[200] hidden md:flex items-center justify-center bg-black/40 backdrop-blur-[2px] p-4"
      onClick={() => setHelpOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-title"
        className="w-full max-w-md rounded-2xl bg-white dark:bg-[#16181c] border border-gray-100 dark:border-[#2f3336] shadow-2xl p-6"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 id="shortcuts-title" className="flex items-center gap-2 text-lg font-bold text-gray-900 dark:text-white">
            <Keyboard className="w-5 h-5 text-violet-600" /> Keyboard shortcuts
          </h2>
          <button
            onClick={() => setHelpOpen(false)}
            aria-label="Close"
            className="p-1.5 rounded-full text-gray-500 hover:bg-gray-100 dark:hover:bg-[#2f3336] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <ul className="divide-y divide-gray-100 dark:divide-[#2f3336]">
          {rows.map(([keys, label]) => (
            <li key={keys} className="flex items-center justify-between py-2.5 text-sm">
              <span className="text-gray-600 dark:text-gray-300">{label}</span>
              <span className="flex gap-1">
                {keys.split(" ").map(k => (
                  <kbd
                    key={k}
                    className="min-w-6 px-1.5 h-6 inline-flex items-center justify-center rounded-md border border-gray-200 dark:border-[#3a3d42] bg-gray-50 dark:bg-[#202327] font-mono text-xs text-gray-700 dark:text-gray-200"
                  >
                    {k}
                  </kbd>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
