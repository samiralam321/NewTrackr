'use client'

/**
 * One open conversation: header, messages and composer.
 * The composer keeps its own text and the messages are memoised, so typing never redraws the thread.
 */

import { smallImage } from "@/lib/small-image"
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { ArrowDown, ArrowLeft, ArrowUp, Check, CheckCheck, ImageIcon, Loader2, Mail, MoreVertical, RotateCw, Smile, Trash2, UserRound, UserX, Copy } from "lucide-react"
import { useRouter } from "next/navigation"
import { PostMenu, opensUp, useIsPhone, type PostMenuItem } from "@/components/dashboard/post-menu"
import { ConfirmSheet } from "@/components/ui/ask-sheets"
import { blockExplained } from "@/lib/post-actions"
import { showToast } from "@/lib/toast"
import { stillAvatar } from "@/lib/still-avatar"
import { pageZoom } from "@/lib/layout-width"
import { chatImage, parseContact } from "@/lib/chat-message"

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

/** One to three emoji and nothing else: shown large, without a bubble */
const isBigEmoji = (s: string) => /^(?:\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier}|\u200D\p{Extended_Pictographic})*\s*){1,3}$/u.test(s.trim())

/* ------------------------------------------------------------------ */

export function ChatView({
  person, meId, messages, loading, online, typing, uploading, hasOlder,
  onOlder, onBack, onSend, onTyping, onPickImage, onRetry, onOpenImage, onBlock, onDelete,
}: {
  person: ChatPerson
  meId?: string
  messages: ChatMessage[]
  loading: boolean
  online: boolean
  typing: boolean
  uploading: boolean
  /** Earlier messages exist that are not loaded yet */
  hasOlder: boolean
  onOlder: () => void
  onBack: () => void
  onSend: (text: string) => void
  onTyping: () => void
  onPickImage: (file: File) => void
  onRetry: (m: ChatMessage) => void
  onBlock: () => void
  /** Asks first, then deletes a message you sent */
  onDelete: (m: ChatMessage) => void
  onOpenImage: (url: string) => void
}) {
  const root = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const atEnd = useRef(true)
  const [away, setAway] = useState(false)
  const [text, setText] = useState("")

  // Handlers change on every render of the page; the thread only needs the latest ones
  const router = useRouter()
  const phone = useIsPhone()
  const [menu, setMenu] = useState(false)
  const [menuButton, setMenuButton] = useState<Element | null>(null)
  const [blocking, setBlocking] = useState(false)
  const closeMenu = useCallback(() => setMenu(false), [])
  const handlers = useRef({ onRetry, onOpenImage })
  useEffect(() => { handlers.current = { onRetry, onOpenImage } })
  // The options of one of your own messages: hold it on a phone, ⋮ or right click on a computer
  const [held, setHeld] = useState<{ message: ChatMessage; anchor: Element } | null>(null)
  const [heldOpen, setHeldOpen] = useState(false)
  const closeHeld = useCallback(() => setHeldOpen(false), [])
  const hold = useCallback((message: ChatMessage, anchor: Element) => { setHeld({ message, anchor }); setHeldOpen(true) }, [])
  const heldText = held && !chatImage(held.message.content) ? parseContact(held.message.content)?.message ?? held.message.content : null
  const heldItems: PostMenuItem[] = held ? [
    ...(heldText ? [{
      key: "copy", label: "Copy text", icon: <Copy className="w-[19px] h-[19px]" />,
      onSelect: () => {
        closeHeld()
        navigator.clipboard.writeText(heldText).then(() => showToast({ text: "Text copied" }), () => showToast({ text: "Your browser didn't allow copying.", tone: "error" }))
      },
    }] : []),
    { key: "delete", label: heldText ? "Delete message" : "Delete photo", danger: true, icon: <Trash2 className="w-[19px] h-[19px]" />, onSelect: () => { closeHeld(); onDelete(held.message) } },
  ] : []
  const stable = useMemo(() => ({
    retry: (m: ChatMessage) => handlers.current.onRetry(m),
    openImage: (url: string) => handlers.current.onOpenImage(url),
  }), [])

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
  const lastMine = count > 0 && messages[count - 1].sender_id === meId
  const seen = useRef(0)
  // The first message on the page and where it ended, so that loading earlier ones above it does not move it (its
  // end: the date above it can go away when the earlier ones are from the same day)
  const oldest = useRef<{ row: Element; y: number } | null>(null)
  const noteOldest = () => {
    const row = scroller.current?.querySelector("ol > li")
    oldest.current = row ? { row, y: row.getBoundingClientRect().bottom } : null
  }
  useLayoutEffect(() => {
    const box = scroller.current
    if (!box) return
    const first = seen.current === 0
    seen.current = count
    const was = oldest.current
    const added = !first && !!was?.row.isConnected && box.querySelector("ol > li") !== was.row
    if (added) box.scrollTop += was.row.getBoundingClientRect().bottom - was.y
    noteOldest()
    if (added) return
    if (first) box.scrollTop = box.scrollHeight
    else if (atEnd.current || lastMine) box.scrollTo({ top: box.scrollHeight, behavior: "smooth" })
  }, [count, lastMine, typing, loading])

  const onScroll = () => {
    const box = scroller.current
    if (!box) return
    const gap = box.scrollHeight - box.scrollTop - box.clientHeight
    atEnd.current = gap < 80
    setAway(gap > 320)
    noteOldest()
    if (hasOlder && box.scrollTop < 600) onOlder()
  }

  return (
    <div ref={root} className="chat-view fixed inset-x-0 top-0 z-40 h-[100dvh] md:relative md:inset-auto md:z-auto md:h-full flex flex-col bg-white dark:bg-black overflow-hidden">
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
          <div className="min-h-full flex flex-col justify-end px-3 md:px-5 pb-3">
            {hasOlder
              ? <div className="grid place-items-center h-16" aria-label="Loading earlier messages"><Loader2 className={`w-5 h-5 animate-spin ${MUTED}`} /></div>
              : <PersonCard person={person} />}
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
                  <Thread messages={messages} meId={meId} retry={stable.retry} openImage={stable.openImage} hold={hold} heldId={heldOpen ? held?.message.id : undefined} menu={phone ? null : <PostMenu open onClose={closeHeld} label="Message options" up={!!held && opensUp(held.anchor, 2)} items={heldItems} />} />
                )}
              </>
            )}
            {typing && (
              <div className="chat-in mt-2 self-start flex items-center gap-1 h-10 px-4 rounded-[20px] rounded-bl-[6px] bg-[#eff3f4] dark:bg-[#202327]" aria-hidden="true">
                {[0, 150, 300].map(d => <span key={d} className="msg-dot w-[7px] h-[7px] rounded-full bg-[#8b98a5]" style={{ animationDelay: `${d}ms` }} />)}
              </div>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" })}
          aria-label="Go to newest message"
          inert={!away}
          className={`absolute right-3 bottom-3 grid place-items-center w-10 h-10 rounded-full bg-white dark:bg-[#202327] border border-[#eff3f4] dark:border-[#2f3336] shadow-[0_6px_18px_-6px_rgba(15,20,25,0.35)] cursor-pointer transition-[opacity,transform] duration-200 ${INK} ${away ? "" : "opacity-0 translate-y-2"}`}
        >
          <ArrowDown className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      <Composer name={person.full_name} text={text} setText={setText} uploading={uploading} onSend={onSend} onTyping={onTyping} onPickImage={onPickImage} />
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

const Thread = memo(function Thread({ messages, meId, retry, openImage, hold, heldId, menu }: {
  messages: ChatMessage[]
  meId?: string
  retry: (m: ChatMessage) => void
  openImage: (url: string) => void
  hold: (m: ChatMessage, anchor: Element) => void
  /** The message whose options are open */
  heldId?: string
  /** Computers: the options, shown next to that message */
  menu: React.ReactNode
}) {
  const [openId, setOpenId] = useState<string | null>(null) // tapped bubble: shows its time
  return (
    <ol className="flex flex-col">
      {messages.map((m, i) => {
        const at = new Date(m.created_at)
        const prev = messages[i - 1]
        const next = messages[i + 1]
        const joins = (a?: ChatMessage, b?: ChatMessage) =>
          !!a && !!b && a.sender_id === b.sender_id && Math.abs(+new Date(a.created_at) - +new Date(b.created_at)) < GROUP_GAP && sameDay(new Date(a.created_at), new Date(b.created_at))
        const key = m.client_id || m.id
        return (
          <li key={key} className="flex flex-col">
            {(!prev || !sameDay(at, new Date(prev.created_at))) && (
              <p className={`self-center mt-4 mb-1 text-[12.5px] font-semibold ${MUTED}`}>{dayLabel(at)}</p>
            )}
            <Bubble
              message={m}
              mine={m.sender_id === meId}
              joinsPrev={joins(prev, m)}
              joinsNext={joins(m, next)}
              showTime={!joins(m, next) || openId === key || m.status === "error"}
              onTap={() => setOpenId(id => (id === key ? null : key))}
              retry={retry}
              openImage={openImage}
              hold={hold}
              held={heldId === m.id}
              menu={heldId === m.id ? menu : null}
            />
          </li>
        )
      })}
    </ol>
  )
})

function Bubble({ message: m, mine, joinsPrev, joinsNext, showTime, onTap, retry, openImage, hold, held, menu }: {
  message: ChatMessage
  mine: boolean
  joinsPrev: boolean
  joinsNext: boolean
  showTime: boolean
  onTap: () => void
  retry: (m: ChatMessage) => void
  openImage: (url: string) => void
  hold: (m: ChatMessage, anchor: Element) => void
  held: boolean
  menu: React.ReactNode
}) {
  const [broken, setBroken] = useState(false)
  const image = chatImage(m.content)
  const contact = image ? null : parseContact(m.content)
  const failed = m.status === "error"
  const big = !image && !contact && isBigEmoji(m.content)

  // Bubbles sent together lean into each other on the sender's side
  const corners = mine
    ? `${joinsPrev ? "rounded-tr-[6px]" : ""} ${joinsNext ? "rounded-br-[6px]" : ""}`
    : `${joinsPrev ? "rounded-tl-[6px]" : ""} ${joinsNext ? "rounded-bl-[6px]" : ""}`
  const fill = failed
    ? "bg-rose-100 dark:bg-rose-950/60 text-rose-950 dark:text-rose-100"
    : mine
      ? "bg-violet-600 text-white"
      : `bg-[#eff3f4] dark:bg-[#202327] ${INK}`

  // Yours, and not on its way right now
  const mayDelete = mine && m.status !== "sending"
  const body = useRef<HTMLDivElement>(null)
  const press = useRef({ timer: 0, x: 0, y: 0, done: false })
  const letGo = () => clearTimeout(press.current.timer)
  useEffect(() => letGo, [])
  const open = () => { if (body.current) hold(m, body.current) }
  // iPhones don't report a long press, so it is timed here; other phones and computers send `contextmenu` as well
  const holding = mayDelete ? {
    onPointerDown: (e: React.PointerEvent) => {
      letGo()
      press.current.done = false
      if (e.pointerType === "mouse") return
      press.current = { x: e.clientX, y: e.clientY, done: false, timer: window.setTimeout(() => { press.current.done = true; navigator.vibrate?.(10); swallowTap(); open() }, 420) }
    },
    onPointerMove: (e: React.PointerEvent) => { if (Math.hypot(e.clientX - press.current.x, e.clientY - press.current.y) > 8) letGo() },
    onPointerUp: letGo,
    onPointerCancel: letGo,
    onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); letGo(); if (!press.current.done) { press.current.done = true; open() } },
  } : {}

  return (
    <div className={`flex flex-col max-w-[82%] md:max-w-[68%] ${mine ? "self-end items-end" : "self-start items-start"} ${joinsPrev ? "mt-[3px]" : "mt-3"} ${(m.client_id || m.id).startsWith("temp-") ? "chat-in" : ""}`}>
      <div className={`group relative flex flex-col max-w-full ${contact ? "w-full" : ""} ${mine ? "items-end" : "items-start"}`}>
      {mayDelete && (
        <div className={`hidden md:flex absolute inset-y-0 right-full items-center pr-1.5 ${held ? "" : "opacity-0 group-hover:opacity-100 focus-within:opacity-100"}`}>
          <div className="relative">
            <button type="button" onClick={open} aria-label="Message options" aria-haspopup="menu" aria-expanded={held} className={`grid place-items-center w-8 h-8 rounded-full cursor-pointer hover:bg-black/[0.05] dark:hover:bg-white/[0.08] ${MUTED}`}>
              <MoreVertical className="w-[18px] h-[18px]" aria-hidden="true" />
            </button>
            {menu}
          </div>
        </div>
      )}
      <div ref={body} {...holding} className={`flex flex-col max-w-full ${contact ? "w-full" : ""} ${mine ? "items-end" : "items-start"} ${mayDelete ? "max-md:select-none max-md:[-webkit-touch-callout:none] transition-opacity duration-150" : ""} ${held ? "opacity-70" : ""}`}>
      {image ? (
        broken ? (
          <div className={`flex items-center gap-2 h-11 px-4 rounded-[20px] text-[14px] bg-[#eff3f4] dark:bg-[#202327] ${MUTED}`}>
            <ImageIcon className="w-4 h-4" aria-hidden="true" /> Photo unavailable
          </div>
        ) : (
          <button type="button" onClick={() => openImage(image)} aria-label="Open photo" className={`block overflow-hidden rounded-[20px] bg-[#eff3f4] dark:bg-[#202327] cursor-pointer active:opacity-90 ${corners}`}>
            {/* eslint-disable-next-line @next/next/no-img-element -- user uploads */}
            <img src={smallImage(image, 1080)} alt="Shared photo" loading="lazy" decoding="async" onError={() => setBroken(true)} className="block max-h-[320px] min-h-[120px] min-w-[140px] w-auto max-w-full object-cover" />
          </button>
        )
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
        <div onClick={onTap} className={`rounded-[20px] px-3.5 py-2 text-[16px] leading-[1.4] whitespace-pre-wrap [overflow-wrap:anywhere] ${corners} ${fill}`}>{m.content}</div>
      )}
      </div>
      </div>

      {showTime && (
        <div className={`flex items-center gap-1 mt-1 px-1.5 text-[12px] leading-4 tabular-nums ${MUTED}`}>
          {failed ? (
            <button type="button" onClick={() => retry(m)} className="inline-flex items-center gap-1 -my-1 py-1 font-semibold text-rose-700 dark:text-rose-400 cursor-pointer">
              <RotateCw className="w-3 h-3" aria-hidden="true" /> Not sent. Try again
            </button>
          ) : (
            <>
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
}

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

function Composer({ name, text, setText, uploading, onSend, onTyping, onPickImage }: {
  name: string
  text: string
  setText: React.Dispatch<React.SetStateAction<string>>
  uploading: boolean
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
    setText("")
    setEmoji(false)
  }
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
      <div className="flex items-end gap-0.5 rounded-[26px] bg-[#eff3f4] dark:bg-[#202327] p-1.5">
        <input ref={file} type="file" hidden accept="image/jpeg,image/png,image/webp,image/jpg" onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onPickImage(f) }} />
        <button type="button" onMouseDown={keepFocus} onClick={() => file.current?.click()} disabled={uploading} aria-label="Attach photo" className={tool}>
          {uploading ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> : <ImageIcon className="w-[21px] h-[21px]" aria-hidden="true" />}
        </button>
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
          onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send() } }}
          placeholder="Message"
          aria-label={`Message ${name}`}
          className={`flex-1 min-w-0 self-center px-1.5 py-2 bg-transparent text-[16px] leading-[22px] outline-none resize-none no-scrollbar caret-violet-600 placeholder:text-[#536471] dark:placeholder:text-[#8b9096] ${INK}`}
        />
        <button
          type="button"
          onMouseDown={keepFocus}
          onClick={send}
          disabled={!ready}
          aria-label="Send message"
          className={`${ICON_BUTTON} transition-[background-color,color,transform] ${ready ? "bg-violet-600 hover:bg-violet-700 text-white" : "text-[#8b98a5] cursor-default"}`}
        >
          <ArrowUp className="w-[21px] h-[21px]" strokeWidth={2.4} aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}
