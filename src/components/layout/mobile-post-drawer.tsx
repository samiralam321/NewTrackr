'use client'

import { pageZoom } from "@/lib/layout-width"
import { useBackToClose } from "@/lib/overlay-history"
import { extractHashtags } from "@/lib/explore/trending"
import { useState, useRef, useEffect, useMemo } from "react"
import { RichTextEditor } from "@/components/ui/rich-text-editor"
import { X, Image as ImageIcon, Loader2, PenLine, Smile, AtSign, Code2, Bold, Flame } from "lucide-react"
import { CodeSnippetModal, CodeSnippetData } from "@/components/dashboard/code-snippet-modal"
import { LANGUAGE_LABELS } from "@/components/ui/carbon-code-block"
import { createClient } from "@/lib/supabase/client"
import { useRouter, usePathname } from "next/navigation"
import { updateUserStreakAndBadge, getStreakSnapshot, getCurrentStreak } from "@/lib/utils/streak"
import { getUserHandle } from "@/lib/utils/user"

async function shrinkImage(file: File): Promise<Blob> {
  if (file.type === 'image/gif' || file.size < 400 * 1024) return file
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    const blob = await new Promise<Blob | null>(res => canvas.toBlob(res, 'image/webp', 0.85))
    return blob && blob.size < file.size ? blob : file
  } catch {
    return file
  }
}

const PROMPTS = ["Today I learned ", "Solved ", "Built ", "Shipped ", "Stuck on "]

export function MobilePostDrawer({ profile }: { profile?: any }) {
  const pathname = usePathname()
  const [isOpen, setIsOpen] = useState(false)
  const [content, setContent] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [showEmojis, setShowEmojis] = useState(false)
  const [isCodeModalOpen, setIsCodeModalOpen] = useState(false)
  const [attachedSnippet, setAttachedSnippet] = useState<CodeSnippetData | null>(null)
  // The part of the screen the keyboard leaves visible. Android can also scroll the page when the
  // keyboard opens, so the sheet follows both the visible height and its offset from the top.
  const [visibleBox, setVisibleBox] = useState<{ top: number; height: number } | null>(null)

  useEffect(() => {
    const vv = window.visualViewport
    if (!isOpen || !vv) return
    const update = () => { const z = pageZoom(); setVisibleBox({ top: Math.round(vv.offsetTop / z), height: Math.round(vv.height / z) }) }
    const first = requestAnimationFrame(update)
    vv.addEventListener("resize", update)
    vv.addEventListener("scroll", update)
    return () => {
      cancelAnimationFrame(first)
      vv.removeEventListener("resize", update)
      vv.removeEventListener("scroll", update)
      setVisibleBox(null)
    }
  }, [isOpen])
  const quickEmojis = ["🚀", "🔥", "💡", "💻", "🐛", "✅", "🎉", "👀", "🙌", "🧠", "📚", "⚡", "🏆", "😅", "🤝", "💪", "🎯", "📈", "☕", "❤️"]
  const [error, setError] = useState<string | null>(null)
  const DRAFT_KEY = "trackr_compose_draft"
  
  const fileInputRef = useRef<HTMLInputElement>(null)
  const supabase = createClient()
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

  const pickMention = (u: MentionUser) => {
    const handle = (u.username || getUserHandle(u)).replace(/^@/, '')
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
    const div = document.createElement('div')
    div.innerHTML = content.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(div|p)>/gi, '\n')
    return (div.textContent || '').replace(/\n$/, '')
  }, [content])

  const previewUrl = useMemo(() => (imageFile ? URL.createObjectURL(imageFile) : null), [imageFile])
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl) }, [previewUrl])

  // Keep a draft, like X: closing the composer never loses what you typed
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

  // Keyboard up straight away, cursor in the box
  useEffect(() => {
    if (!isOpen) return
    const id = requestAnimationFrame(() => {
      const editor = getEditor()
      if (!editor) return
      editor.focus()
      const r = document.createRange()
      r.selectNodeContents(editor)
      r.collapse(false)
      const sel = window.getSelection()
      sel?.removeAllRanges()
      sel?.addRange(r)
    })
    return () => cancelAnimationFrame(id)
  }, [isOpen])

  const resetForm = () => {
    setContent("")
    setImageFile(null)
    setAttachedSnippet(null)
    setShowEmojis(false)
    setError(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }
  const openComposer = () => {
    resetForm()
    try {
      const draft = localStorage.getItem(DRAFT_KEY)
      if (draft) setContent(draft)
    } catch {}
    setIsOpen(true)
  }

  // "Post to feed" from elsewhere in the app (e.g. Daily Arena results) opens this composer pre-filled
  const openWithRef = useRef<(text: string) => void>(() => {})
  useEffect(() => {
    openWithRef.current = (text: string) => { resetForm(); setContent(text); setIsOpen(true) }
  })
  useEffect(() => {
    const onCompose = (e: Event) => {
      if (!window.matchMedia("(max-width: 767px)").matches) return
      openWithRef.current((e as CustomEvent<{ text?: string }>).detail?.text ?? "")
    }
    window.addEventListener("trackr:compose", onCompose)
    return () => window.removeEventListener("trackr:compose", onCompose)
  }, [])

  const pickImage = (file: File | null | undefined) => {
    if (!file) return
    const ok = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg', 'image/gif'].includes(file.type.toLowerCase())
    if (!ok) { setError("That file type isn't supported. Use a JPG, PNG, WebP or GIF."); return }
    if (file.size > 10 * 1024 * 1024) { setError("That image is over 10 MB. Pick a smaller one."); return }
    setError(null)
    setImageFile(file)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
      e.preventDefault()
      toggleBold()
    }
  }



  // Closing keeps the text as a draft; only the attachments are dropped
  const handleClose = () => {
    if (isSubmitting) return
    setShowEmojis(false)
    setIsOpen(false)
  }

  // Phone Back closes the code editor first, then the composer (the draft is kept)
  useBackToClose(isOpen && !isCodeModalOpen, handleClose)
  useBackToClose(isCodeModalOpen, () => setIsCodeModalOpen(false))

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

  const handlePost = async () => {
    if (!canPost) return
    setError(null)

    setIsSubmitting(true)
    try {
      const { data: userData } = await supabase.auth.getUser()
      if (!userData.user) throw new Error("Not authenticated")

      let imageUrl = null

      if (imageFile) {
        // Phone photos are often 4-8 MB: shrink to 1600px WebP first, so posting is quick on
        // mobile data and the feed loads light images for everyone
        const upload = await shrinkImage(imageFile)
        const fileExt = upload.type === 'image/webp' ? 'webp' : imageFile.name.split('.').pop()
        const fileName = `${userData.user.id}-${Date.now()}.${fileExt}`
        const { error: uploadError } = await supabase.storage
          .from('post_images')
          .upload(fileName, upload, { contentType: upload.type, cacheControl: '31536000' })
        
        if (uploadError) throw uploadError

        const { data: publicUrl } = supabase.storage
          .from('post_images')
          .getPublicUrl(fileName)
        
        imageUrl = publicUrl.publicUrl
      }

      const finalSnippetBlock = attachedSnippet 
        ? `\`\`\`${attachedSnippet.language}:${attachedSnippet.theme}${attachedSnippet.title ? `:${attachedSnippet.title}` : ''}\n${attachedSnippet.code}\n\`\`\`` 
        : null
      const body = plainText.trim() ? content.trim() : ''
      const finalPostContent = finalSnippetBlock
        ? (body ? `${body}\n\n${finalSnippetBlock}` : finalSnippetBlock)
        : body

      const streakBefore = await getStreakSnapshot(supabase, userData.user.id)
      const { data: insertedPost, error } = await supabase.from('posts').insert({
        user_id: userData.user.id,
        content: finalPostContent,
        tags: extractHashtags(finalPostContent),
        type: null,
        image_url: imageUrl
      }).select(`
        *,
        profiles!posts_user_id_fkey(id, full_name, avatar_url, bio, college, consistency_score, streak),
        likes(user_id),
        comments(user_id, id),
        bookmarks(user_id)
      `).single()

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

      if (error) throw error

      // Notify everyone tagged with @username
      if (insertedPost) {
        const handles = Array.from(new Set(Array.from(plainText.matchAll(/@([a-zA-Z0-9_]+)/g)).map(m => m[1].toLowerCase())))
        if (handles.length) {
          try {
            const { data: tagged } = await supabase.from('profiles').select('id, username').in('username', handles)
            const rows = (tagged || [])
              .filter((p: { id: string }) => p.id !== userData.user!.id)
              .map((p: { id: string }) => ({ user_id: p.id, actor_id: userData.user!.id, type: 'mention', post_id: insertedPost.id, is_read: false }))
            if (rows.length) await supabase.from('notifications').insert(rows)
          } catch (e) {
            console.warn('Mention notifications failed:', e)
          }
        }
      }

      // Update streak and handle badge achievements
      try {
        const result = await updateUserStreakAndBadge(supabase, userData.user.id, streakBefore)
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

          if ('isNewBadgeEarned' in result && result.isNewBadgeEarned) {
            window.dispatchEvent(
              new CustomEvent('badge-earned', {
                detail: {
                  level: result.badgeLevel,
                  streak: result.streak,
                },
              })
            )
          }
        }
      } catch (streakErr) {
        console.error("Error updating streak/badge on mobile post:", streakErr)
      }

      // Reset form
      try { localStorage.removeItem(DRAFT_KEY) } catch {}
      resetForm()
      setIsOpen(false)
      router.refresh()
    } catch (error) {
      console.error("Error posting:", error)
      setError(navigator.onLine === false
        ? "You're offline. Your post is saved here; try again when you're connected."
        : "Couldn't post that. Your text is saved; tap Post to try again.")
    } finally {
      setIsSubmitting(false)
    }
  }

  // Not on Messages (it has its own composer). On the Arena only the floating button hides (it would cover
  // the quiz); the composer stays available for "Post to feed" from the results.
  if (pathname?.startsWith('/messages')) {
    return null;
  }
  const hideFab = pathname?.startsWith('/challenges')

  const LIMIT = 500
  const used = plainText.length
  const remaining = LIMIT - used
  const overLimit = remaining < 0
  const canPost = !isSubmitting && !overLimit && (!!plainText.trim() || !!imageFile || !!attachedSnippet)
  const ringPct = Math.min(100, (used / LIMIT) * 100)
  const today = new Date().toISOString().split('T')[0]
  const postedToday = profile?.last_post_date === today
  // Same rule as the profile, menu and log out card
  const streak = getCurrentStreak(profile?.consistency_score ?? null, profile?.last_post_date ?? null)
  const streakLine = streak > 0
    ? (postedToday ? `You're on a ${streak}-day streak` : `Post today to keep your ${streak}-day streak`)
    : 'Your first post starts your streak'
  // Toolbar taps must not steal focus, or the keyboard drops on every tap
  const keepFocus = (e: React.PointerEvent | React.MouseEvent) => e.preventDefault()
  const tool = (active: boolean) =>
    `w-10 h-10 rounded-full flex items-center justify-center text-[#7C3AED] active:bg-[#7C3AED]/10 transition-colors ${active ? 'bg-[#7C3AED]/10' : ''}`

  return (
    <>
      {/* Floating compose button, like X */}
      {!hideFab && <button
        onClick={openComposer}
        data-compose-fab=""
        className="md:hidden fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] right-4 w-14 h-14 bg-[#7C3AED] text-white rounded-full flex items-center justify-center shadow-[0_6px_18px_rgba(124,58,237,0.4)] active:scale-95 transition-transform z-40"
        aria-label="New post"
      >
        <PenLine className="w-6 h-6 stroke-[2.2]" />
      </button>}

      {isOpen && (
        <div
          onPaste={handleGlobalPaste}
          role="dialog"
          aria-modal="true"
          aria-label="New post"
          style={visibleBox ? { top: `${visibleBox.top}px`, height: `${visibleBox.height}px` } : undefined}
          className="md:hidden fixed inset-x-0 top-0 h-[100dvh] z-[100] bg-white dark:bg-black flex flex-col animate-in slide-in-from-bottom-6 fade-in duration-200"
        >
          {/* Top bar: close, then Post */}
          <div className="flex items-center justify-between pl-2 pr-3 h-[52px] shrink-0">
            <button
              onClick={handleClose}
              className="w-10 h-10 rounded-full flex items-center justify-center text-[#0f1419] dark:text-[#e7e9ea] active:bg-black/5 dark:active:bg-white/10"
              aria-label="Close (your text is kept as a draft)"
            >
              <X className="w-[22px] h-[22px]" strokeWidth={2} />
            </button>
            <button
              onClick={handlePost}
              disabled={!canPost}
              className={`h-9 min-w-[68px] px-4 rounded-full text-[15px] font-bold text-white transition-colors flex items-center justify-center ${
                canPost ? 'bg-[#7C3AED] active:bg-[#6D28D9]' : 'bg-[#7C3AED]/45'
              }`}
            >
              {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Post'}
            </button>
          </div>

          {/* Writing area */}
          <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-4 flex gap-3">
            <img
              src={profile?.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(profile?.full_name || 'User')}&background=7C3AED&color=fff`}
              alt=""
              className="w-10 h-10 rounded-full object-cover shrink-0 mt-1"
            />
            <div className="flex-1 min-w-0 flex flex-col">
              <div className="flex items-center gap-1 text-[13px] text-[#536471] dark:text-[#71767b] pt-1">
                <Flame className={`w-3.5 h-3.5 ${streak > 0 ? 'text-orange-500' : ''}`} />
                <span>{streakLine}</span>
              </div>

              <RichTextEditor
                value={content}
                onChange={onEditorChange}
                onKeyDown={handleKeyDown}
                onPasteImage={handlePasteImage}
                placeholder="What did you work on today?"
                className={`w-full text-[19px] leading-[1.4] bg-transparent mobile-rich-editor text-[#0f1419] dark:text-[#e7e9ea] border-none px-0 py-2 focus-visible:ring-0 ${imageFile || attachedSnippet ? 'min-h-[44px]' : 'min-h-[120px]'}`}
                placeholderClassName="text-[19px] text-[#536471] dark:text-[#71767b] px-0 py-2"
              />

              {/* Starters when the box is empty */}
              {!plainText.trim() && !imageFile && !attachedSnippet && (
                <div className="flex flex-wrap gap-2 mt-1">
                  {PROMPTS.map(p => (
                    <button
                      key={p}
                      type="button"
                      onPointerDown={keepFocus}
                      onClick={() => insertAtCaret(p)}
                      className="h-8 px-3 rounded-full border border-[#cfd9de] dark:border-[#333639] text-[14px] font-medium text-[#0f1419] dark:text-[#e7e9ea] active:bg-black/5 dark:active:bg-white/10"
                    >
                      {p.trim()}…
                    </button>
                  ))}
                </div>
              )}

              {attachedSnippet && (
                <div className="mt-3 rounded-2xl border border-[#cfd9de] dark:border-[#333639] px-3 py-2.5 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#0f1419] dark:bg-[#16181c] text-white flex items-center justify-center shrink-0">
                    <Code2 className="w-[18px] h-[18px]" />
                  </div>
                  <button type="button" onClick={() => setIsCodeModalOpen(true)} className="min-w-0 flex-1 text-left">
                    <div className="text-[15px] font-semibold text-[#0f1419] dark:text-[#e7e9ea] truncate">
                      {attachedSnippet.title || `${LANGUAGE_LABELS[attachedSnippet.language] || attachedSnippet.language} snippet`}
                    </div>
                    <div className="text-[13px] text-[#536471] dark:text-[#71767b]">
                      {LANGUAGE_LABELS[attachedSnippet.language] || attachedSnippet.language} · {attachedSnippet.code.split('\n').length} lines · tap to edit
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAttachedSnippet(null)}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-[#536471] active:bg-black/5 dark:active:bg-white/10"
                    aria-label="Remove code snippet"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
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
                    src={u.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(u.full_name || u.username || 'U')}&background=7C3AED&color=fff`}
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

          {/* Toolbar: sits on the keyboard because the sheet follows the visible viewport */}
          <div className="flex items-center justify-between pl-2 pr-4 h-[50px] border-t border-[#eff3f4] dark:border-[#2f3336] bg-white dark:bg-black shrink-0 pb-[env(safe-area-inset-bottom,0px)] box-content">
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
              <button type="button" onPointerDown={keepFocus} onClick={() => setShowEmojis(v => !v)} className={tool(showEmojis)} aria-label="Emoji" aria-expanded={showEmojis}>
                <Smile className="w-5 h-5" strokeWidth={2} />
              </button>
              <button type="button" onPointerDown={keepFocus} onClick={startMention} className={tool(mentionQuery !== null)} aria-label="Mention someone">
                <AtSign className="w-5 h-5" strokeWidth={2} />
              </button>
              <button type="button" onPointerDown={keepFocus} onClick={toggleBold} className={tool(false)} aria-label="Bold">
                <Bold className="w-5 h-5" strokeWidth={2.4} />
              </button>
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
                    className={`transition-[stroke-dasharray] duration-150 ${overLimit ? 'stroke-[#f4212e]' : remaining <= 40 ? 'stroke-[#ffd400]' : 'stroke-[#7C3AED]'}`}
                  />
                </svg>
              </div>
            )}
          </div>
        </div>
      )}

      <CodeSnippetModal
        open={isCodeModalOpen}
        onOpenChange={setIsCodeModalOpen}
        initialData={attachedSnippet}
        onSaveSnippet={(snippet) => setAttachedSnippet(snippet)}
      />
    </>
  )
}
