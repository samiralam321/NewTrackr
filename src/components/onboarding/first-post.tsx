'use client'

/**
 * The first post, right after the profile. Your own post is on the table from the start, with your face on it, and
 * every tap writes a bit more of it. At the end it is a stack of finished posts in different styles (lib/first-post.ts):
 * swipe to the one that sounds like you, change any word, post. Nothing goes out without that last tap.
 */

import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { useRouter } from "next/navigation"
import { ArrowLeft, Check, Loader2, Shuffle } from "lucide-react"
import { GuideBerry } from "@/components/onboarding/setup-parts"
import { callName, calm, Headline, Leaves, PRIMARY, QUIET } from "@/components/onboarding/setup-stage"
import { StreakBadge } from "@/components/ui/streak-flame"
import { RichTextRenderer } from "@/components/ui/rich-text-renderer"
import { expireCache } from "@/lib/cache/client-cache"
import { extractHashtags } from "@/lib/explore/trending"
import { firstTag, FORMAT_IDS, ownSubject, ownTruth, subjectOf, TOPICS, truthsFor, writeDrafts, type Draft, type Subject, type Topic, type Truth } from "@/lib/first-post"
import { isPhoneLayout } from "@/lib/layout-width"
import { checkWords, moderationMessage } from "@/lib/moderation"
import type { Person } from "@/lib/onboarding"
import { smallImage } from "@/lib/small-image"
import { createClient } from "@/lib/supabase/client"
import { showToast } from "@/lib/toast"
import { getStreakSnapshot, updateUserStreakAndBadge } from "@/lib/utils/streak"
import { getUserHandle } from "@/lib/utils/user"

const LIMIT = 500
const COMPOSER_DRAFT = "trackr_compose_draft" // mobile-post-drawer.tsx
const toHtml = (text: string) => text.trim().replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")

type Step = "topic" | "part" | "truth" | "post" | "live"
const ORDER: Step[] = ["topic", "part", "truth", "post"]

export function FirstPost({ person, going, backRef, onBack, onFeed }: {
  person: Person
  /** On the way to the feed */
  going: boolean
  /** What the phone's Back button does here; false: nothing left to go back to */
  backRef: React.RefObject<() => boolean>
  onBack: () => void
  onFeed: () => void
}) {
  const router = useRouter()
  const [supabase] = useState(createClient)
  const [step, setStep] = useState<Step>("topic")
  const [topic, setTopic] = useState<Topic | null>(null)
  const [subject, setSubject] = useState<Subject | null>(null)
  const [truth, setTruth] = useState<Truth | null>(null)
  const [typing, setTyping] = useState(false)
  const [own, setOwn] = useState("")
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [at, setAt] = useState(0)
  const [edits, setEdits] = useState<Record<string, string>>({})
  const [editing, setEditing] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const recent = useRef<string[]>([])
  const words = useRef<HTMLDivElement>(null)
  const name = callName(person)

  // The styles the newest members just used, so this one gets another
  useEffect(() => {
    let live = true
    void supabase.from("posts").select("tags").overlaps("tags", FORMAT_IDS.map(firstTag)).order("created_at", { ascending: false }).limit(12)
      .then(({ data }: { data: { tags: string[] | null }[] | null }) => {
        if (live) recent.current = (data || []).flatMap(p => p.tags || []).map(t => FORMAT_IDS.find(f => firstTag(f) === t)).filter(f => !!f) as string[]
      }, () => {})
    return () => { live = false }
  }, [supabase])

  const draft = drafts[at]
  const text = draft ? edits[draft.format] ?? draft.text : ""
  const left = LIMIT - text.trim().length
  const ready = !!text.trim() && left >= 0

  const ownFor = (t: Topic | null, value: string): Subject | null => {
    const s = value.trim() ? ownSubject(value) : null
    return s && t ? { doing: s.doing.startsWith("working on ") ? `${t.verb} ${s.about}` : s.doing, about: s.about, tag: t.whole.tag } : s
  }

  const go = (next: Step) => {
    setTyping(false)
    setOwn("")
    setError(null)
    setEditing(false)
    setStep(next)
    requestAnimationFrame(() => {
      words.current?.closest("[role=dialog]")?.scrollTo(0, 0)
      words.current?.focus({ preventScroll: true })
    })
  }
  // The chosen button lights up first, then the next question comes
  const turn = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(turn.current), [])
  const then = (next: Step) => {
    clearTimeout(turn.current)
    turn.current = setTimeout(() => go(next), calm() ? 0 : 300)
  }
  const pickTopic = (t: Topic) => { setTopic(t); setSubject(t.whole); then("part") }
  const pickSubject = (s: Subject) => { setSubject(s); then("truth") }
  const pickTruth = (t: Truth, next: (step: Step) => void = then) => {
    setTruth(t)
    setDrafts(writeDrafts(topic, subject!, t, { id: person.id, name, college: person.college }, recent.current))
    setAt(0)
    setEdits({})
    next("post")
  }
  const takeOwn = () => {
    if (step === "truth") { if (own.trim()) pickTruth(ownTruth(own), go); return }
    const s = ownFor(topic, own)
    if (!s) return
    setSubject(s)
    go("truth")
  }

  const goBack = () => {
    clearTimeout(turn.current)
    if (sending) return true
    if (editing) { setEditing(false); return true }
    if (typing) { setTyping(false); setOwn(""); return true }
    if (step === "live") { onFeed(); return true }
    if (step === "topic") { onBack(); return true }
    if (step === "post") { go("truth"); setDrafts([]); return true }
    if (step === "truth" && topic) { go("part"); setSubject(topic.whole); return true }
    go("topic")
    setTopic(null)
    setSubject(null)
    return true
  }
  useEffect(() => {
    backRef.current = goBack
    return () => { backRef.current = () => false }
  })

  const leave = () => {
    // Written but not sent: it waits in the post screen
    if (step === "post" && text.trim() && isPhoneLayout()) {
      try {
        if (!localStorage.getItem(COMPOSER_DRAFT)) {
          localStorage.setItem(COMPOSER_DRAFT, toHtml(text).replace(/\n/g, "<br>"))
          setTimeout(() => showToast({ text: "Your post is kept. Tap the pen to finish it.", tone: "plain" }), 1400) // once the feed is in view
        }
      } catch {}
    }
    onFeed()
  }

  const send = async () => {
    if (!ready || sending || !draft) return
    setEditing(false)
    setError(null)
    setSending(true)
    try {
      await checkWords(text)
      const { data: { session } } = await supabase.auth.getSession()
      const uid = session?.user?.id
      if (!uid) throw new Error("Not signed in")
      const before = await getStreakSnapshot(supabase, uid).catch(() => null)
      const content = toHtml(text)
      const { data: post, error: refused } = await supabase.from("posts")
        .insert({ user_id: uid, content, tags: [firstTag(draft.format), ...extractHashtags(text)], type: null, image_url: null })
        .select("*, profiles!posts_user_id_fkey(id, full_name, username, avatar_url, bio, college, consistency_score, last_post_date, streak)")
        .single()
      if (refused) throw refused
      expireCache("feed_")
      window.dispatchEvent(new CustomEvent("post-created", { detail: { ...post, user_has_liked: false, user_has_bookmarked: false, likes_count: 0, comments_count: 0, bookmarks_count: 0, is_pinned: false } }))
      go("live")
      const result = await updateUserStreakAndBadge(supabase, uid, before).catch(() => null)
      if (result && "streak" in result) {
        window.dispatchEvent(new CustomEvent("profile-updated", { detail: { consistency_score: result.streak, badge_level: result.badgeLevel, last_post_date: new Date().toISOString().split("T")[0] } }))
      }
      router.refresh()
    } catch (err) {
      console.error("Could not send the first post:", err)
      setError(navigator.onLine === false
        ? "You're offline. Your post is safe here. Try again when you're connected."
        : moderationMessage(err) || "That didn't go through. Tap Post it to try again.")
    } finally {
      setSending(false)
    }
  }

  const typed = typing && step !== "truth" ? ownFor(topic, own) : null
  const line = typing && step === "truth" && own.trim() ? ` ${ownTruth(own).say}` : ""
  const said = typed ?? subject
  const live = step === "live"
  const done = step === "post" || live
  const copy = {
    topic: { title: "What are you working on?", text: "Tap one, and we'll help you with your first post." },
    part: { title: topic?.ask ?? "", text: "This helps the right people find you." },
    truth: { title: "Which one is you?", text: "You can change the words after." },
    post: { title: name ? `Sounds like you, ${name}?` : "Sounds like you?", text: isPhoneLayout() ? "Swipe for another style. Tap the words to change them." : "Try another style, or click the words to change them." },
    live: { title: name ? `You're live, ${name}` : "You're live", text: "Your first post is out, and day 1 of your streak is done." },
  }[step]
  const heading = typing ? { title: "In your own words", text: "A few words are enough." } : copy
  const other = () => { setEditing(false); setError(null); setAt(i => (i + 1) % drafts.length) }

  return (
    <div className="fp relative min-h-full mx-auto w-full max-w-[1120px] flex flex-col md:flex-row-reverse md:items-center md:justify-between md:gap-12 lg:gap-20 px-5 md:px-12 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="absolute inset-x-0 top-[env(safe-area-inset-top)] h-[56px] px-2 md:px-9 flex items-center justify-between">
        {live ? <span /> : (
          <>
            <button type="button" data-offline-ok onClick={goBack} disabled={sending} aria-label="Back" className="w-11 h-11 grid place-items-center rounded-full text-white cursor-pointer hover:bg-white/15 outline-none focus-visible:ring-2 focus-visible:ring-white"><ArrowLeft className="w-6 h-6" /></button>
            <span role="img" aria-label={`Step ${ORDER.indexOf(step) + 1} of ${ORDER.length}`} className="flex gap-1.5">
              {ORDER.map((s, i) => <span key={s} className={`h-1.5 rounded-full transition-[width,background-color] duration-300 ${s === step ? "w-6 bg-white" : i < ORDER.indexOf(step) ? "w-1.5 bg-white" : "w-1.5 bg-white/35"}`} />)}
            </span>
            <button type="button" onClick={leave} disabled={sending || going} className={`${QUIET} setup-small`}>Not now</button>
          </>
        )}
      </div>

      <div className="flex-1 md:flex-none md:w-[45%] lg:w-[440px] flex flex-col justify-center pt-[calc(env(safe-area-inset-top)+var(--fp-top))] pb-[var(--fp-gap)] md:py-28">
        <Card
          person={person} text={text} said={said ? `I'm ${said.doing}.${line}` : ""} drafts={drafts.length} at={at} deck={done} live={live} typing={typing}
          hop={`${step}${topic?.id ?? ""}${truth?.say ?? ""}${typing}`} canSwipe={step === "post" && !sending} editing={editing} left={left}
          onSwipe={by => { setError(null); setAt(i => (i + by + drafts.length) % drafts.length) }}
          onEdit={on => { setError(null); setEditing(on) }}
          onText={v => draft && setEdits(e => ({ ...e, [draft.format]: v }))}
        />
      </div>

      <div className="relative md:flex-1 min-w-0">
        <div ref={words} tabIndex={-1} className="outline-none">
          <div key={`${step}${typing}`} aria-live="polite">
            <Headline byWord={!live} text={heading.title} size="clamp(30px, min(calc((min(var(--screen-w), 560px) - 40px) / var(--n) / 0.61), 7svh), var(--fp-cap))" />
            <p id="setup-text" className="setup-rise mt-2.5 md:mt-5 max-w-[36ch] text-[17px] leading-6 md:text-[21px] md:leading-[30px] font-medium text-pretty text-white/90" style={{ animationDelay: "140ms" }}>{heading.text}</p>
          </div>
        </div>

        {typing ? (
          <form onSubmit={e => { e.preventDefault(); takeOwn() }} className="setup-rise mt-5 md:mt-8 flex items-center gap-2 max-w-[460px] rounded-full bg-white p-1.5 pl-5">
            <input autoFocus value={own} onChange={e => setOwn(e.target.value)} maxLength={step === "truth" ? 160 : 60} enterKeyHint="next" aria-label={step === "truth" ? "How it is going" : "What you are working on"} placeholder={step === "truth" ? "How is it going?" : topic ? "Type it here" : "Learning guitar, my startup…"} className="flex-1 min-w-0 h-11 bg-transparent text-[17px] font-medium text-[#0f1419] placeholder:text-[#6b7680] outline-none" />
            <button type="submit" disabled={!own.trim()} className="shrink-0 h-11 px-5 rounded-full bg-[#0f1419] text-white text-[16px] font-bold cursor-pointer disabled:opacity-35 active:scale-95 transition-[transform,opacity]">Next</button>
          </form>
        ) : !done ? (
          <div key={step} className="fp-choices mt-5 md:mt-8 flex flex-wrap gap-2 md:gap-2.5 max-w-[540px]">
            {step === "topic" && TOPICS.map((t, i) => <Choice key={t.id} i={i} on={topic?.id === t.id} onClick={() => pickTopic(t)}>{t.label}</Choice>)}
            {step === "part" && topic?.parts.map((p, i) => <Choice key={p.label} i={i} on={subject !== topic.whole && subject?.about === subjectOf(topic, p).about} onClick={() => pickSubject(subjectOf(topic, p))}>{p.label}</Choice>)}
            {step === "truth" && truthsFor(topic).map((t, i) => <Choice key={t.say} i={i} long on={truth === t && drafts.length > 0} onClick={() => pickTruth(t)}>{t.say}</Choice>)}
            <Choice i={11} quiet onClick={() => setTyping(true)}>{step === "truth" ? "I'll say it myself" : "Something else"}</Choice>
            {step === "part" && topic && <Choice i={12} quiet onClick={() => pickSubject({ ...topic.whole })}>Not sure yet</Choice>}
          </div>
        ) : (
          <>
            {error && <p role="alert" className="setup-swap mt-4 rounded-2xl bg-white px-4 py-3 text-[15px] leading-5 font-semibold text-[#0f1419] max-w-[460px]">{error}</p>}
            <div key={step} className="setup-rise mt-5 md:mt-9 flex flex-col md:flex-row md:flex-wrap gap-1 md:gap-3" style={{ animationDelay: "220ms" }}>
              {live
                ? <button type="button" onClick={onFeed} disabled={going} className={PRIMARY}>
                    <span className={going ? "invisible" : ""}>See it in the feed</span>
                    {going && <Loader2 className="absolute inset-0 m-auto w-6 h-6 animate-spin" aria-label="Opening your feed" />}
                  </button>
                : <>
                    <button type="button" onClick={send} disabled={!ready || sending} className={`${PRIMARY} disabled:cursor-default ${ready ? "" : "opacity-50"}`}>
                      <span className={sending ? "invisible" : ""}>Post it</span>
                      {sending && <Loader2 className="absolute inset-0 m-auto w-6 h-6 animate-spin" aria-label="Posting" />}
                    </button>
                    <button type="button" data-offline-ok onClick={other} disabled={sending} className={`${QUIET} inline-flex items-center justify-center gap-2`}><Shuffle className="w-[18px] h-[18px]" aria-hidden="true" />Another style</button>
                  </>}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function Choice({ children, i, on, long, quiet, onClick }: { children: React.ReactNode; i: number; on?: boolean; long?: boolean; quiet?: boolean; onClick: () => void }) {
  return (
    <button type="button" data-offline-ok aria-pressed={!!on} onClick={onClick} style={{ animationDelay: `${160 + i * 28}ms` }}
      data-long={long || undefined}
      className={`setup-rise px-4 md:px-5 font-semibold ${long ? "min-h-11 py-2.5 rounded-[22px] text-left text-[15.5px] leading-5" : "h-11 md:h-12 rounded-full text-[16px] whitespace-nowrap"} cursor-pointer active:scale-95 transition-[scale,background-color,color] duration-150 outline-none focus-visible:ring-[3px] focus-visible:ring-white ${on ? "bg-white text-[#0f1419]" : quiet ? "text-white border-2 border-white/45 hover:bg-white/15" : "bg-white/[0.18] text-white hover:bg-white/30"}`}>
      {children}
    </button>
  )
}

/** The post itself. Blank lines while it is being made, a stack to swipe through once it is written. */
function Card({ person, text, said, drafts, at, deck, live, typing, hop, canSwipe, editing, left, onSwipe, onEdit, onText }: {
  person: Person; text: string; said: string; drafts: number; at: number; deck: boolean; live: boolean; typing: boolean; hop: string; canSwipe: boolean; editing: boolean; left: number
  onSwipe: (by: 1 | -1) => void; onEdit: (on: boolean) => void; onText: (v: string) => void
}) {
  const card = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  const place = useRef<HTMLDivElement>(null)
  const was = useRef({ height: 0, top: 0 })
  const drag = useRef<{ id: number; x: number; y: number; t: number; on: boolean; dx: number } | null>(null)
  const moved = useRef(false)
  const name = person.full_name?.trim() || "Student"
  const shown = deck ? text : said

  // The card grows and shrinks with what is in it, and glides to where the next question leaves it
  useLayoutEffect(() => {
    const el = body.current, whole = place.current
    if (!el || !whole) return
    const before = was.current, how = { duration: 420, easing: "cubic-bezier(0.16,1,0.3,1)" }
    was.current = { height: el.offsetHeight, top: whole.offsetTop }
    if (!before.height || editing || calm()) return
    if (Math.abs(before.height - was.current.height) > 1) el.animate([{ height: `${before.height}px` }, { height: `${was.current.height}px` }], how)
    const by = before.top - whole.offsetTop // measured again: a card that is still small stands somewhere else
    if (Math.abs(by) > 1) whole.animate([{ transform: `translate3d(0,${by}px,0)` }, { transform: "none" }], how)
  }, [shown, editing, deck, hop])

  useLayoutEffect(() => {
    const el = box.current
    if (!editing || !el) return
    el.style.height = "auto"
    el.style.height = `${el.scrollHeight}px`
  }, [editing, text])

  const edit = () => {
    if (!canSwipe || moved.current) return
    flushSync(() => onEdit(true)) // in the same tap, so the phone's keyboard opens
    const el = box.current
    el?.focus({ preventScroll: true })
    el?.setSelectionRange(el.value.length, el.value.length)
  }

  const down = (e: React.PointerEvent) => {
    moved.current = false
    if (!canSwipe || editing || drafts < 2 || e.button !== 0) return
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, on: false, dx: 0 }
  }
  const move = (e: React.PointerEvent) => {
    const d = drag.current, el = card.current
    if (!d || !el || d.id !== e.pointerId) return
    d.dx = e.clientX - d.x
    if (!d.on) {
      if (Math.abs(d.dx) < 8 || Math.abs(d.dx) < Math.abs(e.clientY - d.y)) return
      d.on = moved.current = true
      el.setPointerCapture(e.pointerId)
    }
    el.style.transform = `translate3d(${d.dx}px,0,0) rotate(${d.dx * 0.035}deg)`
  }
  const up = (e: React.PointerEvent) => {
    const d = drag.current, el = card.current
    drag.current = null
    if (!d?.on || !el) return
    const fast = Math.abs(d.dx) / Math.max(1, e.timeStamp - d.t) > 0.45
    const from = el.style.transform
    el.style.transform = ""
    if (e.type === "pointercancel" || (Math.abs(d.dx) < 84 && !(fast && Math.abs(d.dx) > 24))) {
      el.animate([{ transform: from }, { transform: "none" }], { duration: 380, easing: "cubic-bezier(0.2,1.3,0.4,1)" })
      return
    }
    const side = Math.sign(d.dx)
    const out = el.animate([{ transform: from, opacity: 1 }, { transform: `translate3d(${side * (el.offsetWidth + 60)}px,0,0) rotate(${side * 14}deg)`, opacity: 0.6 }], { duration: calm() ? 1 : 190, easing: "ease-in", fill: "forwards" })
    out.onfinish = () => { flushSync(() => onSwipe(side < 0 ? 1 : -1)); out.cancel() }
  }

  return (
    <div ref={place} className="relative">
      <span aria-hidden="true" className="fp-berry absolute right-5 md:right-7 -top-[62px] w-[68px] md:-top-[76px] md:w-[84px] z-0"><span key={hop} className="setup-leap block"><GuideBerry uid="first" happy={live} /></span></span>
      {/* More of them underneath */}
      <span aria-hidden="true" className={`fp-under absolute inset-0 rounded-[26px] bg-white/35 ${deck && !live ? "is-out" : ""}`} style={{ "--turn": "3.2deg", "--down": "9px" } as React.CSSProperties} />
      <span aria-hidden="true" className={`fp-under absolute inset-0 rounded-[26px] bg-white/55 ${deck && !live ? "is-out" : ""}`} style={{ "--turn": "-2.2deg", "--down": "5px" } as React.CSSProperties} />
      <div ref={card} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} className={`relative touch-pan-y ${canSwipe && !editing ? "cursor-grab active:cursor-grabbing select-none" : ""}`}>
        <article key={deck ? at : "making"} aria-label="Your post" className={`fp-card rounded-[26px] bg-white dark:bg-[#0c0e10] p-4 md:p-5 ${deck ? "fp-deal" : ""} ${live ? "fp-live" : ""}`}>
          <header className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- avatars come from several hosts */}
            <img src={smallImage(person.avatar_url, 128) || `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=7C3AED&color=fff&size=96`} alt="" draggable={false} className="w-11 h-11 rounded-full object-cover shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[16px] leading-5 font-bold text-[#0f1419] dark:text-[#e7e9ea]">{name}</p>
              <p className="truncate text-[14.5px] leading-5 text-[#536471] dark:text-[#8b98a5]">{getUserHandle(person)} · now</p>
            </div>
            {live && <span className="setup-check shrink-0"><StreakBadge days={1} className="text-[17px]" iconClassName="h-6 w-6" /></span>}
          </header>
          <div ref={body} className="mt-3 overflow-hidden text-[17px] leading-[25px] text-[#0f1419] dark:text-[#e7e9ea]">
            {editing ? (
              <textarea ref={box} value={text} onChange={e => onText(e.target.value)} aria-label="Your post" rows={1} className="block w-full resize-none overflow-hidden bg-transparent p-0 text-[17px] leading-[25px] outline-none caret-violet-600" />
            ) : deck ? (
              <div role={canSwipe ? "button" : undefined} tabIndex={canSwipe ? 0 : undefined} aria-label={canSwipe ? `Edit your post: ${text}` : undefined} onClick={edit}
                onKeyDown={e => {
                  if (!canSwipe) return
                  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); moved.current = false; edit() }
                  if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); onSwipe(e.key === "ArrowRight" ? 1 : -1) }
                }}
                className={`whitespace-pre-wrap [overflow-wrap:anywhere] rounded-md outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${canSwipe ? "cursor-text [&_a]:pointer-events-none" : ""}`}>
                {text.trim() ? <RichTextRenderer content={toHtml(text)} /> : <span className="text-[#536471] dark:text-[#8b98a5]">Tap to write</span>}
              </div>
            ) : (
              <>
                {said ? <p key={typing ? "typing" : said} className={`${typing ? "" : "fp-say"} [overflow-wrap:anywhere]`}>{said}<span className="fp-caret" /></p> : <p><span className="fp-caret" />&#8203;</p>}
                <span aria-hidden="true" className="mt-2.5 mb-1 flex flex-col gap-2.5">
                  <span className="h-2.5 w-[82%] rounded-full bg-[#e6eaed] dark:bg-[#22262a]" />
                  <span className="h-2.5 w-[54%] rounded-full bg-[#e6eaed] dark:bg-[#22262a]" />
                </span>
              </>
            )}
          </div>
          {editing && (
            <div className="mt-3 flex items-center justify-between">
              <span className={`text-[14px] font-semibold tabular-nums ${left < 0 ? "text-[#c81e2b] dark:text-[#ff6b75]" : "text-[#536471] dark:text-[#8b98a5]"}`}>{left < 80 ? `${left} left` : ""}</span>
              <button type="button" onClick={() => onEdit(false)} className="h-10 px-4 inline-flex items-center gap-1.5 rounded-full bg-violet-600 text-white text-[15px] font-bold cursor-pointer active:scale-95 transition-transform"><Check className="w-4 h-4" strokeWidth={3} aria-hidden="true" />Done</button>
            </div>
          )}
        </article>
        {live && <Leaves />}
      </div>
    </div>
  )
}
