'use client'

import { smallImage } from "@/lib/small-image"
import { useCallback, useEffect, useRef, useState } from "react"
import { SwipePager } from "@/components/ui/swipe-pager"
import { TabBar } from "@/components/ui/tab-bar"
import Link from "next/link"
import { ShieldCheck, X } from "lucide-react"
import { ConfirmSheet } from "@/components/ui/ask-sheets"
import { stillAvatar } from "@/lib/still-avatar"
import { createClient } from "@/lib/supabase/client"
import { showToast } from "@/lib/toast"
import { extractCleanPlainText } from "@/lib/utils/text"
import { getUserHandle } from "@/lib/utils/user"

type Item = {
  kind: "post" | "comment"
  id: string
  post_id: string
  content: string
  image_url: string | null
  created_at: string
  hidden: boolean
  open: number
  reasons: string[]
  author: { id: string; full_name: string | null; username: string | null; avatar_url: string | null }
  suspended_until: string | null
}
type Tab = "open" | "removed" | "words"

const INK = "text-[#0f1419] dark:text-[#e7e9ea]"
const MUTED = "text-[#536471] dark:text-[#71767b]"
const BUTTON = "h-10 px-4 rounded-full text-[14px] font-bold cursor-pointer active:scale-95 transition-transform disabled:opacity-50"
const LINE = "border-[#cfd9de] dark:border-[#536471]"

/** For reviewers only (the moderators table). The database checks every action again. */
export function ReviewClient() {
  const [supabase] = useState(createClient)
  const [tab, setTab] = useState<Tab>("open")
  const barRef = useRef<HTMLDivElement>(null)
  const [items, setItems] = useState<Item[] | null>(null)
  const [state, setState] = useState<"ok" | "closed" | "failed">("ok")
  const [words, setWords] = useState<string[]>([])
  const [word, setWord] = useState("")
  const [suspending, setSuspending] = useState<Item | null>(null)
  const [asking, setAsking] = useState(false)

  const load = useCallback(async () => {
    const [{ data, error }, list] = await Promise.all([
      supabase.rpc("moderation_queue"),
      supabase.from("moderation_words").select("word").order("word"),
    ])
    if (error) return setState(["42501", "PGRST202", "42883"].includes(error.code) ? "closed" : "failed")
    setState("ok")
    setItems(data as Item[])
    setWords(((list.data || []) as { word: string }[]).map(w => w.word))
  }, [supabase])
  // eslint-disable-next-line react-hooks/set-state-in-effect -- sets state after the answer arrives
  useEffect(() => { void load() }, [load])

  const act = async (change: (list: Item[]) => Item[], request: PromiseLike<{ error: unknown }>, done: string) => {
    const before = items
    setItems(list => list && change(list))
    const { error } = await request
    if (error) {
      setItems(before)
      return showToast({ text: "That didn't save. Please try again.", tone: "error" })
    }
    showToast({ text: done })
  }
  const decide = (item: Item, keep: boolean) => act(
    list => keep ? list.filter(i => i.id !== item.id) : list.map(i => i.id === item.id ? { ...i, open: 0, hidden: true } : i),
    supabase.rpc("moderation_decide", { p_kind: item.kind, p_id: item.id, p_keep: keep }),
    keep ? "Kept. Everyone can see it." : "Removed. Nobody else can see it.",
  )
  const suspend = (item: Item, days: number) => act(
    list => list.map(i => i.author.id === item.author.id ? { ...i, suspended_until: days ? new Date(Date.now() + days * 86400000).toISOString() : null } : i),
    supabase.rpc("moderation_suspend", { p_user: item.author.id, p_days: days }),
    days ? `${getUserHandle(item.author)} is suspended for ${days} days` : `${getUserHandle(item.author)} can post again`,
  )

  const addWord = async (e: React.FormEvent) => {
    e.preventDefault()
    const w = word.trim().toLowerCase().replace(/\s+/g, " ")
    if (!w) return
    const { error } = await supabase.from("moderation_words").insert({ word: w })
    if (error && error.code !== "23505") return showToast({ text: error.code === "23514" ? "Use letters and spaces only, at least 2 letters." : "That didn't save. Please try again.", tone: "error" })
    setWords(list => [...new Set([...list, w])].sort())
    setWord("")
    showToast({ text: `"${w}" is now refused` })
  }
  const removeWord = async (w: string) => {
    setWords(list => list.filter(x => x !== w))
    const { error } = await supabase.from("moderation_words").delete().eq("word", w)
    if (error) { void load(); showToast({ text: "That didn't save. Please try again.", tone: "error" }) }
  }

  if (state !== "ok") {
    return (
      <div className="px-8 py-14 text-center">
        <p className={`text-[20px] font-extrabold ${INK}`}>{state === "closed" ? "Only for reviewers" : "Couldn't load the reports"}</p>
        <p className={`mt-1 text-[15px] ${MUTED}`}>{state === "closed" ? "This page is for the people who look after Trackr." : "Check your connection and try again."}</p>
        {state === "failed" && <button type="button" onClick={() => void load()} className={`${BUTTON} mt-4 bg-violet-600 text-white`}>Try again</button>}
      </div>
    )
  }

  const waiting = (items || []).filter(i => i.open > 0).length
  const tabs: { id: Tab; label: string }[] = [
    { id: "open", label: waiting ? `To review (${waiting})` : "To review" },
    { id: "removed", label: "Removed" },
    { id: "words", label: "Words" },
  ]

  const panel = (tab: Tab) => {
    const shown = (items || []).filter(i => (tab === "open" ? i.open > 0 : i.open === 0 && i.hidden))
    return tab === "words" ? (
        <div className="p-4">
          <p className={`text-[15px] leading-5 ${MUTED}`}>Strong abuses and sexual words in English, Hindi and Hinglish are always refused in posts, comments, messages and names. These are extra words you can change.</p>
          <form onSubmit={addWord} className="mt-3 flex gap-2">
            <input value={word} onChange={e => setWord(e.target.value)} maxLength={60} autoCapitalize="none" autoComplete="off" aria-label="New word" placeholder="Add a word" className={`flex-1 min-w-0 h-11 px-4 rounded-full border ${LINE} bg-transparent text-[16px] outline-none focus:border-violet-600 ${INK}`} />
            <button type="submit" disabled={!word.trim()} className={`${BUTTON} h-11 bg-violet-600 text-white`}>Add</button>
          </form>
          <ul className="mt-4 flex flex-wrap gap-2">
            {words.map(w => (
              <li key={w} className={`inline-flex items-center h-9 pl-3.5 rounded-full bg-[#eff3f4] dark:bg-[#202327] text-[14px] font-medium ${INK}`}>
                {w}
                <button type="button" onClick={() => void removeWord(w)} aria-label={`Allow ${w}`} className={`grid place-items-center w-9 h-9 rounded-full cursor-pointer ${MUTED}`}><X className="w-4 h-4" /></button>
              </li>
            ))}
          </ul>
        </div>
      ) : items === null ? (
        <div role="status" aria-label="Loading" className="p-4 space-y-4">
          {[0, 1].map(n => <div key={n} className="h-36 rounded-2xl bg-[#eff3f4] dark:bg-[#202327] animate-pulse" />)}
        </div>
      ) : shown.length === 0 ? (
        <div className="px-8 py-14 text-center">
          <ShieldCheck className="w-10 h-10 mx-auto text-violet-600 dark:text-violet-400" strokeWidth={1.8} aria-hidden="true" />
          <p className={`mt-3 text-[20px] font-extrabold ${INK}`}>{tab === "open" ? "Nothing to review" : "Nothing removed"}</p>
          <p className={`mt-1 text-[15px] ${MUTED}`}>{tab === "open" ? "You'll get a notification when someone reports something." : "Posts and comments you remove are listed here, and you can bring them back."}</p>
        </div>
      ) : (
        <ul>
          {shown.map(i => (
            <li key={i.id} className="px-4 py-3.5 border-b border-[#eff3f4] dark:border-[#2f3336]">
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element -- avatars come from several hosts */}
                <img src={stillAvatar(i.author.avatar_url) || `https://ui-avatars.com/api/?name=${encodeURIComponent(i.author.full_name || "S")}&background=7C3AED&color=fff`} alt="" className="w-9 h-9 rounded-full object-cover shrink-0" />
                <Link href={`/profile/${i.author.id}`} className="min-w-0 flex-1">
                  <span className={`block truncate text-[15px] leading-5 font-bold ${INK}`}>{i.author.full_name || "Student"}</span>
                  <span className={`block truncate text-[13px] leading-[18px] ${MUTED}`}>{getUserHandle(i.author)} · {i.kind === "post" ? "Post" : "Comment"}</span>
                </Link>
                <Link href={`/post/${i.post_id}`} className="shrink-0 text-[14px] font-bold text-violet-600 dark:text-violet-400">Open</Link>
              </div>
              <p className={`mt-2 text-[15px] leading-[1.45] whitespace-pre-wrap [overflow-wrap:anywhere] line-clamp-6 ${INK}`}>{extractCleanPlainText(i.content) || (i.image_url ? "Photo only" : "No text")}</p>
              {i.image_url && (
                // eslint-disable-next-line @next/next/no-img-element -- user upload
                <img src={smallImage(i.image_url, 1080)} alt="Reported picture" loading="lazy" className="mt-2 max-h-48 max-w-full rounded-xl" />
              )}
              {i.reasons.length > 0 && (
                <p className="mt-2 text-[14px] leading-5 font-semibold text-[#c81e2b] dark:text-[#ff6b75]">
                  {i.open > 0 ? `${i.open} ${i.open === 1 ? "report" : "reports"}: ` : ""}{i.reasons.join(", ")}
                </p>
              )}
              <p className={`mt-0.5 text-[13px] ${MUTED}`}>{i.hidden ? "Hidden from everyone else" : "Still visible"}{i.suspended_until ? ` · Author suspended until ${new Date(i.suspended_until).toLocaleDateString(undefined, { day: "numeric", month: "short" })}` : ""}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => void decide(i, true)} className={`${BUTTON} border ${LINE} ${INK}`}>{i.hidden ? "Bring back" : "Keep"}</button>
                {(i.open > 0 || !i.hidden) && <button type="button" onClick={() => void decide(i, false)} className={`${BUTTON} bg-[#d91c2a] text-white`}>Remove</button>}
                {i.suspended_until
                  ? <button type="button" onClick={() => void suspend(i, 0)} className={`${BUTTON} border ${LINE} ${INK}`}>End suspension</button>
                  : <button type="button" onClick={() => { setSuspending(i); setAsking(true) }} className={`${BUTTON} border ${LINE} ${INK}`}>Suspend author</button>}
              </div>
            </li>
          ))}
        </ul>
      )
  }

  return (
    <>
      <TabBar tabs={tabs} value={tab} onChange={setTab} label="Reports" barRef={barRef} className="border-b border-[#eff3f4] dark:border-[#2f3336]" />
      <div className="flex-1 min-h-0">
        <SwipePager index={tabs.findIndex(t => t.id === tab)} onIndexChange={i => setTab(tabs[i].id)} barRef={barRef} panelClassName="pb-24 md:pb-0">
          {tabs.map(t => <div key={t.id}>{panel(t.id)}</div>)}
        </SwipePager>
      </div>

      <ConfirmSheet
        open={asking}
        onClose={() => setAsking(false)}
        heading={`Suspend ${suspending ? getUserHandle(suspending.author) : ""} for 7 days?`}
        body="They can still read, but can't post, comment or send messages. You can end it any time."
        action="Suspend for 7 days"
        onConfirm={() => { setAsking(false); if (suspending) void suspend(suspending, 7) }}
      />
    </>
  )
}
