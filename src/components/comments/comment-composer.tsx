'use client'

import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { Check, ImagePlus, SendHorizontal, Smile, X } from "lucide-react"
import { addComment, COMMENT_LIMIT, editComment, toPlainText, useCommentPhotos, type CommentPhoto, type ThreadComment } from "@/lib/comments"
import { checkImageFile } from "@/lib/image-size"
import { moderationMessage } from "@/lib/moderation"
import { IMAGE_UPLOAD_CONSTRAINTS, validateFileSecurity } from "@/lib/security/api-security"
import { createClient } from "@/lib/supabase/client"
import type { Post, Profile } from "@/lib/supabase/types"
import { stillAvatar } from "@/lib/still-avatar"
import { layoutWidth } from "@/lib/layout-width"
import { getUserHandle } from "@/lib/utils/user"

const EMOJIS = ["🔥", "💯", "👏", "😂", "❤️", "🙌", "💡", "🚀", "🎯", "🧠", "👀", "🤝", "📚", "💻", "🏆", "😅", "🤔", "✨", "💪", "🎉"]
export const draftKey = (postId: string) => `trackr_comment_draft:${postId}`
type Person = Pick<Profile, "id" | "full_name" | "avatar_url" | "college"> & { username: string | null }
export type Me = Pick<Profile, "id" | "full_name" | "avatar_url">

/** What the box is for: a new comment, an answer to someone, or a change to your own comment */
export type Target = { kind: "reply" | "edit"; comment: ThreadComment } | null
export type ComposerHandle = { focus: () => void }

const readDraft = (postId: string) => { try { return localStorage.getItem(draftKey(postId)) || "" } catch { return "" } }

export function CommentComposer({ post, me, target, onTarget, onSent, ref }: {
  post: Post
  me: Me
  target: Target
  onTarget: (t: Target) => void
  onSent?: (kind: "new" | "reply" | "edit") => void
  ref?: React.Ref<ComposerHandle>
}) {
  const [supabase] = useState(createClient)
  const [text, setText] = useState(() => (target?.kind === "edit" ? toPlainText(target.comment.content) : readDraft(post.id)))
  const [error, setError] = useState<string | null>(null)
  const [emojis, setEmojis] = useState(false)
  const [mention, setMention] = useState<string | null>(null)
  const [people, setPeople] = useState<Person[]>([])
  const boxRef = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [photo, setPhoto] = useState<CommentPhoto | null>(null)
  const canAttach = useCommentPhotos() && target?.kind !== "edit"

  // Editing borrows the box: your unsent text comes back afterwards
  const editing = target?.kind === "edit" ? target.comment.id : null
  const [wasEditing, setWasEditing] = useState(editing)
  if (editing !== wasEditing) {
    setWasEditing(editing)
    setText(editing ? toPlainText(target!.comment.content) : readDraft(post.id))
    setError(null)
  }

  const focus = () => {
    const box = boxRef.current
    if (!box) return
    box.focus({ preventScroll: true })
    box.setSelectionRange(box.value.length, box.value.length)
  }
  useImperativeHandle(ref, () => ({ focus }))

  useLayoutEffect(() => {
    const box = boxRef.current
    if (!box) return
    box.style.height = "auto"
    box.style.height = `${Math.min(box.scrollHeight, 132)}px`
  }, [text])

  const saveDraft = (value: string) => {
    try {
      if (value.trim()) localStorage.setItem(draftKey(post.id), value)
      else localStorage.removeItem(draftKey(post.id))
    } catch {}
  }

  useEffect(() => {
    if (mention === null) return
    let live = true
    const t = setTimeout(async () => {
      let q = supabase.from("profiles").select("id, full_name, username, avatar_url, college").limit(5)
      q = mention ? q.or(`username.ilike.%${mention}%,full_name.ilike.%${mention}%`) : q.order("consistency_score", { ascending: false })
      const { data } = await q
      if (live) setPeople(((data || []) as Person[]).filter(p => p.id !== me.id && (p.username || p.full_name)))
    }, 220)
    return () => { live = false; clearTimeout(t) }
  }, [mention, supabase, me.id])

  const onType = (value: string, caret: number) => {
    setText(value)
    setError(null)
    if (!editing) saveDraft(value)
    setMention(value.slice(0, caret).match(/(?:^|[\s(])@([a-zA-Z0-9_]{0,20})$/)?.[1] ?? null)
  }

  const attach = async (file?: File | null) => {
    if (!file) return
    const allowed = validateFileSecurity(file, IMAGE_UPLOAD_CONSTRAINTS)
    if (!allowed.valid) return setError(allowed.error || "Pick a JPG, PNG or WebP photo.")
    try {
      const { width, height } = await checkImageFile(file)
      // Phones save the photo lying down and note which way is up: the browser knows its real shape
      const url = URL.createObjectURL(file)
      const img = new Image()
      img.src = url
      await img.decode().catch(() => {})
      setPhoto({ file, url, width: img.naturalWidth || width, height: img.naturalHeight || height })
      setError(null)
      focus()
      // Ready by the time it is sent
      void import("@/lib/photo-check").then(m => m.startPhotoCheck(file)).catch(() => {})
    } catch (err) {
      setError(moderationMessage(err) || "This file isn't a picture we can use. Pick a JPG, PNG or WebP.")
    }
  }

  /** Puts text at the cursor, replacing `back` characters before it */
  const insert = (value: string, back = 0) => {
    const box = boxRef.current
    if (!box) return
    const start = box.selectionStart - back
    const next = text.slice(0, start) + value + text.slice(box.selectionEnd)
    flushSync(() => onType(next, start + value.length))
    box.focus({ preventScroll: true })
    box.setSelectionRange(start + value.length, start + value.length)
  }

  const left = COMMENT_LIMIT - text.trim().length
  const attached = target?.kind === "edit" ? null : photo
  const canSend = left >= 0 && (!!text.trim() || !!attached || (target?.kind === "edit" && !!target.comment.image_url))

  const send = async () => {
    // The box empties right away, so a second tap has nothing left to send
    const body = (boxRef.current?.value ?? text).trim()
    if (!canSend || body.length > COMMENT_LIMIT) return
    const to = target
    const sent = attached
    flushSync(() => { setText(""); if (sent) setPhoto(null); setError(null); setEmojis(false); setMention(null) })
    if (to?.kind !== "edit") saveDraft("")
    onTarget(null)
    const kind = to?.kind ?? "new"
    const saving = to?.kind === "edit" ? editComment(to.comment, body) : addComment(post, me, body, to?.comment ?? null, sent ?? undefined)
    onSent?.(kind)
    try {
      await saving
    } catch (err) {
      setError((err as Error).message)
      // Give the text back, unless something new is being written already
      if (boxRef.current && !boxRef.current.value.trim()) {
        onTarget(to)
        setText(body)
        if (kind !== "edit") saveDraft(body)
        if (sent) setPhoto(now => now ?? sent)
      }
    }
  }

  // Taps next to the box must not take the focus, or the phone keyboard drops
  const keepFocus = (e: React.PointerEvent | React.MouseEvent) => e.preventDefault()
  const avatar = stillAvatar(me.avatar_url) || `https://ui-avatars.com/api/?name=${encodeURIComponent(me.full_name || "You")}&background=7C3AED&color=fff`
  const line = "border-t border-[#eff3f4] dark:border-[#2f3336]"

  return (
    <div className="shrink-0 bg-white dark:bg-black">
      {mention !== null && people.length > 0 && (
        <div role="listbox" aria-label="People to mention" className={`max-h-[190px] overflow-y-auto overscroll-contain ${line}`}>
          {people.map(p => {
            const handle = (p.username || getUserHandle(p)).replace(/^@/, "")
            return (
              <button key={p.id} type="button" role="option" aria-selected={false} onPointerDown={keepFocus} onMouseDown={keepFocus} onClick={() => insert(`@${handle} `, mention.length + 1)} className="w-full flex items-center gap-3 px-4 py-2 text-left cursor-pointer hover:bg-black/[0.03] dark:hover:bg-white/[0.05]">
                {/* eslint-disable-next-line @next/next/no-img-element -- avatars come from several hosts */}
                <img src={stillAvatar(p.avatar_url) || `https://ui-avatars.com/api/?name=${encodeURIComponent(p.full_name || handle)}&background=7C3AED&color=fff`} alt="" className="w-8 h-8 rounded-full object-cover shrink-0" />
                <span className="min-w-0">
                  <span className="block text-[15px] leading-5 font-bold text-[#0f1419] dark:text-[#e7e9ea] truncate">{p.full_name || handle}</span>
                  <span className="block text-[13px] leading-4 text-[#536471] dark:text-[#71767b] truncate">@{handle}{p.college ? ` · ${p.college}` : ""}</span>
                </span>
              </button>
            )
          })}
        </div>
      )}

      {error && <p role="alert" className={`px-4 py-2 text-[14px] leading-5 text-[#f4212e] ${line}`}>{error}</p>}

      {target && (
        <div className={`flex items-center gap-2 pl-4 pr-1.5 h-10 text-[14px] text-[#536471] dark:text-[#71767b] ${line}`}>
          <span className="min-w-0 truncate">
            {target.kind === "edit" ? "Editing your comment" : <>Replying to <span className="text-violet-600 dark:text-violet-400 font-medium">{getUserHandle(target.comment.profiles)}</span></>}
          </span>
          <button type="button" onPointerDown={keepFocus} onMouseDown={keepFocus} onClick={() => onTarget(null)} aria-label={target.kind === "edit" ? "Stop editing" : "Stop replying"} className="ml-auto w-9 h-9 rounded-full grid place-items-center cursor-pointer hover:bg-black/5 dark:hover:bg-white/10">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {emojis && (
        <div className={`px-2 py-1.5 grid grid-cols-10 gap-0.5 ${line}`}>
          {EMOJIS.map(e => (
            <button key={e} type="button" onPointerDown={keepFocus} onMouseDown={keepFocus} onClick={() => insert(e)} className="h-10 text-[22px] rounded-lg cursor-pointer hover:bg-black/5 dark:hover:bg-white/10 grid place-items-center">{e}</button>
          ))}
        </div>
      )}

      {attached && (
        <div className={`px-4 pt-3 ${target || emojis ? "" : line}`}>
          <div className="relative w-fit">
            {/* eslint-disable-next-line @next/next/no-img-element -- a picture from this device */}
            <img src={attached.url} alt="Your photo" className="block h-24 w-auto max-w-[220px] rounded-2xl object-cover" />
            <button type="button" onPointerDown={keepFocus} onMouseDown={keepFocus} onClick={() => setPhoto(null)} aria-label="Remove photo" className="absolute -right-2.5 -top-2.5 grid h-11 w-11 cursor-pointer place-items-center">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-[#0f1419] text-white ring-2 ring-white dark:ring-black"><X className="h-4 w-4" strokeWidth={2.4} /></span>
            </button>
          </div>
        </div>
      )}

      <div className={`flex items-end gap-2 px-3 py-2 ${target || emojis || attached ? "" : line}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- avatars come from several hosts */}
        <img src={avatar} alt="" className="w-9 h-9 rounded-full object-cover shrink-0 mb-[3px]" />
        <div className="flex-1 min-w-0 flex items-end rounded-[21px] bg-[#eff3f4] dark:bg-[#202327]">
          <textarea
            ref={boxRef}
            value={text}
            rows={1}
            onChange={e => onType(e.target.value, e.target.selectionStart)}
            onKeyDown={e => {
              if (e.key !== "Enter" || e.nativeEvent.isComposing) return
              // Phones: Enter is a new line and the button sends. Computers: Enter sends, Shift+Enter is a new line.
              if (e.ctrlKey || e.metaKey || (!e.shiftKey && layoutWidth() >= 768)) { e.preventDefault(); void send() }
            }}
            onPaste={e => {
              const file = canAttach && [...e.clipboardData.files].find(f => f.type.startsWith("image/"))
              if (file) { e.preventDefault(); void attach(file) }
            }}
            placeholder={target?.kind === "reply" ? "Write a reply" : "Add a comment"}
            aria-label={target?.kind === "edit" ? "Edit your comment" : target ? "Your reply" : "Your comment"}
            className="comment-input flex-1 min-w-0 pl-4 py-[10px] text-[16px] leading-[22px] bg-transparent border-none outline-none resize-none caret-violet-600 text-[#0f1419] dark:text-[#e7e9ea] placeholder:text-[#536471] dark:placeholder:text-[#71767b]"
          />
          {left <= 50 && <span aria-live="polite" className={`pb-[11px] pl-1 text-[13px] leading-5 tabular-nums ${left < 0 ? "text-[#f4212e]" : "text-[#536471] dark:text-[#71767b]"}`}>{left}</span>}
          {canAttach && (
            <>
              <input ref={fileRef} type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={e => { void attach(e.target.files?.[0]); e.target.value = "" }} />
              <button type="button" onPointerDown={keepFocus} onMouseDown={keepFocus} onClick={() => fileRef.current?.click()} aria-label="Add a photo" title="Add a photo" className={`-mr-1.5 w-[42px] h-[42px] shrink-0 rounded-full grid place-items-center cursor-pointer transition-colors ${attached ? "text-violet-600 dark:text-violet-400" : "text-[#536471] dark:text-[#71767b] hover:text-violet-600"}`}>
                <ImagePlus className="w-5 h-5" />
              </button>
            </>
          )}
          <button type="button" onPointerDown={keepFocus} onMouseDown={keepFocus} onClick={() => setEmojis(v => !v)} aria-label="Emoji" aria-expanded={emojis} className={`w-[42px] h-[42px] shrink-0 rounded-full grid place-items-center cursor-pointer transition-colors ${emojis ? "text-violet-600 dark:text-violet-400" : "text-[#536471] dark:text-[#71767b] hover:text-violet-600"}`}>
            <Smile className="w-5 h-5" />
          </button>
        </div>
        <button
          type="button"
          onPointerDown={keepFocus}
          onMouseDown={keepFocus}
          onClick={() => void send()}
          disabled={!canSend}
          aria-label={target?.kind === "edit" ? "Save" : "Send"}
          className={`w-[42px] h-[42px] shrink-0 rounded-full grid place-items-center text-white transition-[background-color,transform] duration-150 ${canSend ? "bg-violet-600 hover:bg-violet-700 active:scale-90 cursor-pointer" : "bg-violet-600/35"}`}
        >
          {target?.kind === "edit" ? <Check className="w-5 h-5" strokeWidth={2.6} /> : <SendHorizontal className="w-[19px] h-[19px]" />}
        </button>
      </div>
    </div>
  )
}
