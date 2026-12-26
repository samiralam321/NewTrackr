'use client'

import { smallImage } from "@/lib/small-image"
import { uploadFile } from "@/lib/upload"
import { checkWords, moderationMessage } from "@/lib/moderation"
import { checkPhoto, startPhotoCheck } from "@/lib/photo-check"
import { StreakFlame } from "@/components/ui/streak-flame"
import { isPhoneLayout, pageZoom, layoutWidth } from "@/lib/layout-width"
import { stillAvatar } from "@/lib/still-avatar"
import { useBackToClose } from "@/lib/overlay-history"
import { extractHashtags } from "@/lib/explore/trending"
import { firstTag } from "@/lib/first-post"
import { useState, useRef, useEffect, useMemo, useCallback } from "react"
import { flushSync } from "react-dom"
import Link from "next/link"
import { RichTextEditor } from "@/components/ui/rich-text-editor"
import { X, Image as ImageIcon, Loader2, PenLine, Smile, AtSign, Code2, Bold, Lightbulb, CircleCheck, Hammer, Rocket, CircleHelp, Check } from "lucide-react"
import { CodeSnippetModal, CodeSnippetData } from "@/components/dashboard/code-snippet-modal"
import { SnippetAttachment } from "@/components/ui/carbon-code-block"
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"
import { useShownPath } from "@/lib/nav/tabs"
import { updateUserStreakAndBadge, getStreakSnapshot, getStreakStatus, plural, postedNote } from "@/lib/utils/streak"
import { getUserHandle } from "@/lib/utils/user"
import { notifyMentions } from "@/lib/utils/mentions"
import { TrackyPerch } from "@/components/guide/tracky-perch"
import { TrackyIcon } from "@/components/guide/tracky"
import { WriteHelp } from "@/components/guide/write-help"
import { useAi } from "@/components/layout/viewer-context"
import { noteOpen } from "@/lib/resume"
import { showToast } from "@/lib/toast"
import { shrinkImage } from "@/lib/shrink-image"

const PROMPTS = [
  { text: "Today I learned ", icon: Lightbulb },
  { text: "Solved ", icon: CircleCheck },
  { text: "Built ", icon: Hammer },
  { text: "Shipped ", icon: Rocket },
  { text: "Stuck on ", icon: CircleHelp },
]

// The keyboard's height from last time, so the toolbar is already in place when the keyboard comes up
const KEYBOARD_KEY = "trackr_keyboard"
const savedKeyboard = () => { try { return Number(localStorage.getItem(KEYBOARD_KEY)) || 0 } catch { return 0 } }

export function MobilePostDrawer({ profile }: { profile?: any }) {
  const shownPath = useShownPath() // follows a tap at once, together with the page
  const [isOpen, setIsOpen] = useState(false)
  const [content, setContent] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [showEmojis, setShowEmojis] = useState(false)
  const ai = useAi()
  const [helping, setHelping] = useState(false) // Tracky writes along
  const [isCodeModalOpen, setIsCodeModalOpen] = useState(false)
  const [attachedSnippet, setAttachedSnippet] = useState<CodeSnippetData | null>(null)
  // Built in a quiet moment after the page has loaded, then kept: a tap only has to slide it in
  const [ready, setReady] = useState(false)
  const [posted, setPosted] = useState<string | null>(null)
  const [dayNote, setDayNote] = useState('') // "Day 3 of 5 to your Blue Tick", on the Posted pill
  const areaRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (layoutWidth() >= 768) return
    const build = () => setReady(true)
    if (!("requestIdleCallback" in window)) { const t = setTimeout(build, 1500); return () => clearTimeout(t) }
    const id = requestIdleCallback(build, { timeout: 4000 })
    return () => cancelIdleCallback(id)
  }, [])

  // The part of the screen the keyboard leaves visible. Android can also scroll the page when the keyboard
  // opens, so the content follows the visible height and its offset. Written straight to the element: drawing
  // the whole composer again for every keyboard step made it stutter.
  const place = useCallback((top: number, height: number) => {
    const el = areaRef.current
    if (!el) return
    el.style.top = `${top}px`
    el.style.height = `${height}px`
  }, [])

  useEffect(() => {
    const vv = window.visualViewport
    if (!isOpen || !vv) return
    const fit = () => {
      const z = pageZoom()
      place(Math.round(vv.offsetTop / z), Math.round(vv.height / z))
      const keyboard = Math.round((window.innerHeight - vv.height) / z)
      if (keyboard > 150 && vv.scale === 1) try { localStorage.setItem(KEYBOARD_KEY, String(keyboard)) } catch {}
    }
    const late = setTimeout(fit, 900) // no keyboard came up (e.g. a Bluetooth one): use the whole screen
    vv.addEventListener("resize", fit)
    vv.addEventListener("scroll", fit)
    return () => {
      clearTimeout(late)
      vv.removeEventListener("resize", fit)
      vv.removeEventListener("scroll", fit)
    }
  }, [isOpen, place])

  useEffect(() => {
    if (!posted) return
    const t = setTimeout(() => setPosted(null), dayNote ? 4200 : 3400)
    return () => clearTimeout(t)
  }, [posted, dayNote])

  const quickEmojis = ["🚀", "🔥", "💡", "💻", "🐛", "✅", "🎉", "👀", "🙌", "🧠", "📚", "⚡", "🏆", "😅", "🤝", "💪", "🎯", "📈", "☕", "❤️"]
  const [error, setError] = useState<string | null>(null)
  const DRAFT_KEY = "trackr_compose_draft"
  
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [supabase] = useState(createClient)
  const router = useRouter()

  const getEditor = () => document.querySelector('.mobile-rich-editor') as HTMLElement | null

  const toggleBold = () => {
    const editor = getEditor()
    editor?.focus()
    document.execCommand('bold', false)
    if (editor) setContent(editor.innerHTML)
  }

  // Emoji, @ and prompt chips go where the cursor is, not at the end of the post
  const insertAtCaret = (text: string) => {
    const editor = getEditor()
    if (!editor) return setContent(prev => prev + text)
    const sel = window.getSelection()
    if (!sel || !sel.rangeCount || !editor.contains(sel.anchorNode)) {
      editor.focus()
      const r = document.createRange()
      r.selectNodeContents(editor)
      r.collapse(false)
      sel?.removeAllRanges()
      sel?.addRange(r)
    }
    document.execCommand('insertText', false, text)
    setContent(editor.innerHTML)
  }

  // ---- @mentions: suggestions while typing "@name", like X
  type MentionUser = { id: string; full_name: string | null; username: string | null; avatar_url: string | null; college: string | null }
  const [mentionQuery, setMentionQuery] = useState<string | null>(null)
  const [mentionResults, setMentionResults] = useState<MentionUser[]>([])
  const [mentionLoading, setMentionLoading] = useState(false)

  const detectMention = () => {
    const sel = window.getSelection()
    const node = sel?.anchorNode
    const editor = getEditor()
    if (!sel || !node || node.nodeType !== Node.TEXT_NODE || !editor?.contains(node)) { setMentionQuery(null); return }
    const before = (node.textContent || '').slice(0, sel.anchorOffset)
    const m = before.match(/(?:^|[\s\u00a0(])@([a-zA-Z0-9_]{0,20})$/)
    setMentionQuery(m ? m[1] : null)
  }

  const onEditorChange = (html: string) => {
    setContent(html)
    requestAnimationFrame(detectMention)
  }

  useEffect(() => {
    if (mentionQuery === null) return
    let cancelled = false
    const t = setTimeout(async () => {
      setMentionLoading(true)
      try {
        let q = supabase.from('profiles').select('id, full_name, username, avatar_url, college').limit(6)
        const clean = mentionQuery.trim()
        q = clean ? q.or(`username.ilike.%${clean}%,full_name.ilike.%${clean}%`) : q.order('consistency_score', { ascending: false })
        const { data } = await q
        if (!cancelled) setMentionResults(((data || []) as MentionUser[]).filter(u => u.id !== profile?.id && (u.username || u.full_name)))
      } finally {
        if (!cancelled) setMentionLoading(false)
      }
    }, 120)
    return () => { cancelled = true; clearTimeout(t) }
  }, [mentionQuery, supabase, profile?.id])

  const pickedMentionsRef = useRef<{ id: string; handle: string }[]>([])
  const pickMention = (u: MentionUser) => {
    const handle = (u.username || getUserHandle(u)).replace(/^@/, '')
    pickedMentionsRef.current = [...pickedMentionsRef.current.filter(m => m.id !== u.id), { id: u.id, handle }]
    const sel = window.getSelection()
    const node = sel?.anchorNode
    if (sel && node && node.nodeType === Node.TEXT_NODE) {
      const offset = sel.anchorOffset
      const at = (node.textContent || '').slice(0, offset).lastIndexOf('@')
      if (at >= 0) {
        const r = document.createRange()
        r.setStart(node, at)
        r.setEnd(node, offset)
        sel.removeAllRanges()
        sel.addRange(r)
      }
    }
    document.execCommand('insertText', false, `@${handle}\u00a0`)
    const editor = getEditor()
    if (editor) setContent(editor.innerHTML)
    setMentionQuery(null)
    setMentionResults([])
  }

  const startMention = () => {
    const sel = window.getSelection()
    const node = sel?.anchorNode
    const prev = node && node.nodeType === Node.TEXT_NODE ? (node.textContent || '').slice(0, sel!.anchorOffset).slice(-1) : ''
    insertAtCaret(prev && !/\s|\u00a0/.test(prev) ? ' @' : '@')
    requestAnimationFrame(detectMention)
  }

  // Plain text, for the character count (the editor value is HTML)
  const plainText = useMemo(() => {
    if (typeof window === 'undefined') return content.replace(/<[^>]*>/g, '')
    // A parsed document never loads or runs anything, unlike an element's innerHTML
    const { body } = new DOMParser().parseFromString(`<body>${content.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(div|p)>/gi, '\n')}`, 'text/html')
    return (body.textContent || '').replace(/\n$/, '')
  }, [content])

  const previewUrl = useMemo(() => (imageFile ? URL.createObjectURL(imageFile) : null), [imageFile])
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl) }, [previewUrl])

  // Kept while you write, so leaving with Back or closing the app loses nothing. The cross clears it (`discard`)
  useEffect(() => {
    if (!isOpen) return
    const t = setTimeout(() => {
      try {
        if (plainText.trim()) localStorage.setItem(DRAFT_KEY, content)
        else localStorage.removeItem(DRAFT_KEY)
      } catch {}
    }, 400)
    return () => clearTimeout(t)
  }, [content, plainText, isOpen])

  const resetForm = () => {
    setContent("")
    setImageFile(null)
    setAttachedSnippet(null)
    setShowEmojis(false)
    setHelping(false)
    setError(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }
  const openComposer = (back = false) => {
    resetForm()
    try {
      const draft = localStorage.getItem(DRAFT_KEY)
      if (draft) setContent(draft)
    } catch {}
    if (back) { // after a restart: the whole screen, no keyboard comes up by itself
      flushSync(() => { setReady(true); setIsOpen(true) })
      return place(0, Math.round(window.innerHeight / pageZoom()))
    }
    show()
  }

  // In the same tap: the screen starts moving and the keyboard comes up, nothing waits for anything
  const show = () => {
    flushSync(() => { setReady(true); setPosted(null); setIsOpen(true) })
    const z = pageZoom()
    const portrait = window.innerHeight > window.innerWidth
    const visible = window.innerHeight / z - (portrait ? savedKeyboard() : 0)
    if (visible > 200) place(0, Math.round(visible))
    const editor = getEditor()
    if (!editor) return
    editor.focus({ preventScroll: true })
    const r = document.createRange()
    r.selectNodeContents(editor)
    r.collapse(false)
    const sel = window.getSelection()
    sel?.removeAllRanges()
    sel?.addRange(r)
  }

  // "Post to feed" from elsewhere in the app (e.g. Daily Arena results) opens this composer pre-filled
  const openWithRef = useRef<(text: string, back?: boolean) => void>(() => {})
  useEffect(() => {
    openWithRef.current = (text: string, back = false) => {
      if (!text) return openComposer(back) // just the composer, with the draft that was left in it
      resetForm()
      setContent(text)
      show()
    }
  })
  useEffect(() => {
    const onCompose = (e: Event) => {
      if (!isPhoneLayout()) return
      const { text = "", back = false } = (e as CustomEvent<{ text?: string; back?: boolean }>).detail ?? {}
      openWithRef.current(text, back)
    }
    window.addEventListener("trackr:compose", onCompose)
    return () => window.removeEventListener("trackr:compose", onCompose)
  }, [])

  useEffect(() => noteOpen("compose", () => isOpen), [isOpen])

  const pickImage = (file: File | null | undefined) => {
    if (!file) return
    const ok = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg', 'image/gif'].includes(file.type.toLowerCase())
    if (!ok) { setError("That file type isn't supported. Use a JPG, PNG, WebP or GIF."); return }
    if (file.size > 10 * 1024 * 1024) { setError("That image is over 10 MB. Pick a smaller one."); return }
    setError(null)
    setImageFile(file)
    void startPhotoCheck(file)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
      e.preventDefault()
      toggleBold()
    }
  }



  // Back closes it and keeps the text; only the attachments are dropped
  const handleClose = () => {
    if (isSubmitting) return
    getEditor()?.blur()
    setShowEmojis(false)
    setHelping(false)
    setMentionQuery(null)
    setIsOpen(false)
  }

  // The cross means "I don't want this": the next post starts empty
  const discard = () => {
    if (isSubmitting) return
    handleClose()
    try { localStorage.removeItem(DRAFT_KEY) } catch {}
  }

  // Phone Back closes the code editor first, then the composer (the draft is kept)
  useBackToClose(isOpen && !isCodeModalOpen, handleClose)
  useBackToClose(isCodeModalOpen, () => setIsCodeModalOpen(false))

  useBackToClose(helping && isOpen, () => setHelping(false))

  // His suggestion takes the place of the text, and can be taken back
  const caretToEnd = () => requestAnimationFrame(() => {
    const editor = getEditor()
    if (!editor) return
    editor.focus({ preventScroll: true })
    window.getSelection()?.selectAllChildren(editor)
    window.getSelection()?.collapseToEnd()
  })
  // A suggestion with gaps (___): the first one is marked, so typing fills it
  const markFirstGap = () => {
    const editor = getEditor()
    const walk = editor && document.createTreeWalker(editor, NodeFilter.SHOW_TEXT)
    while (walk?.nextNode()) {
      const node = walk.currentNode, gap = node.textContent?.match(/_{3,}/)
      if (gap?.index === undefined) continue
      window.getSelection()?.setBaseAndExtent(node, gap.index, node, gap.index + gap[0].length)
      return
    }
  }
  const useIdea = (text: string) => {
    const was = content
    setContent(text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"))
    setHelping(false)
    caretToEnd()
    if (text.includes("___")) requestAnimationFrame(() => requestAnimationFrame(markFirstGap))
    if (plainText.trim()) showToast({ text: "Text replaced", tone: "plain", over: true, action: { label: "Undo", onClick: () => { setContent(was); caretToEnd() } } })
  }

  const handlePasteImage = (file: File) => {
    const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg', 'image/gif']
    if (!validTypes.includes(file.type.toLowerCase())) return
    if (file.size > 10 * 1024 * 1024) { setError("That image is over 10 MB. Pick a smaller one."); return }

    const ext = file.type.split('/')[1]?.replace('jpeg', 'jpg') || 'png'
    const fileName = file.name && file.name !== 'image.png' && file.name !== 'blob'
      ? file.name
      : `pasted-${Date.now()}.${ext}`
    const namedFile = new File([file], fileName, { type: file.type })
    setImageFile(namedFile)
    void startPhotoCheck(namedFile)
  }

  const handleGlobalPaste = (e: React.ClipboardEvent) => {
    if (e.clipboardData?.files && e.clipboardData.files.length > 0) {
      for (let i = 0; i < e.clipboardData.files.length; i++) {
        const file = e.clipboardData.files[i]
        if (file && file.type.startsWith('image/')) {
          e.preventDefault()
          handlePasteImage(file)
          return
        }
      }
    }
    const items = e.clipboardData?.items
    if (items) {
      for (let i = 0; i < items.length; i++) {
        const item = items[i]
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile()
          if (file) {
            e.preventDefault()
            handlePasteImage(file)
            return
          }
        }
      }
    }
  }

  // Streak and badges, after the post is out
  const updateStreak = async (userId: string, streakBefore: Awaited<ReturnType<typeof getStreakSnapshot>>) => {
    try {
      const result = await updateUserStreakAndBadge(supabase, userId, streakBefore)
      if (result) {
        window.dispatchEvent(
          new CustomEvent('profile-updated', {
            detail: {
              consistency_score: result.streak,
              badge_level: result.badgeLevel,
              last_post_date: new Date().toISOString().split('T')[0]
            }
          })
        )

        if ('isNewDay' in result && result.isNewDay) setDayNote(postedNote(result.streak, result.badgeLevel))
      }
    } catch (streakErr) {
      console.error("Error updating streak/badge on mobile post:", streakErr)
    }
  }

  const handlePost = async () => {
    if (!canPost) return
    setError(null)

    setIsSubmitting(true)
    try {
      await checkWords(content, attachedSnippet?.title, attachedSnippet?.code)
      // Read from the phone, not the network: the database checks who is posting anyway
      const { data: { session } } = await supabase.auth.getSession()
      const user = session?.user ?? (await supabase.auth.getUser()).data.user
      if (!user) throw new Error("Not authenticated")
      const snapshot = getStreakSnapshot(supabase, user.id).catch(() => null)

      let imageUrl = null

      if (imageFile) {
        // Phone photos are often 4-8 MB: shrink to 1600px WebP first, so posting is quick on
        // mobile data and the feed loads light images for everyone
        await checkPhoto(imageFile)
        imageUrl = await uploadFile(supabase, 'post_images', user.id, await shrinkImage(imageFile))
      }

      const finalSnippetBlock = attachedSnippet 
        ? `\`\`\`${attachedSnippet.language}:${attachedSnippet.theme}${attachedSnippet.title ? `:${attachedSnippet.title}` : ''}\n${attachedSnippet.code}\n\`\`\`` 
        : null
      const body = plainText.trim() ? content.trim() : ''
      const finalPostContent = finalSnippetBlock
        ? (body ? `${body}\n\n${finalSnippetBlock}` : finalSnippetBlock)
        : body

      const streakBefore = await snapshot
      const { data: insertedPost, error } = await supabase.from('posts').insert({
        user_id: user.id,
        content: finalPostContent,
        tags: [...(streakBefore && !streakBefore.last_post_date ? [firstTag()] : []), ...extractHashtags(finalPostContent)],
        type: null,
        image_url: imageUrl
      }).select(`
        *,
        profiles!posts_user_id_fkey(id, full_name, avatar_url, bio, college, consistency_score, last_post_date, streak)
      `).single()

      if (error) throw error

      if (insertedPost) {
        const formattedNewPost = {
          ...insertedPost,
          user_has_liked: false,
          user_has_bookmarked: false,
          likes_count: 0,
          comments_count: 0,
          bookmarks_count: 0,
          is_pinned: false
        }
        window.dispatchEvent(new CustomEvent('post-created', { detail: formattedNewPost }))
      }

      // Notify everyone tagged (picked from suggestions or typed, any letter case)
      if (insertedPost) {
        const knownIds = pickedMentionsRef.current
          .filter(m => plainText.toLowerCase().includes(`@${m.handle.toLowerCase()}`))
          .map(m => m.id)
        void notifyMentions(supabase, { text: plainText, actorId: user.id, postId: insertedPost.id, knownIds })
      }

      // It is saved: close now, and let the streak and page numbers catch up afterwards
      try { localStorage.removeItem(DRAFT_KEY) } catch {}
      getEditor()?.blur()
      setIsOpen(false)
      setDayNote('')
      setPosted(insertedPost?.id ?? null)
      setTimeout(() => {
        resetForm()
        void updateStreak(user.id, streakBefore).then(() => router.refresh())
      }, 320)
    } catch (error) {
      console.error("Error posting:", error)
      setError(navigator.onLine === false
        ? "You're offline. Your post is saved here; try again when you're connected."
        : moderationMessage(error) || "Couldn't post that. Your text is saved; tap Post to try again.")
    } finally {
      setIsSubmitting(false)
    }
  }

  // No floating button on Messages (it has its own composer) or in the Arena (it would cover the quiz)
  const hideFab = shownPath?.startsWith('/messages') || shownPath?.startsWith('/challenges') || shownPath?.startsWith('/post/')

  const LIMIT = 500
  const used = plainText.length
  const remaining = LIMIT - used
  const overLimit = remaining < 0
  const canPost = !isSubmitting && !overLimit && (!!plainText.trim() || !!imageFile || !!attachedSnippet)
  const ringPct = Math.min(100, (used / LIMIT) * 100)
  // Same rule as the profile, menu and log out card
  const { streak, postedToday, next, left } = getStreakStatus(profile)
  const streakLine = !streak
    ? 'Post today to start your streak'
    : postedToday
      ? next ? `Day ${streak} done. ${plural(left)} to your ${next.name}` : `You're on a ${streak}-day streak`
      : next && left === 1 ? `This post earns your ${next.name}` : `Post today to keep your ${streak}-day streak`
  // Toolbar taps must not steal focus, or the keyboard drops on every tap
  const keepFocus = (e: React.PointerEvent | React.MouseEvent) => e.preventDefault()
  const tool = (active: boolean) =>
    `w-11 h-11 rounded-full flex items-center justify-center text-violet-600 dark:text-violet-400 active:bg-violet-600/15 transition-colors ${active ? 'bg-violet-600/10' : ''}`

  return (
    <>
      {/* Floating compose button, like X, with Tracky sitting on it: ask him anything about Trackr */}
      {!hideFab && <TrackyPerch phone place="md:hidden fixed right-3 bottom-[calc(6.75rem+env(safe-area-inset-bottom,0px))]" back="z-[39]" front="z-[41]" />}
      {!hideFab && <button
        onClick={() => openComposer()}
        data-compose-fab=""
        className="md:hidden fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] right-4 w-14 h-14 bg-violet-600 text-white rounded-full flex items-center justify-center shadow-[0_6px_18px_rgba(124,58,237,0.4)] active:scale-95 transition-transform z-40"
        aria-label="New post"
      >
        <PenLine className="w-6 h-6 stroke-[2.2]" />
      </button>}

      {posted && !isOpen && (
        <div className="md:hidden fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] z-40 flex justify-center pointer-events-none">
          <div role="status" className="posted-pill pointer-events-auto flex items-center gap-2.5 h-11 pl-2.5 pr-1.5 rounded-full bg-[#0f1419] dark:bg-[#e7e9ea] text-white dark:text-[#0f1419] text-[14px] font-semibold shadow-lg">
            <span className="w-6 h-6 rounded-full bg-violet-600 text-white flex items-center justify-center"><Check className="w-3.5 h-3.5" strokeWidth={3} /></span>
            {dayNote || 'Posted'}
            <Link href={`/post/${posted}`} onClick={() => setPosted(null)} className="h-8 px-3 rounded-full bg-white/15 dark:bg-black/10 flex items-center font-bold">View</Link>
          </div>
        </div>
      )}

      {ready && <>
        <div className="composer-scrim md:hidden fixed inset-0 z-[99] bg-black/40" data-state={isOpen ? "open" : "closed"} aria-hidden="true" />
        <div
          onPaste={handleGlobalPaste}
          role={isOpen ? "dialog" : undefined}
          aria-modal={isOpen ? "true" : undefined}
          aria-label={isOpen ? "New post" : undefined}
          data-state={isOpen ? "open" : "closed"}
          className="composer md:hidden fixed inset-0 z-[100] bg-white dark:bg-black"
        >
        <div ref={areaRef} className="absolute inset-x-0 top-0 h-full flex flex-col">
          {/* Top bar: close, then Post */}
          <div className="relative flex items-center justify-between pl-2 pr-4 h-14 shrink-0">
            <button
              onClick={discard}
              className="w-11 h-11 rounded-full flex items-center justify-center text-[#0f1419] dark:text-[#e7e9ea] active:bg-black/5 dark:active:bg-white/10 transition-colors"
              aria-label="Close and clear"
            >
              <X className="w-[23px] h-[23px]" strokeWidth={2} />
            </button>
            <button
              onPointerDown={keepFocus}
              onClick={handlePost}
              disabled={!canPost}
              className={`h-9 min-w-[76px] px-5 rounded-full text-[15px] font-bold text-white transition-[background-color,transform] duration-150 active:scale-95 flex items-center justify-center ${
                canPost || isSubmitting ? 'bg-violet-600' : 'bg-violet-600/40'
              }`}
            >
              {isSubmitting ? 'Posting…' : 'Post'}
            </button>
            {isSubmitting && (
              <div className="absolute inset-x-0 bottom-0 h-[2px] overflow-hidden" aria-hidden="true"><div className="composer-sending h-full w-full" /></div>
            )}
          </div>

          {/* Writing area */}
          <div
            className={`flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 flex flex-col ${helping ? 'pb-14' : 'pb-4'}`}
            onClick={e => { if (e.target === e.currentTarget) getEditor()?.focus() }}
          >
            <div className="composer-rise flex items-center gap-3 pt-1">
              <img
                src={stillAvatar(profile?.avatar_url) || `https://ui-avatars.com/api/?name=${encodeURIComponent(profile?.full_name || 'User')}&background=7C3AED&color=fff`}
                alt=""
                className="w-11 h-11 rounded-full object-cover shrink-0"
              />
              <div className="min-w-0">
                <p className="text-[15px] leading-5 font-bold text-[#0f1419] dark:text-[#e7e9ea] truncate">{profile?.full_name || 'You'}</p>
                <p className="flex items-center gap-1 text-[13px] leading-[18px] text-[#536471] dark:text-[#71767b]">
                  <StreakFlame days={streak} className="w-3.5 h-3.5" />
                  <span className="truncate">{streakLine}</span>
                </p>
              </div>
            </div>
            <div className="composer-rise min-w-0 flex flex-col pt-2" style={{ '--i': 1 } as React.CSSProperties}>
              <RichTextEditor
                value={content}
                onChange={onEditorChange}
                onKeyDown={handleKeyDown}
                onPasteImage={handlePasteImage}
                placeholder="What did you work on today?"
                className={`w-full text-[20px] leading-[1.4] bg-transparent mobile-rich-editor caret-violet-600 text-[#0f1419] dark:text-[#e7e9ea] border-none px-0 py-2 focus-visible:ring-0 ${imageFile || attachedSnippet ? 'min-h-[44px]' : 'min-h-[120px]'}`}
                placeholderClassName="text-[20px] text-[#536471] dark:text-[#71767b] px-0 py-2"
              />

              {attachedSnippet && (
                <SnippetAttachment snippet={attachedSnippet} onEdit={() => setIsCodeModalOpen(true)} onRemove={() => setAttachedSnippet(null)} className="mt-3" />
              )}

              {previewUrl && (
                <div className="relative mt-2 w-full rounded-2xl overflow-hidden border border-[#cfd9de] dark:border-[#333639] bg-[#f7f9f9] dark:bg-[#16181c] animate-in fade-in zoom-in-95 duration-200">
                  <img src={previewUrl} alt="Attachment preview" className="block w-full max-h-[340px] object-cover" />
                  <div className="absolute inset-x-0 top-0 flex items-center justify-between p-2">
                    <button
                      type="button"
                      onPointerDown={keepFocus}
                      onClick={() => fileInputRef.current?.click()}
                      className="h-8 px-3 rounded-full bg-[#0f1419]/70 text-white text-[13px] font-bold active:scale-95"
                    >
                      Change
                    </button>
                    <button
                      type="button"
                      onClick={() => { setImageFile(null); if (fileInputRef.current) fileInputRef.current.value = '' }}
                      className="w-8 h-8 rounded-full bg-[#0f1419]/70 text-white flex items-center justify-center active:scale-90"
                      aria-label="Remove image"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  {imageFile && (
                    <span className="absolute bottom-2 left-2 rounded-md bg-[#0f1419]/70 px-1.5 py-0.5 text-[11px] font-semibold text-white">
                      {(imageFile.size / 1024 / 1024).toFixed(1)} MB
                    </span>
                  )}
                </div>
              )}

              {error && (
                <p role="alert" className="mt-3 text-[14px] text-[#f4212e]">{error}</p>
              )}
            </div>
          </div>

          {/* @mention suggestions, above the toolbar */}
          {mentionQuery !== null && (mentionResults.length > 0 || mentionLoading) && (
            <div className="shrink-0 border-t border-[#eff3f4] dark:border-[#2f3336] max-h-[232px] overflow-y-auto overscroll-contain bg-white dark:bg-black animate-in fade-in slide-in-from-bottom-2 duration-150" role="listbox" aria-label="Mention suggestions">
              {mentionResults.length === 0 && mentionLoading && (
                <div className="flex items-center gap-2 px-4 py-3 text-[14px] text-[#536471]"><Loader2 className="w-4 h-4 animate-spin" /> Finding students…</div>
              )}
              {mentionResults.map(u => (
                <button
                  key={u.id}
                  type="button"
                  role="option"
                  aria-selected={false}
                  onPointerDown={keepFocus}
                  onClick={() => pickMention(u)}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-left active:bg-black/[0.04] dark:active:bg-white/[0.06]"
                >
                  <img
                    src={smallImage(u.avatar_url, 128) || `https://ui-avatars.com/api/?name=${encodeURIComponent(u.full_name || u.username || 'U')}&background=7C3AED&color=fff`}
                    alt=""
                    className="w-10 h-10 rounded-full object-cover shrink-0"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-bold text-[#0f1419] dark:text-[#e7e9ea] truncate">{u.full_name || u.username}</span>
                    <span className="block text-[13px] text-[#536471] dark:text-[#71767b] truncate">
                      @{(u.username || getUserHandle(u)).replace(/^@/, '')}{u.college ? ` · ${u.college}` : ''}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Emoji tray, above the toolbar */}
          {showEmojis && (
            <div className="shrink-0 border-t border-[#eff3f4] dark:border-[#2f3336] px-2 py-2 grid grid-cols-10 gap-0.5 animate-in fade-in slide-in-from-bottom-2 duration-150">
              {quickEmojis.map(emoji => (
                <button
                  key={emoji}
                  type="button"
                  onPointerDown={keepFocus}
                  onClick={() => insertAtCaret(emoji)}
                  className="h-10 text-[22px] rounded-lg active:bg-black/5 dark:active:bg-white/10 flex items-center justify-center"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}

          {helping && <WriteHelp text={plainText} onUse={useIdea} onClose={() => { setHelping(false); caretToEnd() }} className="shrink-0 px-3 pb-3" />}

          {/* Starters, within reach of the thumb, while the box is empty */}
          {!plainText.trim() && !imageFile && !attachedSnippet && !showEmojis && !helping && mentionQuery === null && (
            <div className="composer-rise composer-chips shrink-0 flex gap-2 overflow-x-auto overscroll-x-contain px-4 pb-3" style={{ '--i': 2 } as React.CSSProperties}>
              {ai && (
                <button type="button" onMouseDown={keepFocus} onClick={() => setHelping(true)} className="shrink-0 h-9 pl-2.5 pr-3.5 rounded-full bg-violet-600 flex items-center gap-1.5 text-[14px] font-semibold text-white active:bg-violet-700 transition-colors">
                  <TrackyIcon className="w-[18px] h-[18px]" />
                  Write it for me
                </button>
              )}
              {PROMPTS.map(({ text, icon: Icon }) => (
                <button
                  key={text}
                  type="button"
                  onMouseDown={keepFocus}
                  onClick={() => insertAtCaret(text)}
                  className="shrink-0 h-9 pl-2.5 pr-3.5 rounded-full bg-violet-600/[0.08] dark:bg-violet-400/[0.14] flex items-center gap-1.5 text-[14px] font-semibold text-violet-700 dark:text-violet-300 active:bg-violet-600/20 transition-colors"
                >
                  <Icon className="w-4 h-4" strokeWidth={2.2} />
                  {text.trim()}
                </button>
              ))}
            </div>
          )}

          {/* Toolbar: sits on the keyboard because the sheet follows the visible viewport */}
          <div className="flex items-center justify-between pl-1.5 pr-4 h-[52px] border-t border-[#eff3f4] dark:border-[#2f3336] bg-white dark:bg-black shrink-0 pb-[env(safe-area-inset-bottom,0px)] box-content">
            <div className="flex items-center">
              <input
                type="file"
                ref={fileInputRef}
                onChange={(e) => pickImage(e.target.files?.[0])}
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
              />
              <button type="button" onPointerDown={keepFocus} onClick={() => fileInputRef.current?.click()} className={tool(!!imageFile)} aria-label="Add photo">
                <ImageIcon className="w-5 h-5" strokeWidth={2} />
              </button>
              <button type="button" onPointerDown={keepFocus} onClick={() => setIsCodeModalOpen(true)} className={tool(!!attachedSnippet)} aria-label="Add code snippet">
                <Code2 className="w-5 h-5" strokeWidth={2} />
              </button>
              <button type="button" onPointerDown={keepFocus} onClick={() => { setShowEmojis(v => !v); setHelping(false) }} className={tool(showEmojis)} aria-label="Emoji" aria-expanded={showEmojis}>
                <Smile className="w-5 h-5" strokeWidth={2} />
              </button>
              <button type="button" onPointerDown={keepFocus} onClick={startMention} className={tool(mentionQuery !== null)} aria-label="Mention someone">
                <AtSign className="w-5 h-5" strokeWidth={2} />
              </button>
              <button type="button" onPointerDown={keepFocus} onClick={toggleBold} className={tool(false)} aria-label="Bold">
                <Bold className="w-5 h-5" strokeWidth={2.4} />
              </button>
              {ai && (
                <button type="button" onPointerDown={keepFocus} onClick={() => { setShowEmojis(false); setMentionQuery(null); setHelping(v => !v) }} className={tool(helping)} aria-label="Writing help" aria-expanded={helping}>
                  <TrackyIcon className="w-[22px] h-[22px]" />
                </button>
              )}
            </div>

            {/* Character ring, like X: the number only shows near the limit */}
            {used > 0 && (
              <div className="flex items-center gap-2" aria-live="polite">
                {remaining <= 40 && (
                  <span className={`text-[13px] tabular-nums ${overLimit ? 'text-[#f4212e]' : 'text-[#536471]'}`}>{remaining}</span>
                )}
                <svg className="w-[22px] h-[22px] -rotate-90" viewBox="0 0 36 36" aria-hidden="true">
                  <circle cx="18" cy="18" r="15.9155" fill="none" strokeWidth="3" className="stroke-[#eff3f4] dark:stroke-[#2f3336]" />
                  <circle
                    cx="18" cy="18" r="15.9155" fill="none" strokeWidth="3" strokeLinecap="round"
                    strokeDasharray={`${ringPct} 100`}
                    className={`transition-[stroke-dasharray] duration-150 ${overLimit ? 'stroke-[#f4212e]' : remaining <= 40 ? 'stroke-[#ffd400]' : 'stroke-violet-600'}`}
                  />
                </svg>
              </div>
            )}
          </div>
        </div>
        </div>
      </>}

      <CodeSnippetModal
        open={isCodeModalOpen}
        onOpenChange={setIsCodeModalOpen}
        initialData={attachedSnippet}
        onSaveSnippet={(snippet) => setAttachedSnippet(snippet)}
      />
    </>
  )
}
