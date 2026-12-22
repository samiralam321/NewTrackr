'use client'

import { useEffect, useId, useRef, useState } from "react"
import { Building2, CornerDownLeft, Loader2, Search, X } from "lucide-react"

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
 * College / Organization field: type to search every college, university and institute in India
 * (IITs, NITs, IIITs, state and private universities, ~38,000 affiliated colleges). Anything not on
 * the list, a company or a school, can still be typed and kept as it is.
 */
export function CollegePicker({
  value,
  onChange,
  className,
}: {
  value: string
  onChange: (v: string) => void
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const [hits, setHits] = useState<Hit[]>([])
  const [loading, setLoading] = useState(false)
  const [active, setActive] = useState(-1)
  const [typed, setTyped] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const listId = useId()
  const q = value.trim()

  const key = q.toLowerCase()
  const active2 = open && typed && q.length >= 2
  const cached = active2 ? memo.get(key) : undefined
  const results = active2 ? (cached ?? hits) : []

  useEffect(() => {
    if (!active2 || memo.has(key)) return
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
        .finally(() => setLoading(false))
    }, 140)
    return () => { clearTimeout(t); ctrl.abort() }
  }, [q, key, active2])

  // Close when tapping elsewhere
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => { if (!boxRef.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener("pointerdown", onDown)
    return () => document.removeEventListener("pointerdown", onDown)
  }, [open])

  const pick = (name: string) => {
    onChange(name.slice(0, 150))
    setOpen(false)
    setTyped(false)
  }

  const exact = results.some(h => h.name.toLowerCase() === q.toLowerCase())
  const showCustom = q.length >= 2 && !exact
  const rows = results.length + (showCustom ? 1 : 0)
  const showList = active2 && (rows > 0 || loading)

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showList) return
    if (e.key === "ArrowDown") { e.preventDefault(); setActive(a => (a + 1) % rows) }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive(a => (a <= 0 ? rows - 1 : a - 1)) }
    else if (e.key === "Enter") {
      if (active >= 0) { e.preventDefault(); pick(active < results.length ? results[active].name : q) }
    } else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setOpen(false) }
  }

  return (
    <div ref={boxRef} className="relative">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" aria-hidden="true" />
        <input
          ref={inputRef}
          id="college"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          autoComplete="off"
          value={value}
          maxLength={150}
          placeholder="Search your college or type it"
          onChange={e => { onChange(e.target.value); setTyped(true); setOpen(true) }}
          onFocus={() => {
            setOpen(true)
            // Phones: lift the field up so the list has room above the keyboard
            if (window.matchMedia("(pointer: coarse)").matches) {
              window.setTimeout(() => inputRef.current?.scrollIntoView({ block: "start", behavior: "smooth" }), 250)
            }
          }}
          onKeyDown={onKeyDown}
          className={`w-full pl-10 pr-10 ${className || ""}`}
        />
        {value && (
          <button
            type="button"
            aria-label="Clear college"
            data-offline-ok
            onClick={() => { onChange(""); setTyped(true); setOpen(true); inputRef.current?.focus() }}
            className="absolute right-2 top-1/2 -translate-y-1/2 grid place-items-center w-7 h-7 rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-white/10"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {showList && (
        <div
          id={listId}
          role="listbox"
          aria-label="Colleges"
          className="mt-1.5 max-h-[264px] overflow-y-auto overscroll-contain rounded-xl bg-white dark:bg-[#16181c] ring-1 ring-black/[0.08] dark:ring-white/10 shadow-[0_12px_32px_-12px_rgba(15,20,25,0.25)] py-1 animate-in fade-in slide-in-from-top-1 duration-150"
        >
          {loading && results.length === 0 && (
            <div className="flex items-center gap-2 px-3.5 py-3 text-[13px] text-gray-500"><Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />Searching colleges…</div>
          )}
          {results.map((h, i) => (
            <button
              key={`${h.name}-${h.place}`}
              id={`${listId}-${i}`}
              type="button"
              role="option"
              aria-selected={active === i}
              data-offline-ok
              onMouseEnter={() => setActive(i)}
              onClick={() => pick(h.name)}
              className={`w-full flex items-start gap-3 px-3.5 py-2.5 text-left transition-colors ${active === i ? "bg-violet-50 dark:bg-violet-950/40" : "hover:bg-gray-50 dark:hover:bg-white/5"}`}
            >
              <span className="mt-0.5 grid place-items-center w-8 h-8 shrink-0 rounded-lg bg-violet-50 text-violet-600 dark:bg-violet-950/50 dark:text-violet-300">
                <Building2 className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-[14px] leading-5 text-gray-700 dark:text-gray-300"><Highlight text={h.name} query={q} /></span>
                {h.place && <span className="block text-[12px] leading-4 text-gray-500 dark:text-gray-500 truncate">{h.place}</span>}
              </span>
            </button>
          ))}
          {showCustom && (
            <button
              id={`${listId}-${results.length}`}
              type="button"
              role="option"
              aria-selected={active === results.length}
              data-offline-ok
              onMouseEnter={() => setActive(results.length)}
              onClick={() => pick(q)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-left border-t border-gray-100 dark:border-white/5 transition-colors ${active === results.length ? "bg-violet-50 dark:bg-violet-950/40" : "hover:bg-gray-50 dark:hover:bg-white/5"}`}
            >
              <span className="grid place-items-center w-8 h-8 shrink-0 rounded-lg bg-gray-100 text-gray-500 dark:bg-white/10 dark:text-gray-400">
                <CornerDownLeft className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="min-w-0 text-[14px] leading-5 text-gray-700 dark:text-gray-300">
                {results.length ? "Not listed? Use " : "Use "}<strong className="font-bold text-gray-900 dark:text-white">&ldquo;{q}&rdquo;</strong>
              </span>
            </button>
          )}
        </div>
      )}
    </div>
  )
}
