'use client'

import { useEffect, useMemo, useRef, useState } from "react"
import { Search, X } from "lucide-react"
import { usePresence } from "@/components/providers/presence-provider"
import { BottomSheet } from "@/components/ui/smooth-sheet"
import { StreakBadge } from "@/components/ui/streak-flame"
import { Bone } from "@/components/ui/timeline-skeleton"
import { VerifiedBadge } from "@/components/ui/verified-badge"
import { layoutWidth } from "@/lib/layout-width"
import { blockedUsers } from "@/lib/post-actions"
import { stillAvatar } from "@/lib/still-avatar"
import { createClient } from "@/lib/supabase/client"
import { getBadgeLevel, liveStreak } from "@/lib/utils/streak"
import { getUserHandle } from "@/lib/utils/user"

export type ChatPerson = {
  id: string
  full_name: string
  avatar_url: string
  username?: string | null
  college?: string
  consistency_score?: number
  last_post_date?: string | null
  badge_level?: number
}

const FIELDS = "id, full_name, username, avatar_url, college, consistency_score, last_post_date"
const picture = (p: ChatPerson) =>
  stillAvatar(p.avatar_url) || `https://ui-avatars.com/api/?name=${encodeURIComponent(p.full_name || "Student")}&background=7C3AED&color=fff&size=96`

/** Letters, digits and what names are written with; anything else would be read as part of the request */
const tidy = (text: string) => text.replace(/^\s*@/, "").replace(/[^\p{L}\p{M}\p{N} ._'-]/gu, " ").replace(/\s+/g, " ").trim()

/** How well someone fits: the start of the name, of the username, of another word, then anywhere */
function rank(p: ChatPerson, q: string): number {
  const name = (p.full_name || "").toLowerCase()
  const user = (p.username || "").toLowerCase()
  if (name.startsWith(q)) return 0
  if (user.startsWith(q)) return 1
  if (name.includes(` ${q}`)) return 2
  if (name.includes(q) || user.includes(q)) return 3
  return (p.college || "").toLowerCase().includes(q) ? 4 : 9
}

/** People the viewer follows, kept so the card is complete at once when it is opened again */
let followed: { viewer: string; people: ChatPerson[] } | null = null

/**
 * "New message": pick who to write to. The people you talk to are one tap away on top, then the ones you follow, then
 * other students. The search finds every student, by name, username or college.
 */
export function NewChatCard({ open, onClose, viewerId, recent, students, onPick }: {
  open: boolean
  onClose: () => void
  viewerId?: string
  /** People with a chat, latest first */
  recent: ChatPerson[]
  students: ChatPerson[]
  onPick: (person: ChatPerson) => void
}) {
  const [text, setText] = useState("")
  const [following, setFollowing] = useState<ChatPerson[]>(() => followed && followed.viewer === viewerId ? followed.people : [])
  const [found, setFound] = useState<{ q: string; people: ChatPerson[]; failed?: boolean } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [marked, setMarked] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const q = tidy(text).toLowerCase()

  // Every visit starts clean. On a computer you can type straight away; on a phone the keyboard waits for a tap.
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) { setText(""); setFound(null); setMarked(0) }
  }
  useEffect(() => {
    if (!open) return
    list.current?.scrollTo(0, 0)
    if (layoutWidth() < 768) return
    const t = setTimeout(() => input.current?.focus({ preventScroll: true }), 60)
    return () => clearTimeout(t)
  }, [open])

  useEffect(() => {
    if (!open || !viewerId) return
    let live = true
    void createClient()
      .from("follows")
      .select(`person:profiles!following_id(${FIELDS})`)
      .eq("follower_id", viewerId)
      .order("created_at", { ascending: false })
      .limit(40)
      .then(({ data }) => {
        if (!live || !data) return
        const people = (data as unknown as { person: ChatPerson | null }[]).flatMap(r => r.person ? [r.person] : [])
        followed = { viewer: viewerId, people }
        setFollowing(people)
      })
    return () => { live = false }
  }, [open, viewerId])

  // Everyone on Trackr, a moment after the last key
  useEffect(() => {
    if (!open || !q) return
    let live = true
    const t = setTimeout(async () => {
      const { data, error } = await createClient()
        .from("profiles")
        .select(FIELDS)
        .or(["full_name", "username", "college"].map(f => `${f}.ilike."%${q}%"`).join(","))
        .order("consistency_score", { ascending: false })
        .limit(40)
      if (live) setFound({ q, people: (data as ChatPerson[] | null) ?? [], failed: !!error })
    }, 180)
    return () => { live = false; clearTimeout(t) }
  }, [q, open, attempt])

  const { strip, groups, rows } = useMemo(() => {
    const seen = new Set<string>([viewerId ?? "", ...(open ? blockedUsers(viewerId ?? "") : [])])
    const fresh = (people: ChatPerson[]) => people.filter(p => p.full_name && !seen.has(p.id) && !!seen.add(p.id))
    if (q) {
      // The ones already here answer at once, the rest join them
      const known = [...recent, ...following, ...students].filter(p => rank(p, q) < 9)
      const people = fresh([...known, ...(found?.people ?? []).filter(p => rank(p, q) < 9)])
        .map((p, i) => ({ p, i, r: rank(p, q) }))
        .sort((a, b) => a.r - b.r || a.i - b.i)
        .map(x => x.p)
      return { strip: [], groups: [{ title: "", people }], rows: people }
    }
    // One or two faces would look lost in a row of their own: they are listed like everyone else
    const latest = fresh(recent.slice(0, 12))
    const strip = latest.length > 2 ? latest : []
    const groups = [
      { title: "Recent", people: strip.length ? [] : latest },
      { title: "People you follow", people: fresh(following) },
      { title: following.length ? "More students" : "Students on Trackr", people: fresh([...students, ...recent]) },
    ].filter(g => g.people.length)
    return { strip, groups, rows: groups.flatMap(g => g.people) }
  }, [q, open, viewerId, recent, following, students, found])

  // The ones in sight. The chat list behind the card already watches the same recent people
  const online = usePresence(open ? [...strip.slice(0, 10), ...rows.slice(0, 8)].map(p => p.id) : [])
  const searching = !!q && found?.q !== q
  const at = Math.min(marked, rows.length - 1)

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault()
      const next = Math.max(0, Math.min(rows.length - 1, at + (e.key === "ArrowDown" ? 1 : -1)))
      setMarked(next)
      list.current?.querySelector(`[data-person="${rows[next]?.id}"]`)?.scrollIntoView({ block: "nearest" })
    } else if (e.key === "Enter" && !e.nativeEvent.isComposing && q && rows[at]) {
      e.preventDefault()
      onPick(rows[at])
    }
  }

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      label="New message"
      zIndex={210}
      className="sheet-card h-[88dvh] flex flex-col md:h-[min(76vh,680px)] md:w-[520px] md:mx-auto md:bottom-auto md:top-[11vh] md:rounded-[20px]"
    >
      <div className="shrink-0 px-4 pb-3 pt-1 md:pt-3.5">
        <div className="flex items-center gap-3">
          <h2 className="min-w-0 flex-1 text-[20px] font-extrabold leading-8 tracking-[-0.01em] text-[#0f1419] dark:text-[#e7e9ea]">New message</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="hidden md:grid -mr-1.5 h-9 w-9 place-items-center rounded-full text-[#0f1419] dark:text-[#e7e9ea] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="relative mt-2.5">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#536471] dark:text-[#71767b]" aria-hidden="true" />
          <input
            ref={input}
            type="text"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            maxLength={60}
            value={text}
            onChange={e => { setText(e.target.value); setMarked(0); list.current?.scrollTo(0, 0) }}
            onKeyDown={onKeyDown}
            placeholder="Search name, username or college"
            aria-label="Search students"
            className="h-12 w-full rounded-full border border-transparent bg-[#eff3f4] pl-11 pr-11 text-[16px] text-[#0f1419] caret-violet-600 outline-none transition-colors placeholder:text-[#536471] focus:border-violet-600 focus:bg-white dark:bg-[#202327] dark:text-[#e7e9ea] dark:placeholder:text-[#8b98a5] dark:focus:border-violet-500 dark:focus:bg-black"
          />
          {text && (
            <button
              type="button"
              onClick={() => { setText(""); setMarked(0); input.current?.focus() }}
              aria-label="Clear search"
              className="absolute right-1.5 top-1/2 grid h-9 w-9 -translate-y-1/2 cursor-pointer place-items-center"
            >
              <span className="grid h-5 w-5 place-items-center rounded-full bg-[#536471] text-white dark:bg-[#71767b] dark:text-black"><X className="h-3 w-3" strokeWidth={3} /></span>
            </button>
          )}
        </div>
      </div>

      <div
        ref={list}
        data-sheet-scroll
        // Scrolling the list puts the phone's keyboard away
        onTouchMove={() => { if (document.activeElement === input.current) input.current?.blur() }}
        className="min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain [scrollbar-color:#cfd9de_transparent] [scrollbar-width:thin] dark:[scrollbar-color:#333639_transparent] border-t border-[#eff3f4] pb-6 dark:border-[#2f3336]"
      >
        {strip.length > 0 && (
          <section aria-label="Recent chats" className="border-b border-[#eff3f4] pb-3.5 pt-3.5 dark:border-[#2f3336]">
            <div className="flex touch-pan-x gap-1 overflow-x-auto overscroll-x-contain px-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {strip.map(p => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onPick(p)}
                  aria-label={`Message ${p.full_name}`}
                  className="group flex w-[76px] shrink-0 cursor-pointer flex-col items-center gap-1.5 rounded-2xl py-1.5 outline-none hover:bg-black/[0.03] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-600 dark:hover:bg-white/[0.05]"
                >
                  <Face person={p} online={online.has(p.id)} className="h-14 w-14 transition-transform duration-150 group-active:scale-95" />
                  <span className="w-full truncate px-1 text-center text-[13px] leading-4 text-[#0f1419] dark:text-[#e7e9ea]">{p.full_name.trim().split(/\s+/)[0]}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {groups.map(g => (
          <section key={g.title || "found"} aria-label={g.title || "Search results"}>
            {g.title && <h3 className="px-4 pb-1.5 pt-4 text-[16px] font-extrabold text-[#0f1419] dark:text-[#e7e9ea]">{g.title}</h3>}
            {g.people.map(p => (
              <PersonRow key={p.id} person={p} online={online.has(p.id)} marked={!!q && rows[at]?.id === p.id} onPick={onPick} />
            ))}
          </section>
        ))}

        {searching && rows.length < 4 && <Loading rows={4 - rows.length} />}
        {!q && !rows.length && !strip.length && <Loading rows={6} />}
        {!!q && !searching && !rows.length && (
          found?.failed ? (
            <Note title="Couldn't search right now" body="Check your connection and try again.">
              <button type="button" onClick={() => { setFound(null); setAttempt(a => a + 1) }} className="mt-4 h-10 cursor-pointer rounded-full bg-violet-600 px-5 text-[14px] font-bold text-white hover:bg-violet-700">Try again</button>
            </Note>
          ) : <Note title={`No one called “${text.trim()}”`} body="Check the spelling, or search by their username or college." />
        )}
      </div>
    </BottomSheet>
  )
}

function Face({ person, online, className }: { person: ChatPerson; online: boolean; className: string }) {
  return (
    <span className={`relative block shrink-0 ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- avatars come from several hosts */}
      <img src={picture(person)} alt="" loading="lazy" className="h-full w-full rounded-full bg-[#eff3f4] object-cover dark:bg-[#202327]" />
      {online && <span className="absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full border-[2.5px] border-white bg-emerald-500 dark:border-black" />}
    </span>
  )
}

function PersonRow({ person: p, online, marked, onPick }: { person: ChatPerson; online: boolean; marked: boolean; onPick: (p: ChatPerson) => void }) {
  const streak = liveStreak(p)
  return (
    <button
      type="button"
      data-person={p.id}
      onClick={() => onPick(p)}
      aria-label={`Message ${p.full_name}${online ? ", online now" : ""}`}
      className={`flex w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left outline-none hover:bg-black/[0.03] active:bg-black/[0.06] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-600 dark:hover:bg-white/[0.04] dark:active:bg-white/[0.08] ${marked ? "md:bg-black/[0.04] md:dark:bg-white/[0.06]" : ""}`}
    >
      <Face person={p} online={online} className="h-12 w-12" />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1 text-[15.5px] font-bold leading-5 text-[#0f1419] dark:text-[#e7e9ea]">
          <span className="truncate">{p.full_name}</span>
          <span className="flex shrink-0"><VerifiedBadge level={getBadgeLevel(p.consistency_score ?? 0, p)} nameOrHandle={p} size="xs" /></span>
        </span>
        <span className="mt-0.5 block truncate text-[14px] leading-5 text-[#536471] dark:text-[#71767b]">
          {getUserHandle(p)}{p.college ? ` · ${p.college}` : ""}
        </span>
      </span>
      {streak ? <StreakBadge days={streak} className="shrink-0 text-[13px]" /> : null}
    </button>
  )
}

function Loading({ rows }: { rows: number }) {
  return (
    <div role="status" aria-label="Loading students">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-2.5" aria-hidden="true">
          <Bone className="h-12 w-12 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2">
            <Bone className="h-3.5 w-36" />
            <Bone className="h-3 w-52" />
          </div>
        </div>
      ))}
    </div>
  )
}

function Note({ title, body, children }: { title: string; body: string; children?: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-[320px] px-6 py-16 text-center">
      <p className="text-[19px] font-extrabold text-[#0f1419] [overflow-wrap:anywhere] dark:text-[#e7e9ea]">{title}</p>
      <p className="mt-1.5 text-[15px] leading-5 text-[#536471] dark:text-[#8b98a5]">{body}</p>
      {children}
    </div>
  )
}
