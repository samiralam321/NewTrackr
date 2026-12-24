'use client'

/** Someone's first post in the feed: a line above it, and an easy way for others to welcome them */

import { Hand, Sprout } from "lucide-react"
import { openComments } from "@/lib/comments"
import { canGreet, greeting, isFirstPost } from "@/lib/first-post"
import type { Post } from "@/lib/supabase/types"

export function FirstPostLine({ post, className = "" }: { post: Pick<Post, "tags">; className?: string }) {
  if (!isFirstPost(post)) return null
  return (
    <p className={`flex items-center gap-2 text-[13px] leading-4 font-bold text-violet-700 dark:text-violet-400 ${className}`}>
      <Sprout className="w-4 h-4 shrink-0" strokeWidth={2.4} aria-hidden="true" />First post
    </p>
  )
}

export function SayHi({ post, uid }: { post: Post; uid: string | null }) {
  if (!canGreet(post, uid)) return null
  const words = post.profiles?.full_name?.trim().split(/\s+/) ?? []
  const name = (words[0]?.length ?? 0) < 3 ? words.slice(0, 2).join(" ") : words[0]
  return (
    <button type="button" onClick={() => openComments(post, { write: true, say: greeting(name, `${uid}${post.id}`) })}
      className="mt-2.5 mb-1 h-9 max-w-full px-3.5 inline-flex items-center gap-1.5 rounded-full bg-violet-600/10 dark:bg-violet-400/15 text-[14px] font-bold text-violet-700 dark:text-violet-300 cursor-pointer hover:bg-violet-600/[0.16] dark:hover:bg-violet-400/25 active:scale-[0.97] transition-[scale,background-color] outline-none focus-visible:ring-2 focus-visible:ring-violet-500">
      <Hand className="w-4 h-4 shrink-0" strokeWidth={2.4} aria-hidden="true" /><span className="truncate">Say hi{name ? ` to ${name}` : ""}</span>
    </button>
  )
}
