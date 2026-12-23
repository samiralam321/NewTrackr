'use client'

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { X } from "lucide-react"
import { FollowButton } from "@/components/profile/follow-button"
import { BottomSheet } from "@/components/ui/smooth-sheet"
import { SwipePager } from "@/components/ui/swipe-pager"
import { TabBar } from "@/components/ui/tab-bar"
import { Bone } from "@/components/ui/timeline-skeleton"
import { VerifiedBadge } from "@/components/ui/verified-badge"
import { stillAvatar } from "@/lib/still-avatar"
import { createClient } from "@/lib/supabase/client"
import { compact } from "@/lib/utils/number"
import { getBadgeLevel } from "@/lib/utils/streak"
import { getUserHandle } from "@/lib/utils/user"

type Side = "followers" | "following"
const SIDES: Side[] = ["followers", "following"]
const PAGE = 30

type Person = {
  id: string
  full_name: string | null
  username: string | null
  avatar_url: string | null
  bio: string | null
  college: string | null
  consistency_score: number | null
  last_post_date: string | null
  followers: number
  following: number
  /** The viewer follows them / they follow the viewer */
  youFollow: boolean
  followsYou: boolean
}
type List = { people: Person[]; read: number; more: boolean }
type Row = { person: (Omit<Person, "followers" | "following" | "youFollow" | "followsYou"> & {
  followers: { count: number }[]
  following: { count: number }[]
  mine?: unknown[]
  theirs?: unknown[]
}) | null }

/** One request for everything a row shows: the person, their own counts, and how they and the viewer are connected */
async function readPage(userId: string, side: Side, viewerId: string, from: number): Promise<List | null> {
  const [theirSide, ownSide] = side === "followers" ? ["follower_id", "following_id"] : ["following_id", "follower_id"]
  const connected = viewerId ? ", mine:follows!following_id(follower_id), theirs:follows!follower_id(following_id)" : ""
  let query = createClient()
    .from("follows")
    .select(`person:profiles!${theirSide}(id, full_name, username, avatar_url, bio, college, consistency_score, last_post_date, followers:follows!following_id(count), following:follows!follower_id(count)${connected})`)
    .eq(ownSide, userId)
  if (viewerId) query = query.eq("person.mine.follower_id", viewerId).eq("person.theirs.following_id", viewerId)
  const { data, error } = await query
    .order("created_at", { ascending: false })
    .order(theirSide)
    .range(from, from + PAGE - 1)
  if (error || !data) return null
  const rows = data as unknown as Row[]
  return {
    people: rows.flatMap(({ person: p }) => p ? [{
      ...p,
      followers: p.followers[0]?.count ?? 0,
      following: p.following[0]?.count ?? 0,
      youFollow: !!p.mine?.length,
      followsYou: !!p.theirs?.length,
    }] : []),
    read: from + rows.length,
    more: rows.length === PAGE,
  }
}

/** "12 Following  30 Followers" on a profile. Either one opens the card with both lists. */
export function FollowStats({ userId, name, followers, following, viewerId, onViewerFollow }: {
  userId: string
  name: string
  followers: number
  following: number
  viewerId: string
  /** Someone in the list was followed (+1) or unfollowed (-1) by the viewer */
  onViewerFollow?: (change: 1 | -1) => void
}) {
  const [open, setOpen] = useState(false)
  const [side, setSide] = useState<Side>("followers")
  const [visit, setVisit] = useState(0)
  const close = useCallback(() => setOpen(false), [])
  const show = (next: Side) => { setSide(next); setVisit(v => v + 1); setOpen(true) }
  const barRef = useRef<HTMLDivElement>(null)

  const count = { followers, following }
  const word = { followers: followers === 1 ? "Follower" : "Followers", following: "Following" }
  return (
    <>
      {(["following", "followers"] as const).map(s => (
        <button
          key={s}
          type="button"
          onClick={() => show(s)}
          aria-haspopup="dialog"
          className="relative cursor-pointer rounded hover:underline outline-none focus-visible:ring-2 focus-visible:ring-violet-600 active:opacity-60 text-[#536471] dark:text-[#71767b] before:absolute before:-inset-x-2 before:-inset-y-3"
        >
          <b className="text-[#0f1419] dark:text-[#e7e9ea] tabular-nums">{compact(count[s])}</b> {word[s]}
        </button>
      ))}
      <BottomSheet
        open={open}
        onClose={close}
        label={`${name}: followers and following`}
        zIndex={210}
        className="sheet-card h-[88dvh] flex flex-col md:h-[min(78vh,720px)] md:w-[560px] md:mx-auto md:bottom-auto md:top-[10vh] md:rounded-[20px]"
      >
        <div className="flex shrink-0 items-center gap-3 px-4 pt-1 md:pt-3.5">
          <h2 className="min-w-0 flex-1 truncate text-[19px] font-extrabold leading-7 text-[#0f1419] dark:text-[#e7e9ea]">{name}</h2>
          <button type="button" onClick={close} aria-label="Close" className="hidden md:grid -mr-1.5 h-9 w-9 place-items-center rounded-full text-[#0f1419] dark:text-[#e7e9ea] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer">
            <X className="h-5 w-5" />
          </button>
        </div>
        <TabBar
          tabs={SIDES.map(s => ({ id: s, label: `${compact(count[s])} ${word[s]}` }))}
          value={side}
          onChange={setSide}
          label="Followers and following"
          barRef={barRef}
          className="border-b border-[#eff3f4] dark:border-[#2f3336]"
        />
        <div className="min-h-0 flex-1">
          {/* A new visit starts on the tapped side, at its top */}
          <SwipePager key={visit} sheet index={SIDES.indexOf(side)} onIndexChange={i => setSide(SIDES[i])} barRef={barRef}>
            {SIDES.map(s => (
              <PeopleList key={s} side={s} userId={userId} viewerId={viewerId} name={name} onViewerFollow={onViewerFollow} />
            ))}
          </SwipePager>
        </div>
      </BottomSheet>
    </>
  )
}

/** What was loaded last, so opening the card again shows it at once while a fresh copy is on its way */
const kept = new Map<string, List>()

function PeopleList({ side, userId, viewerId, name, onViewerFollow }: { side: Side; userId: string; viewerId: string; name: string; onViewerFollow?: (change: 1 | -1) => void }) {
  const key = `${viewerId}:${userId}:${side}`
  const [list, setList] = useState<List | undefined>(() => kept.get(key))
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const loading = useRef(false)
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let live = true
    loading.current = true
    void readPage(userId, side, viewerId, 0).then(first => {
      if (!live) return
      loading.current = false
      if (first) { kept.set(key, first); setList(first) }
      setFailed(!first)
    })
    return () => { live = false }
  }, [userId, side, viewerId, key, attempt])

  // The next people are fetched well before the end of the list is reached
  useEffect(() => {
    const el = end.current
    if (!el || !list?.more) return
    let live = true
    const near = new IntersectionObserver(async ([e]) => {
      if (!e.isIntersecting || loading.current) return
      loading.current = true
      const next = await readPage(userId, side, viewerId, list.read)
      loading.current = false
      if (!live || !next) return
      // Someone new at the top moves everyone down one place, so a person can come twice
      setList({ ...next, people: [...list.people, ...next.people.filter(p => !list.people.some(x => x.id === p.id))] })
    }, { root: el.closest("[data-sheet-scroll]"), rootMargin: "600px 0px" })
    near.observe(el)
    return () => { live = false; near.disconnect() }
  }, [list, userId, side, viewerId])

  if (!list) {
    if (failed) return (
      <Note title="Couldn't load this" body="Check your connection and try again.">
        <button type="button" onClick={() => { setFailed(false); setAttempt(a => a + 1) }} className="mt-4 h-10 px-5 rounded-full bg-violet-600 hover:bg-violet-700 text-white text-[14px] font-bold cursor-pointer">Try again</button>
      </Note>
    )
    return <div aria-busy="true" aria-label="Loading">{[0, 1, 2, 3, 4, 5].map(i => <RowSkeleton key={i} />)}</div>
  }
  if (!list.people.length) {
    const own = viewerId === userId
    return side === "followers"
      ? <Note title="No followers yet" body={own ? "Post your progress and say hi to other students. People who follow you will be here." : `Be the first to follow ${name}.`} />
      : <Note title="Not following anyone yet" body={own ? "Follow students whose progress you want to see. They will be here." : `When ${name} follows someone, they will be here.`} />
  }
  return (
    <>
      <ul>{list.people.map(p => <PersonRow key={p.id} person={p} viewerId={viewerId} onViewerFollow={onViewerFollow} />)}</ul>
      {list.more ? <div ref={end}><RowSkeleton /></div> : <div className="h-6" />}
    </>
  )
}

function PersonRow({ person: p, viewerId, onViewerFollow }: { person: Person; viewerId: string; onViewerFollow?: (change: 1 | -1) => void }) {
  const [followed, setFollowed] = useState({ from: p, now: p.youFollow })
  const now = followed.from === p ? followed.now : p.youFollow // a fresh copy of the list counts again
  const name = p.full_name || "Student"
  const followers = p.followers + Number(now) - Number(p.youFollow)
  const about = p.bio?.trim() || p.college
  return (
    <li className="relative flex gap-3 border-b border-[#eff3f4] dark:border-[#2f3336] px-4 py-3.5 last:border-b-0 hover:bg-black/[0.025] dark:hover:bg-white/[0.03] has-[a:active]:bg-black/[0.045] dark:has-[a:active]:bg-white/[0.06]">
      {/* The whole row opens the profile; the button sits above this link */}
      <Link href={`/profile/${p.id}`} aria-label={`View ${name}'s profile`} className="absolute inset-0 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-600" />
      {/* eslint-disable-next-line @next/next/no-img-element -- avatars come from several hosts */}
      <img src={stillAvatar(p.avatar_url) || `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=7C3AED&color=fff&size=96`} alt="" loading="lazy" className="h-12 w-12 shrink-0 rounded-full object-cover bg-[#eff3f4] dark:bg-[#202327]" />
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1 text-[15.5px] leading-5 font-bold text-[#0f1419] dark:text-[#e7e9ea]">
              <span className="truncate">{name}</span>
              <span className="flex shrink-0"><VerifiedBadge level={getBadgeLevel(p.consistency_score ?? 0, p)} nameOrHandle={p} size="xs" /></span>
            </p>
            <p className="flex flex-wrap items-center gap-x-1.5 text-[14px] leading-5 text-[#536471] dark:text-[#71767b]">
              <span className="max-w-full truncate">{getUserHandle(p)}</span>
              {p.followsYou && p.id !== viewerId && <span className="shrink-0 rounded bg-[#eff3f4] dark:bg-[#202327] px-1.5 text-[11.5px] font-medium leading-[17px]">Follows you</span>}
            </p>
          </div>
          {p.id === viewerId
            ? <span className="shrink-0 pt-0.5 text-[14px] text-[#536471] dark:text-[#71767b]">You</span>
            : (
              <div className="relative shrink-0">
                <FollowButton
                  key={String(p.youFollow)}
                  targetUserId={p.id}
                  viewerId={viewerId}
                  initialIsFollowing={p.youFollow}
                  known
                  onFollowChange={next => { setFollowed({ from: p, now: next }); onViewerFollow?.(next ? 1 : -1) }}
                />
              </div>
            )}
        </div>
        {about && <p className="mt-1 text-[14.5px] leading-5 text-[#0f1419] dark:text-[#e7e9ea] line-clamp-2 [overflow-wrap:anywhere]">{about}</p>}
        <p className="mt-1.5 flex flex-wrap items-center gap-x-3.5 gap-y-0.5 text-[13.5px] leading-5 text-[#536471] dark:text-[#71767b]">
          <span><b className="font-bold text-[#0f1419] dark:text-[#e7e9ea] tabular-nums">{compact(followers)}</b> {followers === 1 ? "Follower" : "Followers"}</span>
          <span><b className="font-bold text-[#0f1419] dark:text-[#e7e9ea] tabular-nums">{compact(p.following)}</b> Following</span>
          <span aria-hidden="true" className="ml-auto font-semibold text-violet-600 dark:text-violet-400">View profile</span>
        </p>
      </div>
    </li>
  )
}

function RowSkeleton() {
  return (
    <div className="flex gap-3 px-4 py-3.5" aria-hidden="true">
      <Bone className="h-12 w-12 shrink-0 rounded-full" />
      <div className="flex-1 space-y-2 pt-1">
        <Bone className="h-3.5 w-36" />
        <Bone className="h-3 w-24" />
        <Bone className="h-3 w-4/5" />
      </div>
      <Bone className="h-9 w-24 rounded-full" />
    </div>
  )
}

function Note({ title, body, children }: { title: string; body: string; children?: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-[340px] px-6 py-16 text-center">
      <p className="text-[19px] font-extrabold text-[#0f1419] dark:text-[#e7e9ea]">{title}</p>
      <p className="mt-1.5 text-[15px] leading-5 text-[#536471] dark:text-[#71767b]">{body}</p>
      {children}
    </div>
  )
}
