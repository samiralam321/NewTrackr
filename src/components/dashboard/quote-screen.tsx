'use client'

import { uploadFile } from "@/lib/upload"
import { moderationMessage } from "@/lib/moderation"
import { checkPhoto, startPhotoCheck } from "@/lib/photo-check"
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useRouter } from 'next/navigation'
import { AtSign, Image as ImageIcon, Repeat2, Smile, X } from 'lucide-react'
import { EmbeddedQuoteCard } from '@/components/dashboard/embedded-quote-card'
import { createClient } from '@/lib/supabase/client'
import type { Post, Profile } from '@/lib/supabase/types'
import { announceRepostChange, openQuote, setRepost } from '@/lib/reposts'
import { showToast } from '@/lib/toast'
import { shrinkImage } from '@/lib/shrink-image'
import { stillAvatar } from '@/lib/still-avatar'
import { useBackToClose } from '@/lib/overlay-history'
import { layoutWidth, pageZoom } from '@/lib/layout-width'
import { extractHashtags } from '@/lib/explore/trending'
import { getUserHandle } from '@/lib/utils/user'
import { notifyMentions } from '@/lib/utils/mentions'
import { getStreakSnapshot, updateUserStreakAndBadge } from '@/lib/utils/streak'

const LIMIT = 500
const EMOJIS = ['🔥', '💯', '👏', '😂', '❤️', '🙌', '💡', '🚀', '🎯', '🧠', '👀', '🤝', '📚', '💻', '🏆', '😅', '🤔', '✨', '💪', '🎉']
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
const KEYBOARD_KEY = 'trackr_keyboard' // measured by the post screen as well (mobile-post-drawer.tsx)
const draftKey = (id: string) => `trackr_quote_draft:${id}`

type Person = Pick<Profile, 'id' | 'full_name' | 'avatar_url' | 'college'> & { username: string | null }

// Posts are shown as rich text: typed "<" and "&" have to stay what they are
const toContent = (text: string) => text.replace(/&(?=[a-z#])/gi, '&amp;').replace(/</g, '&lt;')

/**
 * Write a quote. Mounted once in the app layout and always in the page, so a tap only slides it in and the
 * keyboard opens in the same tap. Full screen on phones, a dialog on desktop. Open it with openQuote(post).
 */
export function QuoteScreen({ profile }: { profile: Pick<Profile, 'id' | 'full_name' | 'avatar_url'> | null }) {
  const router = useRouter()
  const [supabase] = useState(createClient)
  const [post, setPost] = useState<Post | null>(null)
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [image, setImage] = useState<File | null>(null)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [emojis, setEmojis] = useState(false)
  const [mention, setMention] = useState<string | null>(null)
  const [people, setPeople] = useState<Person[]>([])
  const areaRef = useRef<HTMLDivElement>(null)
  const boxRef = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const place = useCallback((top: number, height: number | null) => {
    const el = areaRef.current
    if (!el) return
    el.style.top = height ? `${top}px` : ''
    el.style.height = height ? `${height}px` : ''
  }, [])

  // Same tap: the screen moves and the keyboard comes up
  useEffect(() => {
    const onQuote = (e: Event) => {
      const target = (e as CustomEvent<Post>).detail
      let draft = ''
      try { draft = localStorage.getItem(draftKey(target.id)) || '' } catch {}
      flushSync(() => {
        setPost(target); setText(draft); setImage(null); setError(null); setEmojis(false); setMention(null); setOpen(true)
      })
      place(0, null)
      if (layoutWidth() < 768 && window.innerHeight > window.innerWidth) {
        let keyboard = 0
        try { keyboard = Number(localStorage.getItem(KEYBOARD_KEY)) || 0 } catch {}
        const visible = window.innerHeight / pageZoom() - keyboard
        if (keyboard && visible > 200) place(0, Math.round(visible))
      }
      const box = boxRef.current
      box?.focus({ preventScroll: true })
      box?.setSelectionRange(draft.length, draft.length)
    }
    window.addEventListener('trackr:quote', onQuote)
    return () => window.removeEventListener('trackr:quote', onQuote)
  }, [place])

  // Phones: fit the part of the screen the keyboard leaves free
  useEffect(() => {
    const vv = window.visualViewport
    if (!open || !vv || layoutWidth() >= 768) return
    const fit = () => {
      const z = pageZoom()
      place(Math.round(vv.offsetTop / z), Math.round(vv.height / z))
      const keyboard = Math.round((window.innerHeight - vv.height) / z)
      if (keyboard > 150 && vv.scale === 1) try { localStorage.setItem(KEYBOARD_KEY, String(keyboard)) } catch {}
    }
    const late = setTimeout(fit, 900)
    vv.addEventListener('resize', fit)
    vv.addEventListener('scroll', fit)
    return () => { clearTimeout(late); vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit) }
  }, [open, place])

  useLayoutEffect(() => {
    const box = boxRef.current
    if (!box || !open) return
    box.style.height = 'auto'
    box.style.height = `${box.scrollHeight}px`
  }, [text, open])

  // Kept per post while you write, so leaving with Back loses nothing. The cross clears it (`discard`)
  useEffect(() => {
    if (!open || !post) return
    const t = setTimeout(() => {
      try {
        if (text.trim()) localStorage.setItem(draftKey(post.id), text)
        else localStorage.removeItem(draftKey(post.id))
      } catch {}
    }, 300)
    return () => clearTimeout(t)
  }, [text, open, post])

  const preview = useMemo(() => (image ? URL.createObjectURL(image) : null), [image])
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  const close = useCallback(() => {
    if (sending) return
    boxRef.current?.blur()
    setOpen(false)
  }, [sending])
  useBackToClose(open, close)
  // The cross means "I don't want this": the next quote starts empty. A wrong tap can be taken back
  const discard = () => {
    if (sending || !post) return
    const was = { post, text, image }
    close()
    try { localStorage.removeItem(draftKey(post.id)) } catch {}
    if (!text.trim() && !image) return
    showToast({ text: 'Quote cleared', tone: 'plain', action: { label: 'Undo', onClick: () => {
      try { localStorage.setItem(draftKey(was.post.id), was.text) } catch {}
      openQuote(was.post)
      setImage(was.image)
    } } })
  }
  useEffect(() => {
    if (!open) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [open, close])

  // ---- @mentions ----
  useEffect(() => {
    if (mention === null) return
    let live = true
    const t = setTimeout(async () => {
      let q = supabase.from('profiles').select('id, full_name, username, avatar_url, college').limit(5)
      q = mention ? q.or(`username.ilike.%${mention}%,full_name.ilike.%${mention}%`) : q.order('consistency_score', { ascending: false })
      const { data } = await q
      if (live) setPeople(((data || []) as Person[]).filter(p => p.id !== profile?.id && (p.username || p.full_name)))
    }, 220)
    return () => { live = false; clearTimeout(t) }
  }, [mention, supabase, profile?.id])

  const onType = (value: string, caret: number) => {
    setText(value)
    setError(null)
    setMention(value.slice(0, caret).match(/(?:^|[\s(])@([a-zA-Z0-9_]{0,20})$/)?.[1] ?? null)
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

  const pickImage = (file?: File | null) => {
    if (!file) return
    if (!IMAGE_TYPES.includes(file.type)) return setError("That file type isn't supported. Use a JPG, PNG, WebP or GIF.")
    if (file.size > 10 * 1024 * 1024) return setError('That image is over 10 MB. Pick a smaller one.')
    setError(null)
    setImage(file)
    void startPhotoCheck(file)
  }

  const left = LIMIT - text.length
  const empty = !text.trim() && !image
  // Nothing written: the button simply reposts, so opening Quote is never a dead end
  const asRepost = empty && !!post && !post.user_has_reposted
  const canSend = !sending && left >= 0 && (!empty || asRepost)

  const send = async () => {
    if (!post || !canSend) return
    if (asRepost) {
      if (!profile) return
      setOpen(false)
      boxRef.current?.blur()
      setRepost(post, profile.id, true)
      return
    }
    setSending(true)
    setError(null)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const user = session?.user ?? (await supabase.auth.getUser()).data.user
      if (!user) throw new Error('Not signed in')
      const streakBefore = getStreakSnapshot(supabase, user.id).catch(() => null)

      let imageUrl: string | null = null
      if (image) {
        await checkPhoto(image)
        imageUrl = await uploadFile(supabase, 'post_images', user.id, await shrinkImage(image))
      }

      const body = text.trim()
      const before = await streakBefore
      const { data: saved, error: saveError } = await supabase
        .from('posts')
        .insert({ user_id: user.id, content: toContent(body), tags: [`quote:${post.id}`, ...extractHashtags(body)], type: null, image_url: imageUrl })
        .select('*, profiles!posts_user_id_fkey(id, full_name, username, avatar_url, bio, college, consistency_score, last_post_date, streak)')
        .single()
      if (saveError) throw saveError

      window.dispatchEvent(new CustomEvent('post-created', {
        detail: {
          ...saved, feed_item_id: saved.id, quoted_post: post, quoted_post_id: post.id,
          likes_count: 0, comments_count: 0, bookmarks_count: 0, reposts_count: 0, quotes_count: 0,
          user_has_liked: false, user_has_bookmarked: false, user_has_reposted: false,
        },
      }))
      announceRepostChange({ postId: post.id, uid: user.id, quotes: 1 })
      try { localStorage.removeItem(draftKey(post.id)) } catch {}
      boxRef.current?.blur()
      setOpen(false)
      showToast({ text: 'Quote posted', action: { label: 'View', href: `/post/${saved.id}` } })

      // Saved and on screen: the rest catches up behind the scenes
      void (async () => {
        if (post.user_id !== user.id) {
          const row = { user_id: post.user_id, actor_id: user.id, post_id: saved.id, is_read: false }
          const { error: refused } = await supabase.from('notifications').insert({ ...row, type: 'quote' })
          if (refused) await supabase.from('notifications').insert({ ...row, type: 'mention' })
        }
        await notifyMentions(supabase, { text: body, actorId: user.id, postId: saved.id })
        const streak = await updateUserStreakAndBadge(supabase, user.id, before)
        if (streak) {
          window.dispatchEvent(new CustomEvent('profile-updated', {
            detail: { consistency_score: streak.streak, badge_level: streak.badgeLevel, last_post_date: new Date().toISOString().split('T')[0] },
          }))
        }
        router.refresh()
      })().catch(err => console.warn('After quote:', err))
    } catch (err) {
      console.error('Could not post quote:', err)
      setError(navigator.onLine === false
        ? "You're offline. Your quote is saved here; try again when you're connected."
        : moderationMessage(err) || "Couldn't post that. Your text is saved; tap Post to try again.")
    } finally {
      setSending(false)
    }
  }

  // Toolbar taps must not take the focus, or the phone keyboard drops
  const keepFocus = (e: React.PointerEvent | React.MouseEvent) => e.preventDefault()
  const tool = (active: boolean) => `w-11 h-11 md:w-9 md:h-9 rounded-full flex items-center justify-center text-violet-600 dark:text-violet-400 cursor-pointer hover:bg-violet-600/10 active:bg-violet-600/15 transition-colors ${active ? 'bg-violet-600/10' : ''}`
  const state = open ? 'open' : 'closed'
  const myAvatar = stillAvatar(profile?.avatar_url) || `https://ui-avatars.com/api/?name=${encodeURIComponent(profile?.full_name || 'You')}&background=7C3AED&color=fff`

  return (
    <>
      <div className="composer-scrim fixed inset-0 z-[10000] bg-black/40 dark:bg-[#5b7083]/40" data-state={state} aria-hidden="true" onClick={close} />
      <div
        role={open ? 'dialog' : undefined}
        aria-modal={open ? 'true' : undefined}
        aria-label={open ? 'Quote post' : undefined}
        data-state={state}
        className="composer quote-screen fixed inset-0 z-[10000] bg-white dark:bg-black md:inset-auto md:top-[6vh] md:left-1/2 md:w-[600px] md:rounded-2xl md:shadow-2xl"
      >
        <div ref={areaRef} className="absolute inset-x-0 top-0 h-full md:relative md:h-auto md:max-h-[86vh] flex flex-col">
          <div className="relative flex items-center justify-between pl-2 pr-4 h-14 shrink-0">
            <button type="button" onClick={discard} aria-label="Close and clear" className="w-11 h-11 md:w-9 md:h-9 rounded-full flex items-center justify-center text-[#0f1419] dark:text-[#e7e9ea] cursor-pointer hover:bg-black/5 dark:hover:bg-white/10 transition-colors">
              <X className="w-[22px] h-[22px]" />
            </button>
            <button
              type="button"
              onPointerDown={keepFocus}
              onClick={send}
              disabled={!canSend}
              className={`h-9 min-w-[76px] px-5 rounded-full text-[15px] font-bold text-white flex items-center justify-center gap-1.5 transition-[background-color,transform] duration-150 active:scale-95 ${canSend ? 'cursor-pointer' : ''} ${
                asRepost ? 'bg-[#00a36c]' : canSend || sending ? 'bg-violet-600 hover:bg-violet-700' : 'bg-violet-600/40'
              }`}
            >
              {sending ? 'Posting…' : asRepost ? <><Repeat2 className="w-4 h-4" strokeWidth={2.6} /> Repost</> : 'Post'}
            </button>
            {sending && <div className="absolute inset-x-0 bottom-0 h-[2px] overflow-hidden" aria-hidden="true"><div className="composer-sending h-full w-full" /></div>}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 pb-4" onClick={e => { if (e.target === e.currentTarget) boxRef.current?.focus() }}>
            <div className="flex gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element -- avatars come from several hosts */}
              <img src={myAvatar} alt="" className="w-10 h-10 rounded-full object-cover shrink-0 mt-1" />
              <div className="flex-1 min-w-0">
                <textarea
                  ref={boxRef}
                  value={text}
                  rows={1}
                  onChange={e => onType(e.target.value, e.target.selectionStart)}
                  onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void send() } }}
                  onPaste={e => {
                    const file = [...e.clipboardData.files].find(f => f.type.startsWith('image/'))
                    if (file) { e.preventDefault(); pickImage(file) }
                  }}
                  placeholder="Add a comment"
                  aria-label="Your comment"
                  className="quote-input block w-full min-h-[52px] pt-2.5 pb-2 text-[19px] leading-[1.4] bg-transparent border-none outline-none resize-none overflow-hidden caret-violet-600 text-[#0f1419] dark:text-[#e7e9ea] placeholder:text-[#536471] dark:placeholder:text-[#71767b]"
                />
                {preview && (
                  <div className="relative mt-1 mb-3 rounded-2xl overflow-hidden border border-[#cfd9de] dark:border-[#2f3336]">
                    {/* eslint-disable-next-line @next/next/no-img-element -- local preview */}
                    <img src={preview} alt="Your picture" className="block w-full max-h-[300px] object-cover" />
                    <button type="button" onPointerDown={keepFocus} onClick={() => setImage(null)} aria-label="Remove picture" className="absolute top-2 right-2 w-9 h-9 rounded-full bg-[#0f1419]/75 text-white flex items-center justify-center cursor-pointer active:scale-90">
                      <X className="w-[18px] h-[18px]" />
                    </button>
                  </div>
                )}
                {error && <p role="alert" className="mb-2 text-[14px] text-[#f4212e]">{error}</p>}
                {post && <EmbeddedQuoteCard quotedPost={post} interactive={false} besidePicture={!!preview} />}
              </div>
            </div>
          </div>

          {mention !== null && people.length > 0 && (
            <div role="listbox" aria-label="People to mention" className="shrink-0 max-h-[220px] overflow-y-auto overscroll-contain border-t border-[#eff3f4] dark:border-[#2f3336]">
              {people.map(p => {
                const handle = (p.username || getUserHandle(p)).replace(/^@/, '')
                return (
                  <button key={p.id} type="button" role="option" aria-selected={false} onPointerDown={keepFocus} onMouseDown={keepFocus} onClick={() => insert(`@${handle} `, mention.length + 1)} className="w-full flex items-center gap-3 px-4 py-2 text-left cursor-pointer hover:bg-black/[0.03] dark:hover:bg-white/[0.05]">
                    {/* eslint-disable-next-line @next/next/no-img-element -- avatars come from several hosts */}
                    <img src={stillAvatar(p.avatar_url) || `https://ui-avatars.com/api/?name=${encodeURIComponent(p.full_name || handle)}&background=7C3AED&color=fff`} alt="" className="w-9 h-9 rounded-full object-cover shrink-0" />
                    <span className="min-w-0">
                      <span className="block text-[15px] leading-5 font-bold text-[#0f1419] dark:text-[#e7e9ea] truncate">{p.full_name || handle}</span>
                      <span className="block text-[13px] leading-4 text-[#536471] dark:text-[#71767b] truncate">@{handle}{p.college ? ` · ${p.college}` : ''}</span>
                    </span>
                  </button>
                )
              })}
            </div>
          )}

          {emojis && (
            <div className="shrink-0 border-t border-[#eff3f4] dark:border-[#2f3336] px-2 py-2 grid grid-cols-10 gap-0.5">
              {EMOJIS.map(e => (
                <button key={e} type="button" onPointerDown={keepFocus} onMouseDown={keepFocus} onClick={() => insert(e)} className="h-10 text-[22px] rounded-lg cursor-pointer hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center">{e}</button>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between pl-1.5 pr-4 h-[52px] box-content pb-[env(safe-area-inset-bottom,0px)] border-t border-[#eff3f4] dark:border-[#2f3336] shrink-0">
            <div className="flex items-center">
              <input ref={fileRef} type="file" accept={IMAGE_TYPES.join(',')} className="hidden" onChange={e => { pickImage(e.target.files?.[0]); e.target.value = '' }} />
              <button type="button" onPointerDown={keepFocus} onMouseDown={keepFocus} onClick={() => fileRef.current?.click()} className={tool(!!image)} aria-label="Add photo"><ImageIcon className="w-5 h-5" /></button>
              <button type="button" onPointerDown={keepFocus} onMouseDown={keepFocus} onClick={() => setEmojis(v => !v)} className={tool(emojis)} aria-label="Emoji" aria-expanded={emojis}><Smile className="w-5 h-5" /></button>
              <button
                type="button"
                onPointerDown={keepFocus}
                onMouseDown={keepFocus}
                onClick={() => insert(/\S$/.test(text.slice(0, boxRef.current?.selectionStart ?? 0)) ? ' @' : '@')}
                className={tool(mention !== null)}
                aria-label="Mention someone"
              ><AtSign className="w-5 h-5" /></button>
            </div>
            {text.length > 0 && (
              <div className="flex items-center gap-2" aria-live="polite">
                {left <= 40 && <span className={`text-[13px] tabular-nums ${left < 0 ? 'text-[#f4212e]' : 'text-[#536471] dark:text-[#71767b]'}`}>{left}</span>}
                <svg className="w-[22px] h-[22px] -rotate-90" viewBox="0 0 36 36" aria-hidden="true">
                  <circle cx="18" cy="18" r="15.9155" fill="none" strokeWidth="3" className="stroke-[#eff3f4] dark:stroke-[#2f3336]" />
                  <circle cx="18" cy="18" r="15.9155" fill="none" strokeWidth="3" strokeLinecap="round" strokeDasharray={`${Math.min(100, (text.length / LIMIT) * 100)} 100`} className={left < 0 ? 'stroke-[#f4212e]' : left <= 40 ? 'stroke-[#ffd400]' : 'stroke-violet-600'} />
                </svg>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
