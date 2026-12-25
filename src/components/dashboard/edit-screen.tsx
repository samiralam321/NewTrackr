'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { AtSign, Bold, Code2, Smile, X } from "lucide-react"
import { CodeSnippetModal, type CodeSnippetData } from "@/components/dashboard/code-snippet-modal"
import { EmbeddedQuoteCard } from "@/components/dashboard/embedded-quote-card"
import type { CarbonTheme } from "@/components/ui/carbon-code-block"
import { SnippetAttachment } from "@/components/ui/carbon-code-block"
import { RichTextEditor } from "@/components/ui/rich-text-editor"
import { layoutWidth, pageZoom } from "@/lib/layout-width"
import { useBackToClose } from "@/lib/overlay-history"
import { openEditPost, savePostEdit, type EditRequest } from "@/lib/post-actions"
import { stillAvatar } from "@/lib/still-avatar"
import { createClient } from "@/lib/supabase/client"
import type { Post, Profile } from "@/lib/supabase/types"
import { showToast } from "@/lib/toast"
import { getUserHandle } from "@/lib/utils/user"

const LIMIT = 500
const EMOJIS = ["🔥", "💯", "👏", "😂", "❤️", "🙌", "💡", "🚀", "🎯", "🧠", "👀", "🤝", "📚", "💻", "🏆", "😅", "🤔", "✨", "💪", "🎉"]
const KEYBOARD_KEY = "trackr_keyboard" // measured by the post screen as well (mobile-post-drawer.tsx)
type Person = Pick<Profile, "id" | "full_name" | "avatar_url" | "college"> & { username: string | null }

// ```language:theme:title, as the post screens write it. Code is shown as a card and never goes through the text box,
// where things like #include <iostream> would be read as HTML.
const FENCE = /```([a-zA-Z0-9_#+-]+)?(?::([a-zA-Z0-9_-]+))?(?::([^\n\r]+))?[\r\n]+([\s\S]*?)```/g
function split(content: string): { text: string; snippets: CodeSnippetData[] } {
  const snippets: CodeSnippetData[] = []
  const text = content.replace(FENCE, (_, language, theme, title, code: string) => {
    snippets.push({ language: language || "cpp", theme: (theme || "trackr") as CarbonTheme, title: title || undefined, code: code.replace(/\s+$/, "") })
    return ""
  })
  return { text: snippets.length ? text.trim() : text, snippets }
}
const fence = (s: CodeSnippetData) => `\`\`\`${s.language}:${s.theme}${s.title ? `:${s.title}` : ""}\n${s.code}\n\`\`\``

const toPlain = (html: string) => {
  if (typeof window === "undefined") return ""
  const doc = new DOMParser().parseFromString(html.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(div|p)>/gi, "\n"), "text/html")
  return (doc.body.textContent || "").replace(/\n+$/, "")
}

/**
 * Edit a post. Mounted once in the app layout and always in the page, so a tap only slides it in and the keyboard
 * opens in the same tap. Full screen on phones, a dialog on desktop. Open it with openEditPost(post).
 */
export function EditScreen({ profile }: { profile: Pick<Profile, "id" | "full_name" | "avatar_url"> | null }) {
  const [supabase] = useState(createClient)
  const [post, setPost] = useState<Post | null>(null)
  const [open, setOpen] = useState(false)
  const [html, setHtml] = useState("")
  const [snippets, setSnippets] = useState<CodeSnippetData[]>([])
  const [image, setImage] = useState<string | null>(null)
  const [code, setCode] = useState<number | null>(null) // which snippet is open in the code editor
  const [emojis, setEmojis] = useState(false)
  const [mention, setMention] = useState<string | null>(null)
  const [people, setPeople] = useState<Person[]>([])
  const areaRef = useRef<HTMLDivElement>(null)

  const editor = () => areaRef.current?.querySelector<HTMLElement>("[contenteditable]") ?? null

  const place = useCallback((top: number, height: number | null) => {
    const el = areaRef.current
    if (!el) return
    el.style.top = height ? `${top}px` : ""
    el.style.height = height ? `${height}px` : ""
  }, [])

  const caretToEnd = useCallback(() => {
    const box = areaRef.current?.querySelector<HTMLElement>("[contenteditable]")
    if (!box) return
    box.focus({ preventScroll: true })
    const r = document.createRange()
    r.selectNodeContents(box)
    r.collapse(false)
    const sel = window.getSelection()
    sel?.removeAllRanges()
    sel?.addRange(r)
  }, [])

  // Same tap: the screen moves and the keyboard comes up
  useEffect(() => {
    const onEdit = (e: Event) => {
      const { post: p, draft } = (e as CustomEvent<EditRequest>).detail
      const parts = split(draft?.content ?? p.content)
      flushSync(() => {
        setPost(p); setHtml(parts.text); setSnippets(parts.snippets); setImage(draft ? draft.image_url : p.image_url)
        setCode(null); setEmojis(false); setMention(null); setOpen(true)
      })
      place(0, null)
      if (layoutWidth() < 768 && window.innerHeight > window.innerWidth) {
        let keyboard = 0
        try { keyboard = Number(localStorage.getItem(KEYBOARD_KEY)) || 0 } catch {}
        const visible = window.innerHeight / pageZoom() - keyboard
        if (keyboard && visible > 200) place(0, Math.round(visible))
      }
      caretToEnd()
    }
    window.addEventListener("trackr:edit-post", onEdit)
    return () => window.removeEventListener("trackr:edit-post", onEdit)
  }, [place, caretToEnd])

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
    vv.addEventListener("resize", fit)
    vv.addEventListener("scroll", fit)
    return () => { clearTimeout(late); vv.removeEventListener("resize", fit); vv.removeEventListener("scroll", fit) }
  }, [open, place])

  const plain = useMemo(() => toPlain(html), [html])
  const content = useMemo(() => [plain.trim() ? (snippets.length ? html.trim() : html) : "", ...snippets.map(fence)].filter(Boolean).join("\n\n"), [html, plain, snippets])
  const original = useMemo(() => {
    if (!post) return { content: "", length: 0 }
    const parts = split(post.content)
    const text = toPlain(parts.text)
    return { content: [text.trim() ? parts.text : "", ...parts.snippets.map(fence)].filter(Boolean).join("\n\n"), length: text.length }
  }, [post])

  const changed = !!post && (content !== original.content || image !== post.image_url)
  const left = Math.max(LIMIT, original.length) - plain.length // a long older post can still be corrected
  const canSave = changed && left >= 0 && !!(content || image || post?.quoted_post_id)

  const hide = useCallback(() => {
    areaRef.current?.querySelector<HTMLElement>("[contenteditable]")?.blur()
    setOpen(false)
    setMention(null)
  }, [])
  const close = useCallback(() => {
    hide()
    if (post && changed) showToast({ text: "Edit not saved", tone: "plain", action: { label: "Keep editing", onClick: () => openEditPost(post, { content, image_url: image }) } })
  }, [hide, post, changed, content, image])
  const save = () => {
    if (!post || !canSave) return
    hide()
    void savePostEdit(post, { content, image_url: image })
  }

  useBackToClose(open && code === null, close)
  useBackToClose(code !== null, () => setCode(null))
  useEffect(() => {
    if (!open || code !== null) return
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") close() }
    window.addEventListener("keydown", key)
    return () => window.removeEventListener("keydown", key)
  }, [open, code, close])

  // ---- Writing ----

  const detectMention = () => {
    const sel = window.getSelection()
    const node = sel?.anchorNode
    if (!sel || !node || node.nodeType !== Node.TEXT_NODE || !editor()?.contains(node)) return setMention(null)
    setMention((node.textContent || "").slice(0, sel.anchorOffset).match(/(?:^|[\s\u00a0(])@([a-zA-Z0-9_]{0,20})$/)?.[1] ?? null)
  }
  const onChange = (value: string) => { setHtml(value); requestAnimationFrame(detectMention) }

  const insert = (value: string) => {
    if (!editor()?.contains(window.getSelection()?.anchorNode ?? null)) caretToEnd()
    document.execCommand("insertText", false, value)
  }
  const bold = () => {
    if (!editor()?.contains(window.getSelection()?.anchorNode ?? null)) caretToEnd()
    document.execCommand("bold", false)
    const box = editor()
    if (box) setHtml(box.innerHTML)
  }
  const at = () => {
    const sel = window.getSelection()
    const node = sel?.anchorNode
    const before = node?.nodeType === Node.TEXT_NODE ? (node.textContent || "").slice(0, sel!.anchorOffset).slice(-1) : ""
    insert(before && !/\s|\u00a0/.test(before) ? " @" : "@")
  }
  const pick = (handle: string) => {
    const sel = window.getSelection()
    const node = sel?.anchorNode
    if (sel && node?.nodeType === Node.TEXT_NODE) {
      const end = sel.anchorOffset
      const start = (node.textContent || "").slice(0, end).lastIndexOf("@")
      if (start >= 0) {
        const r = document.createRange()
        r.setStart(node, start)
        r.setEnd(node, end)
        sel.removeAllRanges()
        sel.addRange(r)
      }
    }
    insert(`@${handle}\u00a0`)
    setMention(null)
  }

  useEffect(() => {
    if (mention === null) return
    let live = true
    const t = setTimeout(async () => {
      let q = supabase.from("profiles").select("id, full_name, username, avatar_url, college").limit(5)
      q = mention ? q.or(`username.ilike.%${mention}%,full_name.ilike.%${mention}%`) : q.order("consistency_score", { ascending: false })
      const { data } = await q
      if (live) setPeople(((data || []) as Person[]).filter(p => p.id !== profile?.id && (p.username || p.full_name)))
    }, 120)
    return () => { live = false; clearTimeout(t) }
  }, [mention, supabase, profile?.id])

  // Toolbar taps must not take the focus, or the phone keyboard drops
  const keepFocus = (e: React.PointerEvent | React.MouseEvent) => e.preventDefault()
  const tool = (active: boolean) => `w-11 h-11 md:w-9 md:h-9 rounded-full grid place-items-center text-violet-600 dark:text-violet-400 cursor-pointer hover:bg-violet-600/10 active:bg-violet-600/15 transition-colors ${active ? "bg-violet-600/10" : ""}`
  const state = open ? "open" : "closed"
  const avatar = stillAvatar(profile?.avatar_url) || `https://ui-avatars.com/api/?name=${encodeURIComponent(profile?.full_name || "You")}&background=7C3AED&color=fff`

  return (
    <>
      <div className="composer-scrim fixed inset-0 z-[10000] bg-black/40 dark:bg-[#5b7083]/40" data-state={state} aria-hidden="true" onClick={close} />
      <div
        role={open ? "dialog" : undefined}
        aria-modal={open ? "true" : undefined}
        aria-label={open ? "Edit post" : undefined}
        inert={!open}
        data-state={state}
        className="composer quote-screen edit-screen fixed inset-0 z-[10000] bg-white dark:bg-black md:inset-auto md:top-[6vh] md:left-1/2 md:w-[600px] md:rounded-2xl md:overflow-hidden md:shadow-2xl"
      >
        <div ref={areaRef} className="absolute inset-x-0 top-0 h-full md:relative md:h-auto md:max-h-[86vh] flex flex-col">
          <header className="shrink-0 h-14 flex items-center pl-1.5 pr-4">
            <button type="button" onClick={close} aria-label="Close" className="w-11 h-11 rounded-full grid place-items-center text-[#0f1419] dark:text-[#e7e9ea] cursor-pointer hover:bg-black/5 dark:hover:bg-white/10 transition-colors">
              <X className="w-[22px] h-[22px]" />
            </button>
            <h2 className="ml-2 text-[18px] font-extrabold text-[#0f1419] dark:text-[#e7e9ea]">Edit post</h2>
            <button type="button" onPointerDown={keepFocus} onClick={save} disabled={!canSave} className={`ml-auto h-9 min-w-[76px] px-5 rounded-full text-[15px] font-bold text-white transition-[background-color,transform] duration-150 ${canSave ? "bg-violet-600 hover:bg-violet-700 active:scale-95 cursor-pointer" : "bg-violet-600/40"}`}>Save</button>
          </header>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 pb-4 flex gap-3" onClick={e => { if (e.target === e.currentTarget) caretToEnd() }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- avatars come from several hosts */}
            <img src={avatar} alt="" className="w-10 h-10 rounded-full object-cover shrink-0 mt-1" />
            <div className="flex-1 min-w-0">
              <RichTextEditor
                value={html}
                onChange={onChange}
                onKeyDown={e => {
                  if (!e.ctrlKey && !e.metaKey) return
                  if (e.key === "Enter") { e.preventDefault(); save() }
                  if (e.key.toLowerCase() === "b") { e.preventDefault(); bold() }
                }}
                placeholder="Say something"
                className={`pt-2.5 pb-2 text-[18px] leading-[1.42] caret-violet-600 ${snippets.length || image || post?.quoted_post_id ? "min-h-[52px]" : "min-h-[110px]"}`}
              />
              {snippets.map((s, i) => (
                <SnippetAttachment key={i} snippet={s} onEdit={() => setCode(i)} onRemove={() => setSnippets(list => list.filter((_, n) => n !== i))} className="mt-2" />
              ))}
              {image && (
                <div className="relative mt-2 w-fit max-w-full rounded-2xl overflow-hidden border border-[#cfd9de] dark:border-[#2f3336]">
                  {/* eslint-disable-next-line @next/next/no-img-element -- user upload */}
                  <img src={image} alt="Post attachment" className="block max-w-full max-h-[240px] object-contain" />
                  <button type="button" onPointerDown={keepFocus} onClick={() => setImage(null)} aria-label="Remove picture" className="absolute top-2 right-2 w-9 h-9 rounded-full bg-[#0f1419]/75 text-white grid place-items-center cursor-pointer active:scale-90 transition-transform">
                    <X className="w-[18px] h-[18px]" />
                  </button>
                </div>
              )}
              {post && (post.quoted_post || post.quoted_post_id) && <EmbeddedQuoteCard quotedPost={post.quoted_post} quotedPostId={post.quoted_post_id} interactive={false} besidePicture={!!image} />}
            </div>
          </div>

          {mention !== null && people.length > 0 && (
            <div role="listbox" aria-label="People to mention" className="shrink-0 max-h-[200px] overflow-y-auto overscroll-contain border-t border-[#eff3f4] dark:border-[#2f3336]">
              {people.map(p => {
                const handle = (p.username || getUserHandle(p)).replace(/^@/, "")
                return (
                  <button key={p.id} type="button" role="option" aria-selected={false} onPointerDown={keepFocus} onMouseDown={keepFocus} onClick={() => pick(handle)} className="w-full flex items-center gap-3 px-4 py-2 text-left cursor-pointer hover:bg-black/[0.03] dark:hover:bg-white/[0.05]">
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

          {emojis && (
            <div className="shrink-0 border-t border-[#eff3f4] dark:border-[#2f3336] px-2 py-1.5 grid grid-cols-10 gap-0.5">
              {EMOJIS.map(e => (
                <button key={e} type="button" onPointerDown={keepFocus} onMouseDown={keepFocus} onClick={() => insert(e)} className="h-10 text-[22px] rounded-lg cursor-pointer hover:bg-black/5 dark:hover:bg-white/10 grid place-items-center">{e}</button>
              ))}
            </div>
          )}

          <div className="shrink-0 flex items-center pl-1.5 pr-4 h-[52px] box-content pb-[env(safe-area-inset-bottom,0px)] border-t border-[#eff3f4] dark:border-[#2f3336]">
            <button type="button" onPointerDown={keepFocus} onMouseDown={keepFocus} onClick={() => setCode(snippets.length ? 0 : -1)} className={tool(snippets.length > 0)} aria-label={snippets.length ? "Edit code snippet" : "Add code snippet"}><Code2 className="w-5 h-5" /></button>
            <button type="button" onPointerDown={keepFocus} onMouseDown={keepFocus} onClick={() => setEmojis(v => !v)} className={tool(emojis)} aria-label="Emoji" aria-expanded={emojis}><Smile className="w-5 h-5" /></button>
            <button type="button" onPointerDown={keepFocus} onMouseDown={keepFocus} onClick={at} className={tool(mention !== null)} aria-label="Mention someone"><AtSign className="w-5 h-5" /></button>
            <button type="button" onPointerDown={keepFocus} onMouseDown={keepFocus} onClick={bold} className={tool(false)} aria-label="Bold"><Bold className="w-5 h-5" strokeWidth={2.4} /></button>
            {left <= 40 && <span aria-live="polite" className={`ml-auto text-[13px] tabular-nums ${left < 0 ? "text-[#f4212e]" : "text-[#536471] dark:text-[#71767b]"}`}>{left}</span>}
          </div>
        </div>
      </div>

      <CodeSnippetModal
        open={code !== null}
        onOpenChange={on => { if (!on) setCode(null) }}
        initialData={code !== null && code >= 0 ? snippets[code] : null}
        onSaveSnippet={s => setSnippets(list => (code !== null && code >= 0 ? list.map((x, i) => (i === code ? s : x)) : [...list, s]))}
      />
    </>
  )
}
