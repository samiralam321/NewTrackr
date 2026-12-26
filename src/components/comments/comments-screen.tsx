'use client'

import { smallImage } from "@/lib/small-image"
import { useCallback, useEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { CommentComposer, draftKey, type ComposerHandle, type Me, type Target } from "@/components/comments/comment-composer"
import { CommentList } from "@/components/comments/comment-list"
import { EmbeddedQuoteCard } from "@/components/dashboard/embedded-quote-card"
import { ImagePreviewModal } from "@/components/ui/image-preview-modal"
import { RichTextRenderer } from "@/components/ui/rich-text-renderer"
import { VerifiedBadge } from "@/components/ui/verified-badge"
import { noteOpen } from "@/lib/resume"
import { reveal, seedCount, useThread, type OpenComments, type ThreadComment } from "@/lib/comments"
import { layoutWidth, pageZoom } from "@/lib/layout-width"
import { useBackToClose } from "@/lib/overlay-history"
import { quoteIdOf } from "@/lib/reposts"
import { stillAvatar } from "@/lib/still-avatar"
import { createClient } from "@/lib/supabase/client"
import type { Post } from "@/lib/supabase/types"
import { formatFullDateTime, formatTimeCompact } from "@/lib/utils/date"
import { getBadgeLevel } from "@/lib/utils/streak"
import { getUserHandle } from "@/lib/utils/user"

const KEYBOARD_KEY = "trackr_keyboard" // measured by the post screen as well (mobile-post-drawer.tsx)

/**
 * The conversation of a post. Mounted once in the app layout and always in the page, so a tap only slides it in and
 * the keyboard can open in the same tap. Full screen on phones, a dialog on desktop. Open it with openComments(post).
 */
export function CommentsScreen({ me }: { me: Me | null }) {
  const [post, setPost] = useState<Post | null>(null)
  const [missing, setMissing] = useState(false)
  const [open, setOpen] = useState(false)
  const [target, setTarget] = useState<Target>(null)
  const [picture, setPicture] = useState<string | null>(null)
  const [filled, setFilled] = useState(0) // the box reads its words when it is made
  const areaRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const composer = useRef<ComposerHandle>(null)
  const wanted = useRef<string | null>(null)
  const { count } = useThread(post?.id ?? null)

  const place = useCallback((top: number, height: number | null) => {
    const el = areaRef.current
    if (!el) return
    el.style.top = height ? `${top}px` : ""
    el.style.height = height ? `${height}px` : ""
  }, [])

  /** Moves into the space above the keyboard before it is there, so the box doesn't jump */
  const write = useCallback(() => {
    if (layoutWidth() < 768 && window.innerHeight > window.innerWidth && document.activeElement?.tagName !== "TEXTAREA") {
      let keyboard = 0
      try { keyboard = Number(localStorage.getItem(KEYBOARD_KEY)) || 0 } catch {}
      const visible = window.innerHeight / pageZoom() - keyboard
      if (keyboard && visible > 200) place(0, Math.round(visible))
    }
    composer.current?.focus()
  }, [place])

  useEffect(() => {
    const onOpen = (e: Event) => {
      const { post: p, replyTo, edit, write: typing, say, back } = (e as CustomEvent<OpenComments>).detail
      const id = typeof p === "string" ? p : p.id
      const known = (p as Post & { comments_count?: number }).comments_count
      wanted.current = id
      if (say) try { if (!localStorage.getItem(draftKey(id))) { localStorage.setItem(draftKey(id), say); setFilled(n => n + 1) } } catch {}
      if (typeof p !== "string" && known !== undefined) seedCount(id, known)
      flushSync(() => {
        setPost(old => (typeof p !== "string" ? p : old?.id === id ? old : null))
        setMissing(false)
        setPicture(null)
        setTarget(replyTo ? { kind: "reply", comment: replyTo } : edit ? { kind: "edit", comment: edit } : null)
        setOpen(true)
      })
      place(0, null)
      scrollRef.current?.scrollTo(0, 0)
      if (!back && (typing || replyTo || edit)) write()
      if (typeof p !== "string") return
      // Opened from a notification: only the id is known
      void createClient()
        .from("posts")
        .select("*, comments(count), profiles!posts_user_id_fkey(id, full_name, username, avatar_url, bio, college, consistency_score, last_post_date, streak)")
        .eq("id", id)
        .maybeSingle()
        .then(({ data }: { data: (Post & { comments: { count: number }[] }) | null }) => {
          if (wanted.current !== id) return
          if (!data) return setMissing(true)
          seedCount(id, data.comments?.[0]?.count || 0)
          setPost({ ...data, quoted_post_id: data.quoted_post_id || quoteIdOf(data) })
        })
    }
    window.addEventListener("trackr:comments", onOpen)
    return () => window.removeEventListener("trackr:comments", onOpen)
  }, [place, write])

  // After a restart this opens again
  useEffect(() => noteOpen("comments", () => (open && post ? { post, spot: { top: 0 }, replyTo: target?.kind === "reply" ? target.comment : undefined } : null)), [open, post, target])

  // Phones: fit the part of the screen the keyboard leaves free
  useEffect(() => {
    const vv = window.visualViewport
    if (!open || !vv || layoutWidth() >= 768) return
    const fit = () => {
      if (vv.scale !== 1) return
      const z = pageZoom()
      place(Math.round(vv.offsetTop / z), Math.round(vv.height / z))
      const keyboard = Math.round((window.innerHeight - vv.height) / z)
      if (keyboard > 150) try { localStorage.setItem(KEYBOARD_KEY, String(keyboard)) } catch {}
    }
    const late = setTimeout(fit, 900)
    // A box that was focused without a keyboard coming up (a physical one, say) must not leave a gap
    const onFocus = () => setTimeout(fit, 900)
    const area = areaRef.current
    area?.addEventListener("focusin", onFocus)
    vv.addEventListener("resize", fit)
    vv.addEventListener("scroll", fit)
    return () => { clearTimeout(late); area?.removeEventListener("focusin", onFocus); vv.removeEventListener("resize", fit); vv.removeEventListener("scroll", fit) }
  }, [open, place])

  const close = useCallback(() => {
    ;(document.activeElement as HTMLElement | null)?.blur?.()
    setOpen(false)
    setPicture(null)
  }, [])
  useBackToClose(open, close)
  useEffect(() => {
    if (!open) return
    const key = (e: KeyboardEvent) => {
      // Escape closes the menu, picture or question on top first
      if (e.key === "Escape" && !picture && !areaRef.current?.querySelector("[data-comment-sheet]")) close()
    }
    window.addEventListener("keydown", key)
    return () => window.removeEventListener("keydown", key)
  }, [open, close, picture])

  const aim = useCallback((kind: "reply" | "edit", comment: ThreadComment) => {
    flushSync(() => setTarget({ kind, comment }))
    write()
    setTimeout(() => reveal(scrollRef.current, comment.id), 350) // after the keyboard is up
  }, [write])
  const reply = useCallback((c: ThreadComment) => aim("reply", c), [aim])
  const edit = useCallback((c: ThreadComment) => aim("edit", c), [aim])

  const state = open ? "open" : "closed"
  const name = post?.profiles?.full_name || "Student"

  return (
    <>
      <div className="composer-scrim fixed inset-0 z-[10000] bg-black/40 dark:bg-[#5b7083]/40" data-state={state} aria-hidden="true" onClick={close} />
      <div
        role={open ? "dialog" : undefined}
        aria-modal={open ? "true" : undefined}
        aria-label={open ? "Comments" : undefined}
        inert={!open}
        data-state={state}
        className="composer quote-screen fixed inset-0 z-[10000] bg-white dark:bg-black md:inset-auto md:top-[5vh] md:left-1/2 md:w-[620px] md:rounded-2xl md:overflow-hidden md:shadow-2xl"
      >
        <div ref={areaRef} className="absolute inset-x-0 top-0 h-full md:relative md:h-[88vh] flex flex-col">
          <header className="shrink-0 h-[53px] flex items-center gap-3 px-1.5 border-b border-[#eff3f4] dark:border-[#2f3336]">
            <button type="button" onClick={close} aria-label="Close comments" className="w-11 h-11 rounded-full grid place-items-center text-[#0f1419] dark:text-[#e7e9ea] cursor-pointer hover:bg-black/5 dark:hover:bg-white/10 transition-colors">
              <ArrowLeft className="w-[21px] h-[21px]" />
            </button>
            <h2 className="text-[18px] font-extrabold tracking-[-0.01em] text-[#0f1419] dark:text-[#e7e9ea]">
              Comments{count > 0 && <span className="ml-1.5 font-medium text-[#536471] dark:text-[#71767b] tabular-nums">{count}</span>}
            </h2>
          </header>

          <div ref={scrollRef} data-comments-scroll="" className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
            {missing && (
              <div className="px-8 py-16 text-center">
                <p className="text-[17px] font-bold text-[#0f1419] dark:text-[#e7e9ea]">This post is gone</p>
                <p className="mt-1 text-[15px] text-[#536471] dark:text-[#71767b]">It may have been deleted.</p>
              </div>
            )}
            {!post && !missing && open && <div className="py-16 grid place-items-center" role="status" aria-label="Loading"><span className="w-6 h-6 rounded-full border-2 border-violet-600 border-t-transparent animate-spin" /></div>}
            {post && !missing && (
              <>
                <section aria-label="Post" className="px-4 pt-3.5 pb-3.5 border-b-[6px] border-[#f7f9f9] dark:border-[#16181c]">
                  <div className="flex items-center gap-2.5">
                    <Link href={`/profile/${post.user_id}`} className="shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element -- avatars come from several hosts */}
                      <img src={stillAvatar(post.profiles?.avatar_url) || `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=7C3AED&color=fff&size=80`} alt="" className="w-10 h-10 rounded-full object-cover" />
                    </Link>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <Link href={`/profile/${post.user_id}`} className="text-[15px] leading-5 font-bold text-[#0f1419] dark:text-[#e7e9ea] hover:underline truncate">{name}</Link>
                        <span className="shrink-0 flex"><VerifiedBadge level={getBadgeLevel(post.profiles?.consistency_score, post.profiles)} nameOrHandle={post.profiles} size="sm" /></span>
                      </div>
                      <p className="text-[14px] leading-[18px] text-[#536471] dark:text-[#71767b] truncate">
                        {getUserHandle(post.profiles)} · <Link href={`/post/${post.id}`} title={formatFullDateTime(post.created_at)} className="hover:underline">{formatTimeCompact(post.created_at)}</Link>
                      </p>
                    </div>
                  </div>
                  <div className="mt-2.5 text-[16px] leading-[1.45] text-[#0f1419] dark:text-[#e7e9ea] whitespace-pre-wrap [overflow-wrap:anywhere]">
                    <RichTextRenderer content={post.content} />
                  </div>
                  {post.image_url && (
                    <button type="button" onClick={() => setPicture(post.image_url!)} aria-label="Open picture" className="mt-2.5 block w-fit max-w-full rounded-2xl overflow-hidden border border-[#eff3f4] dark:border-[#2f3336] cursor-pointer">
                      {/* eslint-disable-next-line @next/next/no-img-element -- user upload */}
                      <img src={smallImage(post.image_url, 1080)} alt="Post attachment" className="block max-w-full max-h-[260px] object-contain" />
                    </button>
                  )}
                  {(post.quoted_post || post.quoted_post_id) && <EmbeddedQuoteCard quotedPost={post.quoted_post} quotedPostId={post.quoted_post_id} onImageClick={setPicture} besidePicture={!!post.image_url} />}
                </section>
                {me && <CommentList key={post.id} post={post} uid={me.id} active={open} onReply={reply} onEdit={edit} />}
              </>
            )}
          </div>

          {post && !missing && me && (
            <div className="pb-[env(safe-area-inset-bottom,0px)]">
              <CommentComposer
                key={`${post.id}${filled}`}
                ref={composer}
                post={post}
                me={me}
                target={target}
                onTarget={setTarget}
                onSent={() => requestAnimationFrame(() => reveal(scrollRef.current))}
              />
            </div>
          )}
        </div>
      </div>
      {picture && <div className="relative z-[10030]"><ImagePreviewModal isOpen imageUrl={picture} onClose={() => setPicture(null)} /></div>}
    </>
  )
}
