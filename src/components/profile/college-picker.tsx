'use client'

import { useEffect, useId, useRef, useState } from "react"
import { Check, GraduationCap, Loader2, Search, X } from "lucide-react"

type Hit = { name: string; place: string }

const memo = new Map<string, Hit[]>()

/** Bold the parts of the name that start with what was typed */
function Highlight({ text, query }: { text: string; query: string }) {
  const tokens = query.toLowerCase().split(/\s+/).filter(t => t.length > 0)
  if (!tokens.length) return <>{text}</>
  const parts = text.split(/(\s+)/)
  return (
    <>
      {parts.map((part, i) => {
        const t = tokens.find(tok => part.toLowerCase().startsWith(tok))
        if (!t) return <span key={i}>{part}</span>
        return <span key={i}><strong className="font-bold text-[#0f1419] dark:text-white">{part.slice(0, t.length)}</strong>{part.slice(t.length)}</span>
      })}
    </>
  )
}

/**
 * The college screen of Edit Profile: search every college, university and institute in India (IITs, NITs,
 * IIITs, state and private universities, ~38,000 affiliated colleges). Anything not on the list, a company
 * or a school, can be typed and kept as it is.
 */
export function CollegeSearch({ value, onPick }: { value: string; onPick: (v: string) => void }) {
  const [query, setQuery] = useState("")
  const [hits, setHits] = useState<Hit[]>([])
  const [loading, setLoading] = useState(false)
  const [active, setActive] = useState(-1)
  const inputRef = useRef<HTMLInputElement>(null)
  const listId = useId()
  const q = query.trim()
  const key = q.toLowerCase()
  const searching = q.length >= 2
  const results = searching ? (memo.get(key) ?? hits) : []

  // After the screen has slid in: opening the keyboard during the slide makes it stutter
  useEffect(() => {
    const t = setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 300)
    return () => clearTimeout(t)
  }, [])

  useEffect(() => {
    if (!searching || memo.has(key)) return
    const ctrl = new AbortController()
    const t = window.setTimeout(() => {
      setLoading(true)
      fetch(`/api/colleges?q=${encodeURIComponent(q)}`, { signal: ctrl.signal })
        .then(r => r.json())
        .then((d: { results?: Hit[] }) => {
          const list = d.results || []
          memo.set(key, list)
          setHits(list)
          setActive(-1)
        })
        .catch(() => {})
        .finally(() => { if (!ctrl.signal.aborted) setLoading(false) })
    }, 140)
    return () => { clearTimeout(t); ctrl.abort() }
  }, [q, key, searching])

  const pick = (name: string) => onPick(name.slice(0, 150))
  const showCustom = searching && !results.some(h => h.name.toLowerCase() === key)
  const rows = results.length + (showCustom ? 1 : 0)

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!rows) return
    if (e.key === "ArrowDown") { e.preventDefault(); setActive(a => (a + 1) % rows) }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive(a => (a <= 0 ? rows - 1 : a - 1)) }
    else if (e.key === "Enter") { e.preventDefault(); pick(active >= 0 && active < results.length ? results[active].name : q) }
  }

  const row = "w-full flex items-center gap-3 px-4 sm:px-6 min-h-[60px] py-2.5 text-left cursor-pointer"
  const tone = (i: number) => (active === i ? "bg-[#f7f9f9] dark:bg-[#16181c]" : "hover:bg-[#f7f9f9] dark:hover:bg-[#16181c]")

  return (
    <div className="flex h-full flex-col">
      <div className="shrink-0 px-4 sm:px-6 pt-3 pb-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-[#536471] dark:text-[#71767b]" aria-hidden="true" />
          <input
            ref={inputRef}
            role="combobox"
            aria-label="Search colleges"
            aria-expanded={rows > 0}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
            autoComplete="off"
            enterKeyHint="done"
            value={query}
            maxLength={150}
            placeholder="Try IKG PTU, IIT Delhi, Chitkara"
            onChange={e => { setQuery(e.target.value); setActive(-1) }}
            onKeyDown={onKeyDown}
            className="w-full h-12 pl-11 pr-11 rounded-full bg-[#eff3f4] dark:bg-[#202327] text-[16px] text-[#0f1419] dark:text-[#e7e9ea] placeholder:text-[#536471] dark:placeholder:text-[#71767b] caret-violet-600 outline-none ring-2 ring-transparent focus:ring-violet-600 transition-shadow"
          />
          {loading ? (
            <Loader2 className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-[#536471]" aria-hidden="true" />
          ) : query && (
            <button type="button" aria-label="Clear search" data-offline-ok onClick={() => { setQuery(""); inputRef.current?.focus() }} className="absolute right-1.5 top-1/2 -translate-y-1/2 grid place-items-center w-9 h-9 rounded-full text-[#536471] cursor-pointer">
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div id={listId} role="listbox" aria-label="Colleges" className="flex-1 min-h-0 overflow-y-auto overscroll-contain pb-[max(1rem,env(safe-area-inset-bottom))]">
        {!searching && (
          value ? (
            <div className={row}>
              <GraduationCap className="w-5 h-5 shrink-0 text-violet-600 dark:text-violet-400" aria-hidden="true" />
              <span className="flex-1 min-w-0 text-[15px] leading-5 text-[#0f1419] dark:text-[#e7e9ea]">{value}</span>
              <button type="button" data-offline-ok onClick={() => onPick("")} className="shrink-0 h-9 px-3 rounded-full text-[14px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer">Remove</button>
            </div>
          ) : (
            <p className="px-4 sm:px-6 py-2 text-[14px] leading-5 text-[#536471] dark:text-[#71767b]">Colleges, universities and institutes across India. Not on the list? Type its name and use it as it is.</p>
          )
        )}
        {results.map((h, i) => (
          <button key={`${h.name}-${h.place}`} id={`${listId}-${i}`} type="button" role="option" aria-selected={h.name === value} data-offline-ok onClick={() => pick(h.name)} className={`${row} ${tone(i)}`}>
            <span className="flex-1 min-w-0">
              <span className="block text-[15px] leading-5 text-[#0f1419] dark:text-[#e7e9ea]"><Highlight text={h.name} query={q} /></span>
              {h.place && <span className="block mt-0.5 text-[13px] leading-4 text-[#536471] dark:text-[#71767b] truncate">{h.place}</span>}
            </span>
            {h.name === value && <Check className="w-5 h-5 shrink-0 text-violet-600 dark:text-violet-400" aria-hidden="true" />}
          </button>
        ))}
        {showCustom && (
          <button id={`${listId}-${results.length}`} type="button" role="option" aria-selected={false} data-offline-ok onClick={() => pick(q)} className={`${row} ${tone(results.length)}`}>
            <span className="flex-1 min-w-0 text-[15px] leading-5 text-[#536471] dark:text-[#71767b]">
              {results.length ? "Not listed? Use " : "Use "}<strong className="font-semibold text-violet-700 dark:text-violet-400">&ldquo;{q}&rdquo;</strong>
            </span>
          </button>
        )}
      </div>
    </div>
  )
}
