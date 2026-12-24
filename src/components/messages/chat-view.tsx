'use client'

/**
 * One open conversation: header, messages and composer.
 * The composer keeps its own text and the messages are memoised, so typing never redraws the thread.
 */

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { ArrowDown, ArrowLeft, ArrowUp, Check, CheckCheck, ImageIcon, Loader2, Lock, Mail, CircleCheck, Copy, MoreVertical, Pencil, Reply, RotateCw, Smile, Trash2, UserRound, UserX, X } from "lucide-react"
import { useRouter } from "next/navigation"
import { PostMenu, opensUp, useIsPhone, type PostMenuItem } from "@/components/dashboard/post-menu"
import { ConfirmSheet } from "@/components/ui/ask-sheets"
import { blockExplained } from "@/lib/post-actions"
import { showToast } from "@/lib/toast"
import { stillAvatar } from "@/lib/still-avatar"
import { pageZoom } from "@/lib/layout-width"
import { MAX_PICKED, chatImage, messagePreview, parseContact } from "@/lib/chat-message"
import { isLocked } from "@/lib/secret-chat"
import { ChatPhoto } from "@/components/messages/chat-photo"
import { LockLine } from "@/components/messages/chat-safety"
import { useBackToClose } from "@/lib/overlay-history"
import { BeforeChange, PHOTO_ROOM, arrive, calm, glide, type Glide } from "@/components/messages/chat-motion"

export type ChatPerson = { id: string; full_name: string; avatar_url: string; college?: string }
export type ChatMessage = {
  id: string
  sender_id: string
  receiver_id: string
  content: string
  created_at: string
  is_read?: boolean
  status?: "sending" | "sent" | "error"
  /** The id it had while sending, so React keeps the same bubble once it is saved */
  client_id?: string
  /** The message this one answers */
  reply_to?: string | null
  edited_at?: string | null
  /** Not sent for lack of internet: goes out by itself later */
  waiting?: boolean
}

const INK = "text-[#0f1419] dark:text-[#e7e9ea]"
const MUTED = "text-[#536471] dark:text-[#8b9096]"
const ICON_BUTTON = "grid place-items-center w-10 h-10 rounded-full shrink-0 cursor-pointer transition-[background-color,transform] duration-150 active:scale-90"
const EMOJIS = ["👍", "❤️", "🔥", "🚀", "💡", "😂", "🎉", "🙌", "✨", "💯", "🎯", "💻"]
const STARTERS = ["Hey! 👋", "What are you working on?", "Want to team up?"]
const GROUP_GAP = 5 * 60_000

const avatarOf = (p: ChatPerson) =>
  stillAvatar(p.avatar_url) || `https://ui-avatars.com/api/?name=${encodeURIComponent(p.full_name || "User")}&background=7C3AED&color=fff`

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString()

function dayLabel(d: Date) {
  const today = new Date()
  const yesterday = new Date(today)
  yesterday.setDate(yesterday.getDate() - 1)
  if (sameDay(d, today)) return "Today"
  if (sameDay(d, yesterday)) return "Yesterday"
  return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: d.getFullYear() !== today.getFullYear() ? "numeric" : undefined })
}

const timeLabel = (d: Date) => d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })

/** Lifting the finger after a hold is not a tap: it would open the photo, or close the options that just appeared */
function swallowTap() {
  const stop = (e: Event) => { e.preventDefault(); e.stopPropagation() }
  const done = () => {
    window.removeEventListener("click", stop, true)
    window.removeEventListener("touchend", soon, true)
    window.removeEventListener("pointerdown", done, true)
  }
  const soon = () => setTimeout(done, 80)
  window.addEventListener("click", stop, true)
  window.addEventListener("touchend", soon, true)
  window.addEventListener("pointerdown", done, true)
}

/** What "Copy" takes from a message; nothing from a photo */
const textOf = (m: ChatMessage) => (chatImage(m.content) || isLocked(m.content) ? "" : parseContact(m.content)?.message ?? m.content)
const isSaved = (m: ChatMessage) => !m.id.startsWith("temp-")

function copy(text: string) {
  navigator.clipboard.writeText(text).then(() => showToast({ text: "Copied" }), () => showToast({ text: "Your browser didn't allow copying.", tone: "error" }))
}

/** What you were writing to each person, until it is sent */
const DRAFTS = "trackr_chat_drafts"
const drafts = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(DRAFTS) || "{}") } catch { return {} } }
function keepDraft(id: string, text: string) {
  const all = drafts()
  if ((all[id] || "") === text) return
  if (text) all[id] = text.slice(0, 5000)
  else delete all[id]
  try { localStorage.setItem(DRAFTS, JSON.stringify(all)) } catch {}
}

/** Web addresses in a message can be tapped */
const LINK = /((?:https?:\/\/|www\.)[^\s<>"]+)/gi
function Linked({ text, onViolet }: { text: string; onViolet: boolean }) {
  return text.split(LINK).map((part, i) => {
    if (i % 2 === 0) return part
    const url = part.replace(/[.,!?;:'")\]]+$/, "")
    return (
      <span key={i}>
        <a href={/^www\./i.test(url) ? `https://${url}` : url} target="_blank" rel="noopener noreferrer nofollow" onClick={e => e.stopPropagation()} className={`underline underline-offset-2 ${onViolet ? "decoration-white/60 hover:decoration-white" : "text-violet-700 dark:text-violet-300 decoration-violet-500/50 hover:decoration-current"}`}>{url}</a>
        {part.slice(url.length)}
      </span>
    )
  })
}

/** Shows which message a quote belongs to */
const FLASH = "rgb(139 92 246 / 0.15)"

/** How far a message is pulled to answer it */
const PULL = 52

/** One to three emoji and nothing else: shown large, without a bubble */
const isBigEmoji = (s: string) => /^(?:\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier}|\u200D\p{Extended_Pictographic})*\s*){1,3}$/u.test(s.trim())

/* ------------------------------------------------------------------ */

export function ChatView({
  person, meId, messages, quotes, leaving, loading, online, typing, uploading, hasOlder,
  onOlder, onFind, onBack, onSend, onEdit, onTyping, onPickImage, onRetry, onOpenImage, onBlock, onDelete, safe, onSafety,
}: {
  person: ChatPerson
  meId?: string
  messages: ChatMessage[]
  /** Quoted messages by id, also those too old to be loaded */
  quotes: Record<string, ChatMessage>
  /** Deleted ones that are folding away */
  leaving: Set<string>
  loading: boolean
  online: boolean
  typing: boolean
  uploading: boolean
  /** Earlier messages exist that are not loaded yet */
  hasOlder: boolean
  onOlder: () => void
  /** Loads the chat back to this message */
  onFind: (m: ChatMessage) => void
  onBack: () => void
  onSend: (text: string, replyTo?: string) => void
  /** False: it can't be saved now, keep the text */
  onEdit: (m: ChatMessage, text: string) => boolean
  onTyping: () => void
  onPickImage: (file: File, replyTo?: string) => void
  onRetry: (m: ChatMessage) => void
  onBlock: () => void
  /** Asks first, then deletes messages you sent. `others`: how many selected ones are not yours and stay. */
  onDelete: (list: ChatMessage[], others?: number) => void
  onOpenImage: (url: string) => void
  /** Whether what you write here is encrypted. Null: not known, or this database has no encryption yet. */
  safe: boolean | null
  onSafety: () => void
}) {
  const root = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const thread = useRef<HTMLDivElement>(null) // the messages and what is around them
  const edge = useRef<HTMLDivElement>(null)
  const atEnd = useRef(true)
  const [away, setAway] = useState(false)
  const [text, setText] = useState(() => (typeof window === "undefined" ? "" : drafts()[person.id] || ""))
  // Scrolled up: when the newest message was the one you had seen
  const [awaySince, setAwaySince] = useState<string | null>(null)

  // Handlers change on every render of the page; the thread only needs the latest ones
  const router = useRouter()
  const phone = useIsPhone()
  const [menu, setMenu] = useState(false)
  const [menuButton, setMenuButton] = useState<Element | null>(null)
  const [blocking, setBlocking] = useState(false)
  const closeMenu = useCallback(() => setMenu(false), [])
  const handlers = useRef({ onRetry, onOpenImage, onFind, onSafety, startReply: (() => {}) as (m: ChatMessage) => void })
  // The options of a message: hold it on a phone, ⋮ or right click on a computer
  const [held, setHeld] = useState<{ message: ChatMessage; anchor: Element } | null>(null)
  const [heldOpen, setHeldOpen] = useState(false)
  const closeHeld = useCallback(() => setHeldOpen(false), [])
  const hold = useCallback((message: ChatMessage, anchor: Element) => { setHeld({ message, anchor }); setHeldOpen(true) }, [])

  // Answering or editing: shown above the text box. Gone when that message is deleted meanwhile.
  const [replyId, setReplyId] = useState<string | null>(null)
  const [editId, setEditId] = useState<string | null>(null)
  const [draft, setDraft] = useState("") // what was in the box before editing
  const replying = replyId ? messages.find(m => m.id === replyId) : undefined
  const editing = editId ? messages.find(m => m.id === editId) : undefined
  const unsentText = editing ? draft : text
  useEffect(() => {
    const t = setTimeout(() => keepDraft(person.id, unsentText), unsentText ? 300 : 0)
    return () => clearTimeout(t)
  }, [person.id, unsentText])
  const focusText = () => document.querySelector<HTMLTextAreaElement>("[data-chat-input]")?.focus()
  const stopEditing = () => { if (editing) { setEditId(null); setText(draft) } }
  const startReply = (m: ChatMessage) => { stopEditing(); setReplyId(m.id); focusText() }
  const startEdit = (m: ChatMessage) => {
    if (!editing) setDraft(text)
    setReplyId(null)
    setEditId(m.id)
    setText(m.content)
    focusText()
  }
  useEffect(() => { handlers.current = { onRetry, onOpenImage, onFind, onSafety, startReply } })
  const send = (value: string) => {
    if (editing) {
      if (value === editing.content || onEdit(editing, value)) stopEditing()
      return
    }
    onSend(value, replying?.id)
    setText("")
    setReplyId(null)
  }

  // Selecting several: ends by itself when none is left
  const [pickedIds, setPickedIds] = useState<Set<string>>(new Set())
  const picked = useMemo(() => (pickedIds.size ? messages.filter(m => pickedIds.has(m.id) && !leaving.has(m.id)) : []), [messages, pickedIds, leaving])
  const selecting = picked.length > 0
  const stopSelecting = useCallback(() => setPickedIds(new Set()), [])
  useBackToClose(selecting, stopSelecting)
  useEffect(() => {
    if (!selecting) return
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector('[data-state="open"] [role=dialog]')) stopSelecting() }
    window.addEventListener("keydown", esc)
    return () => window.removeEventListener("keydown", esc)
  }, [selecting, stopSelecting])
  const pick = useCallback((m: ChatMessage) => setPickedIds(ids => {
    const next = new Set(ids)
    if (next.delete(m.id)) return next
    if (next.size >= MAX_PICKED) { showToast({ text: `You can select up to ${MAX_PICKED} messages.` }); return ids }
    return next.add(m.id)
  }), [])
  const pickedText = picked.map(textOf).filter(Boolean).join("\n")
  const pickedMine = picked.filter(m => m.sender_id === meId)
  const fresh = awaySince ? messages.filter(m => m.sender_id !== meId && m.created_at > awaySince).length : 0

  const icon = "w-[19px] h-[19px]"
  const optionsOf = (m: ChatMessage): PostMenuItem[] => {
    const mine = m.sender_id === meId
    const words = textOf(m)
    const option = (key: string, label: string, i: React.ReactNode, run: () => void, danger?: boolean) => ({ key, label, icon: i, danger, onSelect: () => { closeHeld(); run() } })
    return [
      ...(isSaved(m) ? [option("reply", "Reply", <Reply className={icon} />, () => startReply(m))] : []),
      ...(isSaved(m) && mine && words && !parseContact(m.content) ? [option("edit", "Edit", <Pencil className={icon} />, () => startEdit(m))] : []),
      ...(words ? [option("copy", "Copy", <Copy className={icon} />, () => copy(words))] : []),
      ...(isSaved(m) ? [option("select", "Select", <CircleCheck className={icon} />, () => { stopEditing(); setReplyId(null); setPickedIds(new Set([m.id])) })] : []),
      ...(mine ? [option("delete", "Delete", <Trash2 className={icon} />, () => onDelete([m]), true)] : []),
    ]
  }
  const heldNow = held && (messages.find(m => m.id === held.message.id || m.client_id === held.message.id) ?? held.message)
  const heldItems = heldNow ? optionsOf(heldNow) : []

  // Tapping a quote goes to that message, loading the chat back to it when needed
  const goingTo = useRef<string | null>(null)
  const goTo = useCallback((id: string) => {
    const row = scroller.current?.querySelector(`[data-message="${CSS.escape(id)}"]`)
    const box = scroller.current
    if (!row || !box) return false
    const far = Math.abs(row.getBoundingClientRect().top - box.getBoundingClientRect().top) > 3000
    row.scrollIntoView({ block: "center", behavior: far ? "auto" : "smooth" })
    row.querySelector("[data-flash]")?.animate([{ backgroundColor: FLASH }, { backgroundColor: FLASH, offset: 0.4 }, { backgroundColor: "transparent" }], { duration: 1700, easing: "ease-out" })
    return true
  }, [])
  useEffect(() => { if (goingTo.current && goTo(goingTo.current)) goingTo.current = null }, [messages, goTo])
  const stable = useMemo(() => ({
    retry: (m: ChatMessage) => handlers.current.onRetry(m),
    reply: (m: ChatMessage) => handlers.current.startReply(m),
    openImage: (url: string) => handlers.current.onOpenImage(url),
    safety: () => handlers.current.onSafety(),
    showQuoted: (m: ChatMessage) => { if (!goTo(m.id)) { goingTo.current = m.id; handlers.current.onFind(m) } },
  }), [goTo])

  // Phones: follow the part of the screen the keyboard leaves free, so the header and the last message stay in view
  useEffect(() => {
    const vv = window.visualViewport
    const el = root.current
    if (!vv || !el) return
    const fit = () => {
      const phone = getComputedStyle(el).position === "fixed"
      const z = pageZoom()
      el.style.height = phone ? `${Math.round(vv.height / z)}px` : ""
      el.style.top = phone ? `${Math.round(vv.offsetTop / z)}px` : ""
      const box = scroller.current
      if (box && atEnd.current) box.scrollTop = box.scrollHeight
    }
    fit()
    vv.addEventListener("resize", fit)
    vv.addEventListener("scroll", fit)
    return () => { vv.removeEventListener("resize", fit); vv.removeEventListener("scroll", fit) }
  }, [])

  // Open at the newest message before the first paint, and stay there as messages arrive
  const count = messages.length
  const newest = count > 0 ? messages[count - 1] : undefined
  const newestKey = newest?.client_id || newest?.id
  const lastMine = !!newest && newest.sender_id === meId
  const seen = useRef<{ count: number; key?: string; openedAt: number }>({ count: 0, openedAt: 0 })
  // The first message on the page and where it ended, so that loading earlier ones above it does not move it (its
  // end: the date above it can go away when the earlier ones are from the same day)
  const oldest = useRef<{ row: Element; y: number } | null>(null)
  const endOf = (row: Element) => row.getBoundingClientRect().bottom - (thread.current?.getBoundingClientRect().top ?? 0) - (scroller.current?.scrollTop ?? 0)
  const noteOldest = () => {
    const row = scroller.current?.querySelector("ol > li")
    oldest.current = row ? { row, y: endOf(row) } : null
  }

  // Where the last message was on the screen, seen right before anything changes
  const before = useRef<{ row: Element; y: number; typing: boolean } | null>(null)
  const lookBefore = () => {
    let row = scroller.current?.querySelector("ol")?.lastElementChild ?? null
    while (row?.hasAttribute("inert")) row = row.previousElementSibling
    before.current = row && { row, y: row.getBoundingClientRect().top, typing: !!thread.current?.querySelector("[data-typing]") }
  }
  const gliding = useRef<Glide | null>(null)
  /** Came in while the window was hidden: they come in once you look */
  const unseen = useRef<Element[]>([])
  const arrived = useRef(new WeakSet<Element>())
  const still = () => calm() || performance.now() - seen.current.openedAt < 700 // nothing moves while a chat opens
  /** Goes to the newest message. What was on the screen glides there from where it was. */
  const toEnd = (mine = false) => {
    const box = scroller.current
    const el = thread.current
    if (!box || !el || !edge.current) return
    const was = before.current
    before.current = null
    if (was) gliding.current?.cancel()
    // A message on its way in starts below its place: that part is not more page to scroll
    const clip = edge.current.style.overflow
    edge.current.style.overflow = "clip"
    box.scrollTop = box.scrollHeight
    edge.current.style.overflow = clip
    atEnd.current = true
    noteOldest()
    if (!was?.row.isConnected || still()) return
    const most = box.clientHeight * 0.7
    const by = Math.max(-most, Math.min(most, (was.y - was.row.getBoundingClientRect().top) / pageZoom()))
    if (Math.abs(by) >= 1) gliding.current = glide(el, box, edge.current, by, mine)
  }
  useLayoutEffect(() => {
    const box = scroller.current
    if (!box) return
    const prev = seen.current
    const first = prev.count === 0
    seen.current = { count, key: newestKey, openedAt: first && count > 0 && !prev.openedAt ? performance.now() : prev.openedAt }
    if (first) {
      before.current = null
      box.scrollTop = box.scrollHeight
      noteOldest()
      return
    }
    const top = oldest.current
    if (top?.row.isConnected && box.querySelector("ol > li") !== top.row) {
      before.current = null
      box.scrollTop += endOf(top.row) - top.y
      noteOldest()
      return
    }
    const isNew = count > prev.count && newestKey !== prev.key
    const was = before.current
    if (isNew && was?.row.isConnected && !still()) {
      const rows: Element[] = []
      for (let row = box.querySelector("ol")?.lastElementChild; row && row !== was.row && rows.length < 6; row = row.previousElementSibling) rows.push(row)
      rows.reverse().forEach((row, i) => {
        arrived.current.add(row)
        if (document.hidden) { unseen.current.push(row); return }
        const mine = row.hasAttribute("data-mine")
        arrive(row, mine, i === 0 && !mine && was.typing && !typing)
      })
    }
    if (atEnd.current || (isNew && lastMine)) toEnd(isNew && lastMine)
    else {
      before.current = null
      noteOldest()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the messages change, not on every render
  }, [count, newestKey, lastMine, typing, loading])
  // The bar above the text box takes room from the messages, and a quote can come in after its reply: the newest stays in view
  useLayoutEffect(() => {
    if (atEnd.current) toEnd()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
  }, [replying?.id, editing?.id, quotes, safe])
  useEffect(() => {
    const look = () => {
      if (document.hidden) return
      const rows = unseen.current.filter(row => row.isConnected).slice(-6)
      unseen.current = []
      const box = scroller.current
      if (!rows.length || !box || !thread.current || !edge.current || !atEnd.current || calm()) return
      const by = (rows[rows.length - 1].getBoundingClientRect().bottom - rows[0].getBoundingClientRect().top) / pageZoom()
      gliding.current?.cancel()
      gliding.current = glide(thread.current, box, edge.current, Math.min(by, box.clientHeight * 0.7), false)
      rows.forEach(row => arrive(row, row.hasAttribute("data-mine"), false))
    }
    document.addEventListener("visibilitychange", look)
    return () => document.removeEventListener("visibilitychange", look)
  }, [])
  // A photo takes more room once it has loaded
  useEffect(() => {
    const box = scroller.current
    if (!box) return
    const onLoad = (e: Event) => {
      const photo = e.target as HTMLElement
      const row = photo.closest?.("ol > li")
      const isNew = !!row && arrived.current.has(row) && photo.hasAttribute("data-photo") && !calm()
      if (isNew) {
        arrived.current.delete(row)
        photo.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: "ease-out" })
      }
      if (!atEnd.current) return
      const top = row?.getBoundingClientRect().top ?? 0
      box.scrollTop = box.scrollHeight
      const scrolled = row ? (top - row.getBoundingClientRect().top) / pageZoom() : 0
      let grown = photo.offsetHeight - PHOTO_ROOM
      if (Math.abs(grown - scrolled) < 2) grown = scrolled // exact, without the rounding. A short chat does not scroll.
      if (!isNew || grown < 1 || !thread.current || !edge.current) return
      const from = grown + (gliding.current?.offset() ?? 0)
      gliding.current?.cancel()
      gliding.current = glide(thread.current, box, edge.current, from, row.hasAttribute("data-mine"))
    }
    box.addEventListener("load", onLoad, true)
    return () => box.removeEventListener("load", onLoad, true)
  }, [])

  const onScroll = () => {
    const box = scroller.current
    if (!box) return
    const gap = box.scrollHeight - box.scrollTop - box.clientHeight
    atEnd.current = gap < 80
    setAway(gap > 320)
    setAwaySince(since => (gap < 80 ? null : since ?? messages[messages.length - 1]?.created_at ?? null))
    noteOldest()
    if (hasOlder && box.scrollTop < 600) onOlder()
  }

  return (
    <div ref={root} data-selecting={selecting || undefined} className="chat-view fixed inset-x-0 top-0 z-40 h-[100dvh] md:relative md:inset-auto md:z-auto md:h-full flex flex-col bg-white dark:bg-black overflow-hidden">
      {selecting ? (
        <header className="shrink-0 flex items-center gap-1 h-[60px] pl-1.5 pr-2 md:px-4 border-b border-[#eff3f4] dark:border-[#2f3336] animate-in fade-in duration-150">
          <button type="button" data-offline-ok onClick={stopSelecting} aria-label="Stop selecting" className={`${ICON_BUTTON} ${INK} hover:bg-black/[0.05] dark:hover:bg-white/[0.08]`}>
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
          <p role="status" aria-label={`${picked.length} selected`} className={`flex-1 pl-1 text-[17px] font-bold tabular-nums tracking-[-0.01em] ${INK}`}>{picked.length} selected</p>
          {pickedText && (
            <button type="button" data-offline-ok onClick={() => { copy(pickedText); stopSelecting() }} aria-label="Copy selected" title="Copy" className={`${ICON_BUTTON} ${INK} hover:bg-black/[0.05] dark:hover:bg-white/[0.08]`}>
              <Copy className="w-5 h-5" aria-hidden="true" />
            </button>
          )}
          {pickedMine.length > 0 && (
            <button type="button" onClick={() => onDelete(pickedMine, picked.length - pickedMine.length)} aria-label="Delete selected" title="Delete" className={`${ICON_BUTTON} text-[#d91c2a] dark:text-[#ff6b75] hover:bg-[#d91c2a]/10`}>
              <Trash2 className="w-5 h-5" aria-hidden="true" />
            </button>
          )}
        </header>
      ) : (
      <header className="shrink-0 flex items-center gap-1 h-[60px] pl-1.5 pr-2 md:px-4 border-b border-[#eff3f4] dark:border-[#2f3336]">
        <button type="button" data-offline-ok onClick={onBack} aria-label="Back to conversations" className={`md:hidden ${ICON_BUTTON} ${INK} hover:bg-black/[0.05] dark:hover:bg-white/[0.08]`}>
          <ArrowLeft className="w-5 h-5" aria-hidden="true" />
        </button>
        <Link href={`/profile/${person.id}`} className="min-w-0 flex-1 flex items-center gap-3 rounded-2xl py-1.5 pl-0.5 pr-2 active:opacity-70 transition-opacity">
          <span className="relative shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element -- avatars come from several hosts */}
            <img src={avatarOf(person)} alt="" className="w-10 h-10 rounded-full object-cover" />
            {online && <span className="absolute -bottom-px -right-px w-3 h-3 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-black" />}
          </span>
          <span className="min-w-0">
            <span className={`block truncate text-[16.5px] leading-5 font-bold tracking-[-0.01em] ${INK}`}>{person.full_name}</span>
            <span aria-live="polite" className={`block truncate text-[13px] leading-[18px] ${typing ? "text-violet-600 dark:text-violet-400 font-medium" : online ? "text-emerald-700 dark:text-emerald-400" : MUTED}`}>
              {typing ? "typing…" : online ? "Active now" : person.college || "Trackr student"}
            </span>
          </span>
        </Link>
        <div className="relative shrink-0">
          <button type="button" onClick={e => { setMenuButton(e.currentTarget); setMenu(v => !v) }} aria-label="Chat options" aria-expanded={menu} className={`${ICON_BUTTON} ${INK} hover:bg-black/[0.05] dark:hover:bg-white/[0.08]`}>
            <MoreVertical className="w-5 h-5" aria-hidden="true" />
          </button>
          {menu && !phone && <div className="fixed inset-0 z-40" onClick={closeMenu} />}
          <PostMenu open={menu} anchor={menuButton} onClose={closeMenu} label="Chat options" zIndex={210} items={[
            { key: "profile", label: "View profile", icon: <UserRound className="w-[19px] h-[19px]" />, onSelect: () => { setMenu(false); router.push(`/profile/${person.id}`) } },
            { key: "block", label: `Block ${person.full_name}`, danger: true, icon: <UserX className="w-[19px] h-[19px]" />, onSelect: () => { setMenu(false); setBlocking(true) } },
          ]} />
        </div>
      </header>
      )}

      {phone && <PostMenu open={heldOpen} anchor={held?.anchor} onClose={closeHeld} label="Message options" zIndex={210} items={heldItems} />}
      {heldOpen && !phone && <div className="fixed inset-0 z-40" onClick={closeHeld} onContextMenu={e => { e.preventDefault(); closeHeld() }} />}

      <ConfirmSheet
        open={blocking}
        onClose={() => setBlocking(false)}
        heading={`Block ${person.full_name}?`}
        body={blocking ? blockExplained() : ""}
        action="Block"
        zIndex={210}
        // Leave the chat once the sheet has closed: both step back in the browser's history
        onConfirm={() => { setBlocking(false); setTimeout(onBlock, 260) }}
      />

      <div className="relative flex-1 min-h-0">
        <div ref={scroller} onScroll={onScroll} className="h-full overflow-y-auto overscroll-contain no-scrollbar">
          <BeforeChange on={`${count}|${newestKey}|${typing}|${replying?.id}|${editing?.id}|${Object.keys(quotes).length}`} read={lookBefore} />
          <div ref={edge} className="min-h-full flex flex-col">
          <div ref={thread} className="flex-1 flex flex-col justify-end px-3 md:px-5 pb-3">
            {hasOlder
              ? <div className="grid place-items-center h-16" aria-label="Loading earlier messages"><Loader2 className={`w-5 h-5 animate-spin ${MUTED}`} /></div>
              : <PersonCard person={person} />}
            {!hasOlder && safe !== null && (
              <div className="pb-4">
                <LockLine onClick={onSafety}>
                  {safe
                    ? `Messages and photos are end-to-end encrypted. Only you and ${person.full_name} can read them.`
                    : `This chat isn't encrypted yet. It will be as soon as ${person.full_name} opens the new Trackr.`}
                </LockLine>
              </div>
            )}
            {loading ? (
              <ThreadSkeleton />
            ) : (
              <>
                {count === 0 ? (
                  <div className="flex flex-wrap justify-center gap-2 pb-6">
                    {STARTERS.map(s => (
                      <button key={s} type="button" onClick={() => setText(s)} className={`h-10 px-4 rounded-full border border-[#cfd9de] dark:border-[#3e4347] text-[14.5px] font-semibold cursor-pointer active:scale-[0.97] transition-transform hover:bg-[#f7f9f9] dark:hover:bg-[#16181c] ${INK}`}>
                        {s}
                      </button>
                    ))}
                  </div>
                ) : (
                  <Thread
                    messages={messages}
                    quotes={quotes}
                    leaving={leaving}
                    meId={meId}
                    name={person.full_name}
                    act={stable}
                    hold={hold}
                    pick={pick}
                    picked={selecting ? pickedIds : null}
                    heldId={heldOpen ? held?.message.id : undefined}
                    menu={phone || !heldOpen ? null : <PostMenu open onClose={closeHeld} label="Message options" alignLeft={heldNow?.sender_id !== meId} up={!!held && opensUp(held.anchor, heldItems.length)} items={heldItems} />}
                  />
                )}
              </>
            )}
            {typing && (
              <div data-typing className="chat-in mt-2 self-start flex items-center gap-1 h-10 px-4 rounded-[20px] rounded-bl-[6px] bg-[#eff3f4] dark:bg-[#202327]" aria-hidden="true">
                {[0, 150, 300].map(d => <span key={d} className="msg-dot w-[7px] h-[7px] rounded-full bg-[#8b98a5]" style={{ animationDelay: `${d}ms` }} />)}
              </div>
            )}
          </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" })}
          aria-label={fresh ? `${fresh} new ${fresh === 1 ? "message" : "messages"}. Go to newest message` : "Go to newest message"}
          inert={!away && !fresh}
          className={`absolute right-3 bottom-3 inline-flex items-center justify-center gap-1.5 min-w-10 h-10 ${fresh ? "pl-3 pr-3.5" : ""} rounded-full bg-white dark:bg-[#202327] border border-[#eff3f4] dark:border-[#2f3336] shadow-[0_6px_18px_-6px_rgba(15,20,25,0.35)] cursor-pointer transition-[opacity,transform] duration-200 ${fresh ? "text-violet-700 dark:text-violet-300" : INK} ${away || fresh ? "" : "opacity-0 translate-y-2"}`}
        >
          <ArrowDown className="w-5 h-5" aria-hidden="true" />
          {fresh > 0 && <span className="text-[14px] font-bold tabular-nums">{fresh} new</span>}
        </button>
      </div>

      <div inert={selecting} className={`shrink-0 transition-opacity duration-150 ${selecting ? "opacity-40" : ""}`}>
        <Composer
          name={person.full_name}
          text={text}
          setText={setText}
          uploading={uploading}
          editing={!!editing}
          about={editing || replying}
          aboutName={replying?.sender_id === meId ? "yourself" : person.full_name}
          onCancel={() => { if (editing) stopEditing(); else setReplyId(null) }}
          onSend={send}
          onTyping={onTyping}
          onPickImage={file => { onPickImage(file, replying?.id); setReplyId(null) }}
        />
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */

function PersonCard({ person }: { person: ChatPerson }) {
  return (
    <div className="flex flex-col items-center text-center pt-8 pb-7">
      {/* eslint-disable-next-line @next/next/no-img-element -- avatars come from several hosts */}
      <img src={avatarOf(person)} alt="" className="w-[76px] h-[76px] rounded-full object-cover" />
      <p className={`mt-3 text-[20px] leading-6 font-extrabold tracking-[-0.015em] ${INK}`}>{person.full_name}</p>
      <p className={`mt-0.5 max-w-[280px] text-[14.5px] leading-5 ${MUTED}`}>{person.college || "Trackr student"}</p>
      <Link href={`/profile/${person.id}`} className={`mt-3.5 inline-flex items-center h-9 px-4 rounded-full bg-[#eff3f4] dark:bg-[#202327] text-[14px] font-bold active:scale-[0.97] transition-transform ${INK}`}>
        View profile
      </Link>
    </div>
  )
}

type Actions = {
  retry: (m: ChatMessage) => void
  reply: (m: ChatMessage) => void
  openImage: (url: string) => void
  showQuoted: (m: ChatMessage) => void
  /** What the lock means */
  safety: () => void
}

/** The message being answered: inside a bubble, and above the text box */
function Quote({ message: m, title, onViolet }: { message: ChatMessage; title: string; onViolet?: boolean }) {
  const image = chatImage(m.content)
  return (
    <span className="flex items-center gap-2.5 min-w-0">
      <span className="min-w-0 flex-1">
        <span className={`block truncate text-[13px] leading-[18px] font-bold ${onViolet ? "text-white" : "text-violet-700 dark:text-violet-300"}`}>{title}</span>
        <span className={`block truncate text-[14px] leading-[19px] ${onViolet ? "text-white/85" : MUTED}`}>{messagePreview(m.content).replace(/\s+/g, " ")}</span>
      </span>
      {image && <ChatPhoto url={image} width={128} className="w-9 h-9 rounded-lg object-cover shrink-0" />}
    </span>
  )
}

const Thread = memo(function Thread({ messages, quotes, leaving, meId, name, act, hold, pick, picked, heldId, menu }: {
  messages: ChatMessage[]
  quotes: Record<string, ChatMessage>
  leaving: Set<string>
  meId?: string
  /** The other person */
  name: string
  act: Actions
  hold: (m: ChatMessage, anchor: Element) => void
  pick: (m: ChatMessage) => void
  /** While selecting: the selected messages */
  picked: Set<string> | null
  /** The message whose options are open */
  heldId?: string
  /** Computers: the options, shown next to that message */
  menu: React.ReactNode
}) {
  const [openId, setOpenId] = useState<string | null>(null) // tapped bubble: shows its time
  const onTap = useCallback((key: string) => setOpenId(id => (id === key ? null : key)), [])
  return (
    <ol data-offline-ok className="flex flex-col">
      {messages.map((m, i) => {
        const at = new Date(m.created_at)
        const prev = messages[i - 1]
        const next = messages[i + 1]
        const joins = (a?: ChatMessage, b?: ChatMessage) =>
          !!a && !!b && a.sender_id === b.sender_id && Math.abs(+new Date(a.created_at) - +new Date(b.created_at)) < GROUP_GAP && sameDay(new Date(a.created_at), new Date(b.created_at))
        const key = m.client_id || m.id
        return (
          <li key={key} data-message={m.id} data-mine={m.sender_id === meId || undefined} inert={leaving.has(m.id)} className={`relative flex flex-col ${leaving.has(m.id) ? "chat-out" : ""}`}>
            <div className="flex flex-col">
            {(!prev || !sameDay(at, new Date(prev.created_at))) && (
              <p className={`self-center mt-4 mb-1 text-[12.5px] font-semibold ${MUTED}`}>{dayLabel(at)}</p>
            )}
            <div className={`relative flex flex-col ${joins(prev, m) ? "mt-[3px]" : "mt-3"}`}>
              <span data-flash aria-hidden="true" className={`absolute -inset-x-3 md:-inset-x-5 -inset-y-[1.5px] pointer-events-none ${picked?.has(m.id) ? "bg-violet-500/15" : ""}`} />
              <div inert={!!picked} className={`relative flex flex-col transition-[padding] duration-200 ${picked && m.sender_id !== meId ? "pl-9" : ""}`}>
                <Bubble
                  message={m}
                  mine={m.sender_id === meId}
                  quoted={m.reply_to ? quotes[m.reply_to] : undefined}
                  quotedName={m.reply_to && quotes[m.reply_to]?.sender_id === meId ? "You" : name}
                  joinsPrev={joins(prev, m)}
                  joinsNext={joins(m, next)}
                  showTime={!joins(m, next) || openId === key || m.status === "error" || !!m.edited_at}
                  onTap={onTap}
                  act={act}
                  hold={hold}
                  held={heldId === m.id}
                  menu={heldId === m.id ? menu : null}
                />
              </div>
              {picked && isSaved(m) && (
                <button type="button" role="checkbox" aria-checked={picked.has(m.id)} aria-label={`${m.sender_id === meId ? "You" : name}: ${messagePreview(m.content)}`} onClick={() => pick(m)} className="absolute -inset-x-3 md:-inset-x-5 -inset-y-[1.5px] flex items-center pl-3 md:pl-5 cursor-pointer">
                  <span aria-hidden="true" className={`grid place-items-center w-[22px] h-[22px] rounded-full animate-in fade-in zoom-in-75 duration-200 ${picked.has(m.id) ? "bg-violet-600 text-white" : "border-2 border-[#8b98a5] bg-white dark:bg-black"}`}>
                    {picked.has(m.id) && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                  </span>
                </button>
              )}
            </div>
            </div>
          </li>
        )
      })}
    </ol>
  )
})

/** Remembered, so that a new message draws one bubble and not the whole chat */
const Bubble = memo(function Bubble({ message: m, mine, quoted, quotedName, joinsPrev, joinsNext, showTime, onTap: tapped, act, hold, held, menu }: {
  message: ChatMessage
  mine: boolean
  quoted?: ChatMessage
  quotedName: string
  joinsPrev: boolean
  joinsNext: boolean
  showTime: boolean
  onTap: (key: string) => void
  act: Actions
  hold: (m: ChatMessage, anchor: Element) => void
  held: boolean
  menu: React.ReactNode
}) {
  const [broken, setBroken] = useState(false)
  const onTap = () => tapped(m.client_id || m.id)
  const image = chatImage(m.content)
  const contact = image ? null : parseContact(m.content)
  const failed = m.status === "error" && !m.waiting
  const locked = isLocked(m.content)
  const big = !image && !contact && !quoted && isBigEmoji(m.content)

  // Bubbles sent together lean into each other on the sender's side
  const corners = mine
    ? `${joinsPrev ? "rounded-tr-[6px]" : ""} ${joinsNext ? "rounded-br-[6px]" : ""}`
    : `${joinsPrev ? "rounded-tl-[6px]" : ""} ${joinsNext ? "rounded-bl-[6px]" : ""}`
  const fill = failed
    ? "bg-rose-100 dark:bg-rose-950/60 text-rose-950 dark:text-rose-100"
    : mine
      ? "bg-violet-600 text-white"
      : `bg-[#eff3f4] dark:bg-[#202327] ${INK}`

  // Not on its way right now
  const options = m.status !== "sending"
  const body = useRef<HTMLDivElement>(null)
  const more = useRef<HTMLButtonElement>(null)
  const press = useRef({ timer: 0, x: 0, y: 0, done: false })
  const letGo = () => clearTimeout(press.current.timer)
  // Phones: pull a message to the right to answer it
  const pull = useRef<HTMLDivElement>(null)
  const pulled = useRef(-1) // -1: not pulling
  const arrow = useRef<HTMLSpanElement>(null) // not drawn until this message is pulled: there is one per message
  const maySwipe = options && isSaved(m)
  const pullTo = (x: number, smooth: boolean) => {
    const el = pull.current
    if (!el) return
    el.style.transition = smooth ? "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)" : "none"
    el.style.transform = x ? `translate3d(${x}px, 0, 0)` : ""
    el.style.setProperty("--pull", String(Math.min(1, x / PULL)))
  }
  const endPull = (answer: boolean) => {
    if (pulled.current < 0) return
    const far = pulled.current >= PULL
    pulled.current = -1
    pullTo(0, true)
    if (answer && far) act.reply(m)
  }
  useEffect(() => letGo, [])
  const open = () => { const at = more.current?.offsetParent ? more.current : body.current; if (at) hold(m, at) }
  // iPhones don't report a long press, so it is timed here; other phones and computers send `contextmenu` as well
  const holding = options ? {
    onPointerDown: (e: React.PointerEvent) => {
      letGo()
      press.current.done = false
      pulled.current = -1
      if (e.pointerType === "mouse") return
      press.current = { x: e.clientX, y: e.clientY, done: false, timer: window.setTimeout(() => { press.current.done = true; navigator.vibrate?.(10); swallowTap(); open() }, 420) }
    },
    onPointerMove: (e: React.PointerEvent) => {
      const z = pageZoom()
      const dx = (e.clientX - press.current.x) / z
      const dy = (e.clientY - press.current.y) / z
      if (Math.hypot(dx, dy) > 8) letGo()
      if (e.pointerType === "mouse" || !maySwipe || press.current.done) return
      if (pulled.current < 0) {
        if (dx < 10 || Math.abs(dy) > dx * 0.7) return
        swallowTap()
        if (arrow.current) arrow.current.style.display = "grid"
        e.currentTarget.setPointerCapture(e.pointerId)
      }
      const x = Math.max(0, dx - 10)
      const next = x < PULL ? x : PULL + (x - PULL) * 0.25
      if (next >= PULL && pulled.current < PULL) navigator.vibrate?.(8)
      pulled.current = next
      pullTo(next, false)
    },
    onPointerUp: () => { letGo(); endPull(true) },
    onPointerCancel: () => { letGo(); endPull(false) },
    onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); letGo(); if (!press.current.done) { press.current.done = true; open() } },
  } : {}

  const quote = quoted && (
    <button type="button" onClick={e => { e.stopPropagation(); act.showQuoted(quoted) }} aria-label={`Go to the message from ${quotedName}`} className={`block w-full min-w-[120px] text-left rounded-[14px] px-2.5 py-1.5 cursor-pointer ${mine || failed ? "bg-white/[0.17]" : "bg-black/[0.05] dark:bg-white/[0.07]"} ${failed ? "bg-black/[0.05]" : ""}`}>
      <Quote message={quoted} title={quotedName} onViolet={mine && !failed} />
    </button>
  )

  return (
    <div data-bubble className={`flex flex-col max-w-[82%] md:max-w-[68%] ${mine ? "self-end items-end origin-bottom-right" : "self-start items-start origin-bottom-left"}`}>
      <div ref={pull} className={`group relative flex flex-col max-w-full ${contact ? "w-full" : ""} ${mine ? "items-end" : "items-start"}`}>
      {maySwipe && (
        <span ref={arrow} aria-hidden="true" className="hidden absolute right-full top-1/2 -mt-[15px] mr-2.5 place-items-center w-[30px] h-[30px] rounded-full bg-[#eff3f4] dark:bg-[#202327] text-violet-600 dark:text-violet-400 opacity-(--pull,0) scale-(--pull,0)">
          <Reply className="w-4 h-4" />
        </span>
      )}
      {options && (
        <div className={`hidden md:flex absolute inset-y-0 items-center ${mine ? "right-full pr-1.5" : "left-full pl-1.5"} ${held ? "" : "opacity-0 group-hover:opacity-100 focus-within:opacity-100"}`}>
          <div className="relative">
            <button ref={more} type="button" onClick={open} aria-label="Message options" aria-haspopup="menu" aria-expanded={held} className={`grid place-items-center w-8 h-8 rounded-full cursor-pointer hover:bg-black/[0.05] dark:hover:bg-white/[0.08] ${MUTED}`}>
              <MoreVertical className="w-[18px] h-[18px]" aria-hidden="true" />
            </button>
            {menu}
          </div>
        </div>
      )}
      <div ref={body} data-body {...holding} className={`flex flex-col max-w-full ${contact ? "w-full" : ""} ${mine ? "items-end" : "items-start"} ${maySwipe ? "touch-pan-y" : ""} ${options ? "max-md:select-none max-md:[-webkit-touch-callout:none] transition-opacity duration-150" : ""} ${held ? "opacity-70" : ""}`}>
      {quote && (image || contact) && <div className={`max-w-[300px] w-full mb-[3px] rounded-[16px] p-1 ${fill}`}>{quote}</div>}
      {image ? (
        broken ? (
          <div className={`flex items-center gap-2 h-11 px-4 rounded-[20px] text-[14px] bg-[#eff3f4] dark:bg-[#202327] ${MUTED}`}>
            <ImageIcon className="w-4 h-4" aria-hidden="true" /> Photo unavailable
          </div>
        ) : (
          <button type="button" onClick={() => act.openImage(image)} aria-label="Open photo" className={`block overflow-hidden rounded-[20px] bg-[#eff3f4] dark:bg-[#202327] cursor-pointer active:opacity-90 ${corners}`}>
            <ChatPhoto url={image} width={1080} waiting={<span className="block w-[200px]" style={{ height: PHOTO_ROOM }} />} alt="Shared photo" data-photo loading="lazy" decoding="async" onError={() => setBroken(true)} className="block max-h-[320px] min-h-[120px] min-w-[140px] w-auto max-w-full object-cover" />
          </button>
        )
      ) : locked ? (
        <button type="button" onClick={act.safety} className={`flex max-w-full items-center gap-2 rounded-[20px] px-3.5 py-2 text-left text-[15px] leading-[1.35] cursor-pointer ${corners} bg-[#eff3f4] dark:bg-[#202327] ${MUTED}`}>
          <Lock className="h-4 w-4 shrink-0" aria-hidden="true" /> Can&apos;t be opened on this device
        </button>
      ) : contact ? (
        <div className={`w-full min-w-[230px] rounded-[20px] ${corners} ${fill} px-4 pt-3 pb-3.5`}>
          <p className={`flex items-center gap-1.5 text-[13px] font-semibold ${mine ? "text-white/85" : "text-violet-700 dark:text-violet-300"}`}>
            <Mail className="w-[15px] h-[15px]" aria-hidden="true" /> {mine ? "Sent from Contact" : "From your Contact page"}
          </p>
          <p className="mt-1.5 text-[16px] leading-[1.4] whitespace-pre-wrap [overflow-wrap:anywhere]">{contact.message}</p>
          {contact.email && (
            <a href={`mailto:${contact.email}`} className={`mt-2 block truncate text-[13px] underline-offset-2 hover:underline ${mine ? "text-white/85" : MUTED}`}>{contact.email}</a>
          )}
        </div>
      ) : big ? (
        <button type="button" onClick={onTap} className="px-1 text-[40px] leading-[1.15] cursor-default">{m.content.trim()}</button>
      ) : (
        <div onClick={onTap} className={`max-w-full rounded-[20px] px-3.5 py-2 text-[16px] leading-[1.4] whitespace-pre-wrap [overflow-wrap:anywhere] ${corners} ${fill}`}>
          {quote && <div className="-mx-2 -mt-0.5 mb-1.5 whitespace-normal">{quote}</div>}
          <Linked text={m.content} onViolet={mine && !failed} />
        </div>
      )}
      </div>
      </div>

      {showTime && (
        <div data-time className={`flex items-center gap-1 mt-1 px-1.5 text-[12px] leading-4 tabular-nums ${MUTED}`}>
          {m.status === "error" ? (
            <button type="button" onClick={() => act.retry(m)} className={`inline-flex items-center gap-1 -my-1 py-1 font-semibold cursor-pointer ${m.waiting ? MUTED : "text-rose-700 dark:text-rose-400"}`}>
              <RotateCw className="w-3 h-3" aria-hidden="true" /> {m.waiting ? "Waiting for internet" : "Not sent. Try again"}
            </button>
          ) : (
            <>
              {m.edited_at && <span title={new Date(m.edited_at).toLocaleString()}>Edited ·</span>}
              <time dateTime={m.created_at}>{timeLabel(new Date(m.created_at))}</time>
              {mine && (m.status === "sending"
                ? <Loader2 className="w-3 h-3 animate-spin" aria-label="Sending" />
                : m.is_read
                  ? <CheckCheck className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" aria-label="Read" />
                  : <Check className="w-3.5 h-3.5" aria-label="Sent" />)}
            </>
          )}
        </div>
      )}
    </div>
  )
})

function ThreadSkeleton() {
  const bar = "skeleton-soft rounded-[20px] bg-[#eff3f4] dark:bg-[#202327] animate-pulse"
  return (
    <div className="flex flex-col gap-2.5" aria-label="Loading messages" role="status">
      <div className={`${bar} self-start h-10 w-44`} />
      <div className={`${bar} self-start h-16 w-60`} />
      <div className={`${bar} self-end h-10 w-52`} />
      <div className={`${bar} self-start h-10 w-36`} />
      <div className={`${bar} self-end h-14 w-56`} />
    </div>
  )
}

/* ------------------------------------------------------------------ */

function Composer({ name, text, setText, uploading, editing, about, aboutName, onCancel, onSend, onTyping, onPickImage }: {
  name: string
  text: string
  setText: React.Dispatch<React.SetStateAction<string>>
  uploading: boolean
  /** The text belongs to a message that was already sent */
  editing: boolean
  /** The message being edited or answered */
  about?: ChatMessage
  aboutName: string
  onCancel: () => void
  onSend: (text: string) => void
  onTyping: () => void
  onPickImage: (file: File) => void
}) {
  const input = useRef<HTMLTextAreaElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const lastTyping = useRef(0)
  const [emoji, setEmoji] = useState(false)
  const ready = text.trim().length > 0

  useLayoutEffect(() => {
    const el = input.current
    if (!el) return
    el.style.height = "auto"
    el.style.height = `${Math.min(el.scrollHeight, 126)}px`
  }, [text])

  useEffect(() => {
    if (!emoji) return
    const close = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setEmoji(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setEmoji(false) }
    document.addEventListener("pointerdown", close)
    document.addEventListener("keydown", esc)
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", esc) }
  }, [emoji])

  const send = () => {
    if (!ready) return
    onSend(text.trim())
    setEmoji(false)
  }
  // Editing starts with the cursor after the last word
  useEffect(() => {
    const el = input.current
    if (editing && el) { el.setSelectionRange(el.value.length, el.value.length); el.scrollTop = el.scrollHeight }
  }, [editing, about?.id])
  // Taps on the buttons must not take focus from the text, or the keyboard drops
  const keepFocus = (e: React.MouseEvent) => e.preventDefault()
  const tool = `${ICON_BUTTON} text-violet-600 dark:text-violet-400 hover:bg-violet-600/10`

  return (
    <div ref={box} className="relative shrink-0 px-2.5 md:px-4 pt-2 pb-[max(0.625rem,env(safe-area-inset-bottom,0px))] bg-white dark:bg-black">
      {emoji && (
        <div role="group" aria-label="Emoji" className="chat-in absolute left-2.5 right-2.5 md:left-4 md:right-auto bottom-full mb-1 grid grid-cols-6 gap-1 p-2 rounded-[22px] bg-white dark:bg-[#16181c] border border-[#eff3f4] dark:border-[#2f3336] shadow-[0_12px_32px_-12px_rgba(15,20,25,0.35)] md:w-[320px]">
          {EMOJIS.map(e => (
            <button key={e} type="button" onMouseDown={keepFocus} onClick={() => setText(t => t + e)} className="grid place-items-center h-11 rounded-2xl text-[24px] cursor-pointer hover:bg-[#f7f9f9] dark:hover:bg-[#202327] active:scale-90 transition-transform">
              {e}
            </button>
          ))}
        </div>
      )}
      {about && (
        <div className="chat-in flex items-center gap-2 pl-3 pb-2 pr-0.5">
          <span aria-hidden="true" className="shrink-0 text-violet-600 dark:text-violet-400">{editing ? <Pencil className="w-[18px] h-[18px]" /> : <Reply className="w-5 h-5" />}</span>
          <div className="min-w-0 flex-1 pl-1"><Quote message={about} title={editing ? "Edit message" : `Reply to ${aboutName}`} /></div>
          <button type="button" data-offline-ok onMouseDown={keepFocus} onClick={onCancel} aria-label={editing ? "Stop editing" : "Don't reply"} className={`${ICON_BUTTON} ${MUTED} hover:bg-black/[0.05] dark:hover:bg-white/[0.08]`}>
            <X className="w-[19px] h-[19px]" aria-hidden="true" />
          </button>
        </div>
      )}
      <div className="flex items-end gap-0.5 rounded-[26px] bg-[#eff3f4] dark:bg-[#202327] p-1.5">
        <input ref={file} type="file" hidden accept="image/jpeg,image/png,image/webp,image/jpg" onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onPickImage(f) }} />
        {!editing && (
          <button type="button" onMouseDown={keepFocus} onClick={() => file.current?.click()} disabled={uploading} aria-label="Attach photo" className={tool}>
            {uploading ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> : <ImageIcon className="w-[21px] h-[21px]" aria-hidden="true" />}
          </button>
        )}
        <button type="button" onMouseDown={keepFocus} onClick={() => setEmoji(v => !v)} aria-label="Insert emoji" aria-expanded={emoji} className={`${tool} ${emoji ? "bg-violet-600/10" : ""}`}>
          <Smile className="w-[21px] h-[21px]" aria-hidden="true" />
        </button>
        <textarea
          ref={input}
          data-chat-input
          rows={1}
          value={text}
          enterKeyHint="send"
          onChange={e => {
            setText(e.target.value)
            setEmoji(false)
            if (Date.now() - lastTyping.current > 1200) { lastTyping.current = Date.now(); onTyping() }
          }}
          onKeyDown={e => { if (e.key === "Escape" && about && !emoji) { e.stopPropagation(); onCancel() } else if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send() } }}
          onPaste={e => {
            const picture = [...e.clipboardData.files].find(f => f.type.startsWith("image/"))
            if (picture && !editing && !uploading) { e.preventDefault(); onPickImage(picture) }
          }}
          maxLength={5000}
          placeholder="Message"
          aria-label={`Message ${name}`}
          className={`flex-1 min-w-0 self-center px-1.5 py-2 bg-transparent text-[16px] leading-[22px] outline-none resize-none no-scrollbar caret-violet-600 placeholder:text-[#536471] dark:placeholder:text-[#8b9096] ${INK}`}
        />
        <button
          type="button"
          onMouseDown={keepFocus}
          onClick={send}
          disabled={!ready}
          data-offline-ok={editing ? undefined : true}
          aria-label={editing ? "Save edit" : "Send message"}
          className={`${ICON_BUTTON} transition-[background-color,color,transform] ${ready ? "bg-violet-600 hover:bg-violet-700 text-white" : "text-[#8b98a5] cursor-default"}`}
        >
          {editing ? <Check className="w-[21px] h-[21px]" strokeWidth={2.6} aria-hidden="true" /> : <ArrowUp className="w-[21px] h-[21px]" strokeWidth={2.4} aria-hidden="true" />}
        </button>
      </div>
    </div>
  )
}
