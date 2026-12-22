'use client'

import { useEffect, useState } from "react"
import { BottomSheet } from "@/components/ui/smooth-sheet"
import { hiddenList, onHiddenUsers, showUser, syncHiddenUsers } from "@/lib/post-actions"
import { stillAvatar } from "@/lib/still-avatar"
import { createClient } from "@/lib/supabase/client"
import type { Profile } from "@/lib/supabase/types"
import { getUserHandle } from "@/lib/utils/user"

type Person = Pick<Profile, "id" | "full_name" | "avatar_url"> & { username: string | null }

/** Mounted once in the app layout: brings mutes and blocks from the account, and shows the list of them */
export function HiddenPeople({ uid }: { uid?: string }) {
  const [open, setOpen] = useState(false)
  const [list, setList] = useState<{ id: string; kind: "muted" | "blocked" }[]>([])
  const [people, setPeople] = useState<Record<string, Person>>({})

  useEffect(() => { if (uid) void syncHiddenUsers(uid) }, [uid])

  useEffect(() => {
    if (!uid) return
    const load = () => setList(hiddenList(uid))
    const show = () => { load(); setOpen(true) }
    window.addEventListener("trackr:hidden-people", show)
    const stop = onHiddenUsers(load)
    return () => { window.removeEventListener("trackr:hidden-people", show); stop() }
  }, [uid])

  useEffect(() => {
    const missing = list.map(h => h.id).filter(id => !people[id])
    if (!open || !missing.length) return
    let live = true
    createClient().from("profiles").select("id, full_name, username, avatar_url").in("id", missing).then(({ data }) => {
      if (live && data?.length) setPeople(p => ({ ...p, ...Object.fromEntries((data as Person[]).map(x => [x.id, x])) }))
    })
    return () => { live = false }
  }, [open, list, people])

  return (
    <BottomSheet open={open} onClose={() => setOpen(false)} label="Muted and blocked" zIndex={210} className="md:w-[420px] md:mx-auto md:bottom-[26vh] md:rounded-[20px]">
      <p className="px-5 pt-1.5 pb-1 text-[19px] leading-6 font-extrabold text-[#0f1419] dark:text-[#e7e9ea]">Muted and blocked</p>
      {list.length === 0 && <p className="px-5 pt-1 pb-6 text-[15px] leading-5 text-[#536471] dark:text-[#71767b]">Nobody yet. You can mute or block someone from the ⋮ menu on their post.</p>}
      <ul className="max-h-[50vh] overflow-y-auto overscroll-contain pb-3">
        {list.map(({ id, kind }) => {
          const p = people[id]
          return (
            <li key={id} className="flex items-center gap-3 px-5 py-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- avatars come from several hosts */}
              <img src={stillAvatar(p?.avatar_url) || `https://ui-avatars.com/api/?name=${encodeURIComponent(p?.full_name || "S")}&background=7C3AED&color=fff`} alt="" className="w-10 h-10 rounded-full object-cover shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] leading-5 font-bold text-[#0f1419] dark:text-[#e7e9ea]">{p?.full_name || "Student"}</span>
                <span className="block truncate text-[13px] leading-[18px] text-[#536471] dark:text-[#71767b]">{p ? `${getUserHandle(p)} · ` : ""}{kind === "muted" ? "Muted" : "Blocked"}</span>
              </span>
              <button type="button" onClick={() => uid && showUser(uid, id)} className="shrink-0 h-9 px-4 rounded-full border border-[#cfd9de] dark:border-[#536471] text-[14px] font-bold text-[#0f1419] dark:text-[#e7e9ea] cursor-pointer active:scale-95 transition-transform">
                {kind === "muted" ? "Unmute" : "Unblock"}
              </button>
            </li>
          )
        })}
      </ul>
    </BottomSheet>
  )
}
