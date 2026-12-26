'use client'

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { Copy, Edit2, Flag, Heart, MessageCircle, MoreHorizontal, Trash2, UserX } from "lucide-react"
import { opensUp, PostMenu, useIsPhone, type PostMenuItem } from "@/components/dashboard/post-menu"
import { ConfirmSheet, ReportSheet } from "@/components/ui/ask-sheets"
import { RichTextRenderer } from "@/components/ui/rich-text-renderer"
import { VerifiedBadge } from "@/components/ui/verified-badge"
import {
  deleteComment, loadMoreComments, loadThread, photoSize, reportComment, setCommentLike, showReplies, toPlainText,
  useRichComments, useThread, watchThread, type ThreadComment,
} from "@/lib/comments"
import { hiddenUsers, hideUser, onHiddenUsers } from "@/lib/post-actions"
import type { Post } from "@/lib/supabase/types"
import { smallImage } from "@/lib/small-image"
import { PhotoView } from "@/components/ui/photo-view"
import { stillAvatar } from "@/lib/still-avatar"
import { showToast } from "@/lib/toast"
import { formatFullDateTime, formatTimeCompact } from "@/lib/utils/date"
import { getBadgeLevel } from "@/lib/utils/streak"
import { getUserHandle } from "@/lib/utils/user"

const PREVIEW = 2 // replies shown before "Show more"
const DEEPEST = 2 // deeper answers stay at this indent and name the person instead

type Actions = {
  onReply: (c: ThreadComment) => void
  onEdit: (c: ThreadComment) => void
  like: (c: ThreadComment) => void
  openMenu: (c: ThreadComment | null, button?: Element) => void
  more: (rootId: string) => void
  photo: (url: string) => void
}
type Shared = Actions & {
  uid: string
  ownerId: string
  rich: boolean
  phone: boolean
  menu: { id: string; up: boolean } | null
  menuItems: (c: ThreadComment) => PostMenuItem[]
}

const avatarOf = (c: ThreadComment) =>
  stillAvatar(c.profiles?.avatar_url) || `https://ui-avatars.com/api/?name=${encodeURIComponent(c.profiles?.full_name || "Student")}&background=7C3AED&color=fff&size=80`

/** The conversation under a post: newest comment first, answers under the comment they belong to */
export function CommentList({ post, uid, onReply, onEdit, active = true }: {
  post: Pick<Post, "id" | "user_id">
  uid: string
  onReply: (c: ThreadComment) => void
  onEdit: (c: ThreadComment) => void
  active?: boolean
}) {
  const thread = useThread(post.id)
  const rich = useRichComments()
  const phone = useIsPhone()
  const [menu, setMenu] = useState<Shared["menu"]>(null)
  const [menuFor, setMenuFor] = useState<ThreadComment | null>(null) // stays while the menu fades out
  const [menuButton, setMenuButton] = useState<Element | null>(null)
  const [deleting, setDeleting] = useState<ThreadComment | null>(null)
  const [reporting, setReporting] = useState<ThreadComment | null>(null)
  const [hidden, setHidden] = useState<string[]>([])
  const [photo, setPhoto] = useState<string | null>(null)
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!active) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- kept in this browser, read when the conversation opens
    setHidden(hiddenUsers(uid))
    const stopHidden = onHiddenUsers(() => setHidden(hiddenUsers(uid)))
    void loadThread(post.id, uid)
    const stopThread = watchThread(post.id, uid)
    return () => { stopHidden(); stopThread() }
  }, [post.id, uid, active])

  // The next page loads before you reach the end
  const { more, loadingMore, status } = thread
  useEffect(() => {
    const el = end.current
    if (!el || !active || !more || loadingMore) return
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) void loadMoreComments(post.id, uid) }, { root: el.closest(".overflow-y-auto"), rootMargin: "600px" })
    io.observe(el)
    return () => io.disconnect()
  }, [post.id, uid, active, more, loadingMore])

  useEffect(() => {
    if (!menu) return
    const away = (e: MouseEvent) => { if (!(e.target as Element).closest(".post-menu-container")) setMenu(null) }
    document.addEventListener("mousedown", away)
    return () => document.removeEventListener("mousedown", away)
  }, [menu])

  const menuItems = useCallback((c: ThreadComment): PostMenuItem[] => {
    const own = c.user_id === uid
    const icon = "w-[18px] h-[18px]"
    const pick = (fn: () => void) => () => { setMenu(null); fn() }
    const items: PostMenuItem[] = []
    if (own && rich) items.push({ key: "edit", label: "Edit comment", icon: <Edit2 className={icon} />, onSelect: pick(() => onEdit(c)) })
    if (c.content) items.push({
      key: "copy", label: "Copy text", icon: <Copy className={icon} />,
      onSelect: pick(() => { navigator.clipboard.writeText(toPlainText(c.content)).then(() => showToast({ text: "Copied", over: true }), () => {}) }),
    })
    if (!own) items.push({
      key: "block", label: `Block ${getUserHandle(c.profiles)}`, danger: true, icon: <UserX className={icon} />,
      onSelect: pick(() => { void hideUser("blocked", uid, c.user_id, getUserHandle(c.profiles), true) }),
    })
    if (!own) items.push({ key: "report", label: "Report comment", danger: true, icon: <Flag className={icon} />, onSelect: pick(() => setReporting(c)) })
    if (own || (rich && post.user_id === uid)) items.push({ key: "delete", label: "Delete comment", danger: true, icon: <Trash2 className={icon} />, onSelect: pick(() => setDeleting(c)) })
    return items
  }, [uid, rich, post.user_id, onEdit])

  const shared = useMemo<Shared>(() => ({
    uid, ownerId: post.user_id, rich, phone, menu, menuItems, onReply, onEdit,
    like: c => setCommentLike(c, uid, !c.liked, text => showToast({ text, tone: "error", over: true })),
    openMenu: (c, button) => { if (c && button) { setMenuFor(c); setMenuButton(button) } setMenu(c ? { id: c.id, up: !!button && opensUp(button) } : null) },
    photo: setPhoto,
    more: rootId => void showReplies(post.id, rootId, uid),
  }), [uid, post.id, post.user_id, rich, phone, menu, menuItems, onReply, onEdit])

  const remove = () => {
    if (!deleting) return
    setDeleting(null)
    deleteComment(deleting).catch((err: Error) => showToast({ text: err.message, tone: "error", over: true }))
  }
  const report = (reason: string) => {
    if (!reporting) return
    setReporting(null)
    reportComment(reporting, uid, reason).then(
      () => showToast({ text: "Report sent. Thanks for helping.", over: true }),
      (err: Error) => showToast({ text: err.message, tone: "error", over: true })
    )
  }

  const top = hidden.length ? thread.top.filter(c => !hidden.includes(c.user_id)) : thread.top

  return (
    <div data-comment-sheet={menu || deleting || reporting || photo ? "" : undefined}>
      {status === "loading" && <Loading />}
      {status === "error" && (
        <Note title="Couldn't load the comments" body="Check your connection and try again.">
          <button type="button" onClick={() => void loadThread(post.id, uid)} className="mt-4 h-10 px-5 rounded-full bg-violet-600 text-white text-[14px] font-bold cursor-pointer active:scale-95 transition-transform">Try again</button>
        </Note>
      )}
      {status === "ready" && top.length === 0 && !more && <Note title="No comments yet" body="Be the first to say something." />}

      <ul>
        {top.map(c => (
          <Conversation
            key={c.id}
            comment={c}
            replies={thread.replies[c.id]}
            open={!!thread.expanded[c.id]}
            fetching={!!thread.fetching[c.id]}
            hidden={hidden}
            shared={shared}
          />
        ))}
      </ul>
      <div ref={end} className="h-px" />
      {loadingMore && <div className="py-5 grid place-items-center" role="status" aria-label="Loading more comments"><span className="w-5 h-5 rounded-full border-2 border-violet-600 border-t-transparent animate-spin" /></div>}

      {phone && menuFor && (
        <PostMenu
          open={!!menu}
          anchor={menuButton}
          onClose={() => setMenu(null)}
          items={menuItems(menuFor)}
          label="Comment options"
          zIndex={10010}
        />
      )}

      <ConfirmSheet
        open={!!deleting}
        onClose={() => setDeleting(null)}
        heading="Delete this comment?"
        body={`${deleting && (deleting.replies_count > 0 || Object.values(thread.replies).some(l => l.some(r => r.parent_id === deleting.id))) ? "The replies to it will be deleted too. " : ""}This can't be undone.`}
        action="Delete"
        onConfirm={remove}
        zIndex={10020}
      />
      <PhotoView url={photo} onClose={() => setPhoto(null)} />
      <ReportSheet open={!!reporting} onClose={() => setReporting(null)} label="Report comment" onPick={report} zIndex={10020} />
    </div>
  )
}

type Branch = { comment: ThreadComment; children: Branch[] }

/** Answers under what they answer. A reply whose own parent is not loaded hangs under the top comment. */
function toTree(rootId: string, replies: ThreadComment[]): Branch[] {
  const top: Branch[] = []
  const placed = new Map<string, { node: Branch; depth: number; siblings: Branch[] }>()
  for (const comment of replies) { // oldest first, so a parent is always placed before its answers
    const node: Branch = { comment, children: [] }
    const parent = comment.parent_id && comment.parent_id !== rootId ? placed.get(comment.parent_id) : undefined
    // As deep as it gets: line up next to the one it answers
    const siblings = !parent ? top : parent.depth < DEEPEST ? parent.node.children : parent.siblings
    siblings.push(node)
    placed.set(comment.id, { node, siblings, depth: parent ? Math.min(DEEPEST, parent.depth + 1) : 1 })
  }
  return top
}

const Conversation = memo(function Conversation({ comment, replies = [], open, fetching, hidden, shared }: {
  comment: ThreadComment
  replies?: ThreadComment[]
  open: boolean
  fetching: boolean
  hidden: string[]
  shared: Shared
}) {
  const seen = hidden.length ? replies.filter(r => !hidden.includes(r.user_id)) : replies
  const listed = open ? seen : seen.slice(0, PREVIEW)
  const tree = toTree(comment.id, listed)
  const names = new Map([comment, ...replies].map(c => [c.id, c]))
  const left = Math.max(0, comment.replies_count - (replies.length - seen.length) - listed.length)

  return (
    <li data-keep={comment.id} className="border-b border-(--post-line) px-4 pt-3 pb-1.5">
      <Item comment={comment} size={36} line={tree.length > 0 || left > 0} shared={shared} />
      <Branches nodes={tree} parentId={comment.id} depth={1} names={names} shared={shared}>
        {left > 0 && (
          <button type="button" onClick={() => shared.more(comment.id)} disabled={fetching} className="h-9 -ml-2 px-2 rounded-full text-[14px] font-semibold text-violet-600 dark:text-violet-400 cursor-pointer hover:bg-violet-600/10 transition-colors">
            {fetching ? "Loading…" : `Show ${left} more ${left === 1 ? "reply" : "replies"}`}
          </button>
        )}
      </Branches>
    </li>
  )
})

const INDENT = 46 // the first level starts where the comment's text starts
const NESTED = 36

/** One level of answers, joined to the avatar above by a line that bends into each of them */
function Branches({ nodes, parentId, depth, names, shared, children }: { nodes: Branch[]; parentId: string; depth: number; names: Map<string, ThreadComment>; shared: Shared; children?: React.ReactNode }) {
  if (!nodes.length && !children) return null
  const step = depth === 1 ? INDENT : NESTED
  const rail = depth === 1 ? 18 : 14 // middle of the avatar above
  return (
    <ul style={{ paddingLeft: step }}>
      {nodes.map((n, i) => (
        <li key={n.comment.id} className="relative pt-2">
          <span aria-hidden="true" className="comment-elbow" style={{ left: rail - step, width: step - rail - 5, height: 22 }} />
          {(i < nodes.length - 1 || children) && <span aria-hidden="true" className="comment-rail" style={{ left: rail - step }} />}
          <Item
            comment={n.comment}
            size={28}
            line={n.children.length > 0}
            answers={depth >= DEEPEST && n.comment.parent_id !== parentId ? names.get(n.comment.parent_id || "") : undefined}
            shared={shared}
          />
          <Branches nodes={n.children} parentId={n.comment.id} depth={depth + 1} names={names} shared={shared} />
        </li>
      ))}
      {children && (
        <li className="relative">
          <span aria-hidden="true" className="comment-elbow" style={{ left: rail - step, width: step - rail - 5, height: 18 }} />
          {children}
        </li>
      )}
    </ul>
  )
}

const Item = memo(function Item({ comment: c, size, line, answers, shared }: {
  comment: ThreadComment
  size: number
  line: boolean
  /** Shown as "Replying to" when the indent no longer tells */
  answers?: ThreadComment
  shared: Shared
}) {
  const name = c.profiles?.full_name || "Student"
  const avatar = avatarOf(c)
  const open = shared.menu?.id === c.id
  const action = "h-9 -my-0.5 flex items-center gap-1.5 text-[13px] font-medium cursor-pointer transition-colors disabled:opacity-50"

  return (
    <article data-comment={c.id} data-sending={c.sending || undefined} aria-label={`Comment by ${name}`} className={`comment relative flex ${c.sending ? "opacity-60" : ""} transition-opacity`} style={{ gap: 10 }}>
      {line && <span aria-hidden="true" className="comment-rail" style={{ left: size / 2, top: size + 4 }} />}
      <Link href={`/profile/${c.user_id}`} className="shrink-0 h-fit" tabIndex={-1} aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element -- avatars come from several hosts */}
        <img src={avatar} alt="" width={size} height={size} loading="lazy" decoding="async" className="rounded-full object-cover" style={{ width: size, height: size }} />
      </Link>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1 min-w-0 h-5">
          <Link href={`/profile/${c.user_id}`} className="text-[15px] font-bold text-[#0f1419] dark:text-[#e7e9ea] hover:underline truncate">{name}</Link>
          <span className="shrink-0 flex"><VerifiedBadge level={getBadgeLevel(c.profiles?.consistency_score, c.profiles)} nameOrHandle={c.profiles} size="xs" /></span>
          <span className="text-[14px] text-[#536471] dark:text-[#71767b] truncate shrink-[4] min-w-[24px]">{getUserHandle(c.profiles)}</span>
          <time dateTime={c.created_at} title={formatFullDateTime(c.created_at)} className="text-[14px] text-[#536471] dark:text-[#71767b] shrink-0 whitespace-nowrap">· {formatTimeCompact(c.created_at)}</time>
          {c.user_id === shared.ownerId && <span className="ml-1 shrink-0 px-1.5 rounded-full bg-violet-600/10 text-violet-700 dark:text-violet-300 text-[11px] leading-[18px] font-semibold">Author</span>}
          <div className="relative post-menu-container ml-auto shrink-0">
            <button
              type="button"
              disabled={c.sending}
              onClick={e => shared.openMenu(open ? null : c, e.currentTarget)}
              aria-label="Comment options"
              aria-expanded={open}
              className="w-9 h-9 -my-2 -mr-2 rounded-full grid place-items-center text-[#536471] dark:text-[#71767b] cursor-pointer hover:text-violet-600 hover:bg-violet-600/10 transition-colors"
            >
              <MoreHorizontal className="w-[17px] h-[17px]" />
            </button>
            {open && !shared.phone && (
              <PostMenu
                open
                up={shared.menu!.up}
                zIndex={10010}
                onClose={() => shared.openMenu(null)}
                items={shared.menuItems(c)}
              />
            )}
          </div>
        </div>
        {answers && <p className="text-[13px] leading-[18px] text-[#536471] dark:text-[#71767b] truncate">Replying to {getUserHandle(answers.profiles)}</p>}
        {c.content && <div className="mt-0.5 text-[15px] leading-[1.42] text-[#0f1419] dark:text-[#e7e9ea] whitespace-pre-wrap [overflow-wrap:anywhere]">
          <RichTextRenderer content={c.content} />
        </div>}
        <Photo comment={c} onOpen={shared.photo} />
        <div className="flex items-center gap-5 text-[#536471] dark:text-[#71767b]">
          {shared.rich && (
            <button type="button" disabled={c.sending} onClick={() => shared.like(c)} aria-pressed={c.liked} aria-label={`${c.liked ? "Unlike" : "Like"}, ${c.likes_count} likes`} className={`${action} ${c.liked ? "text-[#F91880]" : "hover:text-[#F91880]"}`}>
              <Heart key={String(c.liked)} className={`w-[17px] h-[17px] ${c.liked ? "fill-current comment-liked" : ""}`} strokeWidth={2} />
              <span className="tabular-nums">{c.likes_count > 0 ? c.likes_count : "Like"}</span>
            </button>
          )}
          <button type="button" disabled={c.sending} onClick={() => shared.onReply(c)} className={`${action} hover:text-violet-600 dark:hover:text-violet-400`}>
            <MessageCircle className="w-[17px] h-[17px]" strokeWidth={2} />Reply
          </button>
          {c.sending ? <span className="text-[13px]">Sending…</span> : c.edited_at && <span className="text-[13px]" title={formatFullDateTime(c.edited_at)}>Edited</span>}
        </div>
      </div>
    </article>
  )
})

/** Its place is kept free from the start, so the conversation does not jump when it loads */
function Photo({ comment: c, onOpen }: { comment: ThreadComment; onOpen: (url: string) => void }) {
  const [failed, setFailed] = useState(false)
  const src = c.photo?.url ?? c.image_url
  if (!src) return null
  if (failed) return <p className="mt-1.5 text-[14px] text-[#536471] dark:text-[#71767b]">Photo unavailable</p>
  const size = photoSize(c) ?? { width: 4, height: 3 }
  const shape = Math.max(0.6, Math.min(2.4, size.width / size.height)) // very long ones are cut, and shown whole when opened
  return (
    <button type="button" disabled={c.sending} onClick={() => onOpen(c.photo?.url ?? c.image_url!)} aria-label="Open photo" className="mt-1.5 mb-0.5 block w-full overflow-hidden rounded-2xl border border-black/[0.08] dark:border-white/[0.12] bg-[#eff3f4] dark:bg-[#202327] cursor-pointer" style={{ aspectRatio: shape, maxWidth: Math.min(340, Math.round(300 * shape), Math.max(120, size.width)) }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- user uploads */}
      <img src={c.photo?.url ?? smallImage(c.image_url!, 1080)} alt={`Photo from ${c.profiles?.full_name || "a student"}`} loading="lazy" decoding="async" onError={() => setFailed(true)} className="block h-full w-full object-cover" />
    </button>
  )
}

function Loading() {
  const bone = "rounded bg-[#eff3f4] dark:bg-[#202327]"
  return (
    <div role="status" aria-label="Loading comments">
      {[0, 1, 2, 3].map(i => (
        <div key={i} className="flex gap-2.5 px-4 py-3 border-b border-(--post-line) animate-pulse">
          <div className="w-9 h-9 rounded-full bg-[#eff3f4] dark:bg-[#202327]" />
          <div className="flex-1 pt-1 space-y-2.5"><div className={`${bone} w-36 h-3`} /><div className={`${bone} h-3`} style={{ width: `${88 - i * 14}%` }} /><div className={`${bone} w-20 h-3`} /></div>
        </div>
      ))}
    </div>
  )
}

function Note({ title, body, children }: { title: string; body: string; children?: React.ReactNode }) {
  return (
    <div className="px-8 py-12 text-center">
      <p className="text-[17px] font-bold text-[#0f1419] dark:text-[#e7e9ea]">{title}</p>
      <p className="mt-1 text-[15px] text-[#536471] dark:text-[#71767b]">{body}</p>
      {children}
    </div>
  )
}
