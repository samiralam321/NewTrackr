"use client"

import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react"
import { ArrowRight, ArrowUpRight, ChevronDown, PenLine, X } from "lucide-react"
import { FeedListSkeleton } from "@/components/dashboard/dashboard-skeleton"
import { BottomSheet } from "@/components/ui/smooth-sheet"
import { isTabOpen, onTabOpened } from "@/components/ui/swipe-pager"
import type { AiToday as News, Edition, Story, Word } from "@/lib/ai-today/types"
import { getCacheEntry, setCacheEntry } from "@/lib/cache/client-cache"
import { formatTimeCompact } from "@/lib/utils/date"

const CACHE_KEY = "ai_today_v2"
const READ_KEY = "trackr_ai_read"
const FRESH_MS = 10 * 60_000

const ink = "text-[#0f1419] dark:text-[#e7e9ea]"
const soft = "text-[#536471] dark:text-[#71767b]"
const label = "text-[13px] font-bold text-violet-600 dark:text-violet-300"

const shortDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })

type Open = (story: Story, list: Story[]) => void
type RowProps = { story: Story; read: boolean; onOpen: () => void }

/** The longest word of the big number decides its size, so that nothing is cut off */
const bigSize = (big: string, room: number) => Math.round(Math.min(room / (Math.max(...big.split(" ").map(w => w.length), 3) * 0.62), room / 3))

/** The site's preview picture. When it doesn't load the second time either, the story's big number takes its place. `room`: how wide that may be. */
function Picture({ story, className, eager = false, room }: { story: Story; className: string; eager?: boolean; room: number }) {
  const [tries, setTries] = useState(0)
  if (!story.image || tries > 1) return (
    <span aria-hidden="true" className={`grid place-items-center overflow-hidden bg-violet-100 dark:bg-violet-950/60 px-1 text-center font-extrabold leading-none tracking-[-0.03em] text-violet-700 dark:text-violet-200 ${className}`} style={{ fontSize: bigSize(story.big, room) }}>{story.big}</span>
  )
  return (
    // eslint-disable-next-line @next/next/no-img-element -- pictures come from many news sites and stay there
    <img key={tries} src={story.image} alt="" loading={eager ? "eager" : "lazy"} decoding="async" referrerPolicy="no-referrer" onError={() => setTimeout(() => setTries(t => t + 1), tries ? 0 : 1200)} className={`object-cover bg-[#eff3f4] dark:bg-[#202327] ${className}`} />
  )
}

const Meta = ({ story }: { story: Story }) => (
  <span className={`block truncate text-[13px] ${soft}`}>{story.source} · {formatTimeCompact(story.at)}{story.seenIn > 1 && ` · in ${story.seenIn} news sites`}</span>
)

/** Opens the day, and once more further down: a picture over the whole width */
function BigStory({ story, read, onOpen, first = false }: RowProps & { first?: boolean }) {
  return (
    <button type="button" onClick={onOpen} className={`group block w-full px-4 pb-5 text-left cursor-pointer ${first ? "pt-3" : "pt-5"}`}>
      <span className="block overflow-hidden rounded-2xl">
        <Picture story={story} eager={first} room={260} className="block aspect-[16/9] w-full transition-transform duration-500 ease-out group-hover:scale-[1.025] motion-reduce:transition-none" />
      </span>
      <span className={`mt-3.5 block ${label}`}>{story.kind}</span>
      <span className={`mt-1 block font-extrabold leading-[1.18] tracking-[-0.02em] text-balance ${first ? "text-[26px]" : "text-[23px]"} ${read ? soft : ink}`}>{story.title}</span>
      <span className={`mt-2 text-[15.5px] leading-[1.5] line-clamp-2 ${soft}`}>{story.what}</span>
      <span className="mt-2 block"><Meta story={story} /></span>
    </button>
  )
}

function SmallStory({ story, read, onOpen }: RowProps) {
  return (
    <button type="button" onClick={onOpen} className="flex w-full items-start gap-4 px-4 py-4 text-left transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.03] cursor-pointer">
      <span className="min-w-0 flex-1">
        <span className={`block ${label}`}>{story.kind}</span>
        <span className={`mt-0.5 block text-[17px] font-bold leading-[1.3] tracking-[-0.005em] ${read ? soft : ink}`}>{story.title}</span>
        <span className="mt-1.5 block"><Meta story={story} /></span>
      </span>
      <Picture story={story} room={78} className="h-[92px] w-[92px] shrink-0 rounded-xl" />
    </button>
  )
}

/** A story whose number says it all */
function NumberStory({ story, onOpen }: RowProps) {
  return (
    <button type="button" onClick={onOpen} className="block w-full px-4 py-5 text-left cursor-pointer">
      <span className="block rounded-2xl bg-[#0f1419] dark:bg-[#16181c] px-5 pt-5 pb-5 text-white transition-colors hover:bg-[#1c232a] dark:hover:bg-[#1d2025]">
        <span className="block text-[13px] font-bold text-violet-300">{story.kind}</span>
        <span className={`mt-2 block font-extrabold leading-[0.95] tracking-[-0.045em] ${story.big.length > 7 ? "text-[52px]" : "text-[76px]"}`}>{story.big}</span>
        <span className="mt-1.5 block text-[17px] font-semibold leading-snug text-white/90">{story.bigIs}</span>
        <span className="mt-4 block text-[15.5px] leading-[1.45] text-white/75">{story.title}</span>
        <span className="mt-2 block text-[13px] text-white/60">{story.source} · {formatTimeCompact(story.at)}</span>
      </span>
    </button>
  )
}

function WordOfTheDay({ word }: { word: Word }) {
  return (
    <section data-keep="ai-word" aria-labelledby="ai-word" className="border-b border-(--post-line) px-4 py-5">
      <div className="rounded-2xl bg-violet-600 px-5 py-5 text-white">
        <h3 id="ai-word" className="text-[13px] font-bold text-white/85">AI word of the day</h3>
        <p className="mt-1 text-[26px] font-extrabold leading-tight tracking-[-0.02em]">{word.word}</p>
        <p className="mt-2 text-[15.5px] leading-[1.5]">{word.means}</p>
        <p className="mt-3 text-[15px] leading-[1.5]"><strong className="block text-[13.5px] font-bold">Say it in an interview</strong>“{word.say}”</p>
      </div>
    </section>
  )
}

/** Laid out like a front page: a big picture, a few headlines, a number, more headlines, and a big picture again */
function Stories({ edition, read, onOpen, word }: { edition: Edition; read: Set<string>; onOpen: Open; word?: Word }) {
  const { stories } = edition
  const number = stories.findIndex((s, i) => i >= 3 && !s.image && s.big.length <= 9)
  const second = stories.findIndex((s, i) => i >= 7 && !!s.image)
  return (
    <ol>
      {stories.map((story, i) => {
        const props = { story, read: read.has(story.id), onOpen: () => onOpen(story, stories) }
        return (
          <li key={story.id} data-keep={story.id} className={i === 5 && word ? "" : "border-b border-(--post-line)"}>
            {i === 0 ? <BigStory {...props} first /> : i === number ? <NumberStory {...props} /> : i === second ? <BigStory {...props} /> : <SmallStory {...props} />}
            {i === 5 && word && <div className="border-t border-(--post-line)"><WordOfTheDay word={word} /></div>}
          </li>
        )
      })}
    </ol>
  )
}

type ReaderHandle = { open: Open; prepare: Open }

/** The story itself, and from there straight to the next one. Which story it shows is kept here, so the list isn't drawn again while it slides. */
function Reader({ ref, onRead }: { ref: React.Ref<ReaderHandle>; onRead: (id: string) => void }) {
  const [now, setNow] = useState<{ list: Story[]; at: number } | null>(null)
  const [open, setOpen] = useState(false)
  const onClose = useCallback(() => setOpen(false), [])
  useImperativeHandle(ref, () => ({
    open: (story, list) => { setNow({ list, at: list.indexOf(story) }); setOpen(true); onRead(story.id) },
    prepare: (story, list) => setNow(n => n ?? { list, at: list.indexOf(story) }),
  }), [onRead])

  const scroll = useRef<HTMLDivElement>(null)
  const story = now?.list[now.at]
  const next = now?.list[now.at + 1]
  useLayoutEffect(() => { if (scroll.current) scroll.current.scrollTop = 0 }, [story?.id])
  const goNext = useCallback(() => {
    if (!now || !next) return onClose()
    setNow({ list: now.list, at: now.at + 1 })
    onRead(next.id)
  }, [now, next, onClose, onRead])

  useEffect(() => {
    if (!open || !now) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" && now.at < now.list.length - 1) goNext()
      if (e.key === "ArrowLeft" && now.at > 0) setNow({ list: now.list, at: now.at - 1 })
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, now, goNext])

  const post = () => {
    if (!story) return
    onClose()
    // The composer opens when this has slid away
    setTimeout(() => window.dispatchEvent(new CustomEvent("trackr:compose", { detail: { text: `${story.title}\n${story.url}\n\n` } })), 320)
  }

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      label={story?.title ?? "Story"}
      zIndex={9999}
      warm={!!story}
      className="sheet-card flex flex-col h-[92dvh] md:inset-0 md:m-auto md:h-fit md:w-full md:max-w-[600px] md:max-h-[88vh] md:rounded-2xl"
    >
      {story && now && (
        <>
          <div className="flex shrink-0 items-center gap-3 px-5 pb-2.5 md:pt-2">
            <p className={`text-[14px] font-semibold tabular-nums ${soft}`}>{now.at + 1} of {now.list.length}</p>
            <button type="button" onClick={onClose} aria-label="Close" className={`ml-auto -mr-2 grid h-9 w-9 place-items-center rounded-full ${ink} hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors cursor-pointer`}>
              <X className="h-5 w-5" />
            </button>
          </div>
          <div ref={scroll} data-sheet-scroll className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6">
            <article key={story.id} className="ai-story">
              {story.image && <Picture story={story} eager room={260} className="block aspect-[2/1] w-full rounded-2xl" />}
              <p className={`${story.image ? "mt-4" : "mt-1"} ${label}`}>{story.kind}</p>
              <h2 className={`mt-1 text-[26px] font-extrabold leading-[1.18] tracking-[-0.02em] text-balance ${ink}`}>{story.title}</h2>
              <p className="mt-4 flex items-end gap-3 border-y border-(--post-line) py-4">
                <span className={`shrink-0 font-extrabold leading-[0.9] tracking-[-0.04em] text-violet-600 dark:text-violet-300 ${story.big.length > 7 ? "text-[34px]" : "text-[48px]"}`}>{story.big}</span>
                <span className={`text-[16px] font-semibold leading-[1.25] text-balance ${ink}`}>{story.bigIs}</span>
              </p>
              <p className={`mt-4 text-[17px] leading-[1.55] ${ink}`}>{story.what}</p>
              <h3 className={`mt-5 text-[15px] font-bold ${ink}`}>Why it matters to you</h3>
              <p className={`mt-0.5 text-[17px] leading-[1.55] ${ink}`}>{story.why}</p>
              <div className="mt-5 flex flex-wrap items-center gap-2">
                <a href={story.url} target="_blank" rel="noopener noreferrer" className={`inline-flex h-10 items-center gap-1.5 rounded-full border border-[#cfd9de] dark:border-[#536471] px-4 text-[14.5px] font-bold ${ink} hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors`}>
                  Read on {story.source} <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </a>
                <button type="button" onClick={post} className={`inline-flex h-10 items-center gap-1.5 rounded-full border border-[#cfd9de] dark:border-[#536471] px-4 text-[14.5px] font-bold ${ink} hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer`}>
                  <PenLine className="h-4 w-4" aria-hidden="true" /> Post your view
                </button>
              </div>
            </article>
          </div>
          <div className="shrink-0 border-t border-[#eff3f4] dark:border-[#2f3336] px-5 py-3">
            <button type="button" onClick={goNext} className="flex h-12 w-full items-center gap-3 rounded-full bg-violet-600 px-5 text-left text-white hover:bg-violet-700 transition-colors cursor-pointer">
              <span className="min-w-0 flex-1 truncate text-[15px] font-bold">{next ? `Next: ${next.title}` : "That was the last one"}</span>
              {next && <ArrowRight className="h-5 w-5 shrink-0" aria-hidden="true" />}
            </button>
          </div>
        </>
      )}
    </BottomSheet>
  )
}

/** Which stories were opened on this device. Only the last few days' worth is kept. */
function readBefore(): string[] {
  try { return JSON.parse(localStorage.getItem(READ_KEY) ?? "[]") as string[] } catch { return [] }
}

/** The day's most surprising AI news. Made once a day on the server (lib/ai-today) and the same for everyone. */
export function AiToday() {
  const rootRef = useRef<HTMLDivElement>(null)
  const [news, setNews] = useState<News | null>(null)
  const [failed, setFailed] = useState(false)
  const [earlier, setEarlier] = useState(false)
  const [read, setRead] = useState<Set<string>>(new Set())
  const reader = useRef<ReaderHandle>(null)
  const openStory = useCallback<Open>((story, list) => reader.current?.open(story, list), [])
  const onRead = useCallback((id: string) => {
    const ids = [...new Set([...readBefore(), id])].slice(-60)
    try { localStorage.setItem(READ_KEY, JSON.stringify(ids)) } catch { /* full or blocked: only not remembered */ }
    // After the card has slid in, so that the list is not drawn meanwhile
    setTimeout(() => setRead(now => new Set([...now, id])), 400)
  }, [])

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/ai-today")
      if (!res.ok) throw new Error(String(res.status))
      const fresh: News = await res.json()
      setNews(fresh)
      setFailed(false)
      if (fresh.today) setCacheEntry(CACHE_KEY, fresh)
    } catch {
      setFailed(true)
    }
  }, [])

  useEffect(() => {
    const check = () => {
      const kept = getCacheEntry<News>(CACHE_KEY, FRESH_MS)
      if (kept) setNews(kept.data)
      if (!kept || kept.isStale) void load()
    }
    check()
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the device is asked after the page is there
    setRead(new Set(readBefore()))
    const offOpened = onTabOpened(() => { if (isTabOpen(rootRef.current)) check() })
    const refresh = (e: Event) => { if (isTabOpen(rootRef.current)) void load().finally(() => (e as CustomEvent).detail?.done?.()) }
    window.addEventListener("trackr:feed-refresh", refresh)
    return () => { offOpened(); window.removeEventListener("trackr:feed-refresh", refresh) }
  }, [load])

  // The first visit in the morning has today's stories written: fetch them when they are ready
  const asks = useRef(0)
  useEffect(() => {
    if (!news || news.today || asks.current >= 3) return
    const t = setTimeout(() => { asks.current++; void load() }, 25_000)
    return () => clearTimeout(t)
  }, [news, load])

  const main = news?.today ?? news?.before
  const before = news?.today ? news.before : null

  // The card is made ready in a quiet moment, so that the first tap only has to slide it
  useEffect(() => {
    if (!main) return
    const t = setTimeout(() => reader.current?.prepare(main.stories[0], main.stories), 1500)
    return () => clearTimeout(t)
  }, [main])

  if (!main) return (
    <div ref={rootRef}>
      {news || failed ? (
        <div className="px-6 py-16 text-center">
          <p className={`text-[17px] font-bold ${ink}`}>{failed ? "Couldn't load AI Today" : "The first stories are on their way"}</p>
          <p className={`mt-1 text-[15px] ${soft}`}>{failed ? "Check your internet and try again." : "The most surprising AI news, every morning at 6."}</p>
          {failed && <button type="button" onClick={() => { setFailed(false); void load() }} className="mt-4 h-9 px-5 rounded-full bg-violet-600 text-white text-[14px] font-bold hover:bg-violet-700 transition-colors cursor-pointer">Try again</button>}
        </div>
      ) : <FeedListSkeleton count={4} />}
    </div>
  )

  return (
    <div ref={rootRef} className="w-full">
      <header className="flex items-baseline justify-between gap-3 px-4 pt-3.5">
        <h2 className={`text-[16px] font-bold ${ink}`}>Top stories</h2>
        <p className={`text-[14px] ${soft}`}>{shortDay(main.day)}</p>
      </header>
      <Stories edition={main} read={read} onOpen={openStory} word={main.word} />
      <div className="px-6 py-5 text-center">
        <p className={`text-[17px] font-bold ${ink}`}>You&apos;re all caught up</p>
        <p className={`mt-0.5 text-[15px] ${soft}`}>New stories every morning at 6.</p>
        {before && (
          <button
            type="button"
            onClick={() => setEarlier(o => !o)}
            aria-expanded={earlier}
            className={`mt-3 inline-flex items-center gap-1.5 h-9 pl-4 pr-3 rounded-full border border-[#cfd9de] dark:border-[#333639] text-[14px] font-bold ${ink} hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer`}
          >
            Yesterday&apos;s stories <ChevronDown className={`w-4 h-4 transition-transform duration-200 motion-reduce:transition-none ${earlier ? "rotate-180" : ""}`} aria-hidden="true" />
          </button>
        )}
      </div>
      {before && earlier && <div className="border-t border-(--post-line)"><Stories edition={before} read={read} onOpen={openStory} /></div>}
      <Reader ref={reader} onRead={onRead} />
    </div>
  )
}
