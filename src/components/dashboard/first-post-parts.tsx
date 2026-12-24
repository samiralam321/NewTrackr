'use client'

/** Part of someone's first post, under their words: what it is, and an easy way for others to welcome them */

import { Sprout } from "lucide-react"
import { openComments } from "@/lib/comments"
import { canGreet, greeting, isFirstPost } from "@/lib/first-post"
import type { Post } from "@/lib/supabase/types"

export function FirstPostNote({ post, uid, className = "" }: { post: Post; uid: string | null; className?: string }) {
  if (!isFirstPost(post)) return null
  const words = post.profiles?.full_name?.trim().split(/\s+/) ?? []
  const name = (words[0]?.length ?? 0) < 3 ? words.slice(0, 2).join(" ") : words[0]
  const label = <><Sprout className="w-[18px] h-[18px] shrink-0 text-violet-600 dark:text-violet-400" strokeWidth={2.2} aria-hidden="true" /><span className="min-w-0 truncate">{post.user_id === uid ? "Your first post" : name ? `${name}'s first post` : "First post"}</span></>
  if (!canGreet(post, uid)) return <p className={`mt-2 mb-0.5 flex items-center gap-1.5 text-[14px] leading-5 font-medium text-[#536471] dark:text-[#8b98a5] ${className}`}>{label}</p>
  return (
    <div className={`mt-2.5 mb-1.5 flex items-center gap-2 rounded-2xl bg-violet-600/[0.07] dark:bg-violet-400/[0.12] py-2 pl-3 pr-2 text-[14.5px] leading-5 font-semibold text-[#0f1419] dark:text-[#e7e9ea] ${className}`}>
      {label}
      <button type="button" onClick={() => openComments(post, { write: true, say: greeting(name, `${uid}${post.id}`) })}
        className="ml-auto shrink-0 h-9 px-4 rounded-full bg-violet-600 text-white text-[14px] font-bold cursor-pointer hover:bg-violet-700 active:scale-[0.96] transition-[scale,background-color] outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2">Say hi</button>
    </div>
  )
}
