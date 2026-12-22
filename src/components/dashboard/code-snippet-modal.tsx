'use client'

import React, { useState, useRef, useEffect } from 'react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Check } from 'lucide-react'
import {
  THEME_CONFIGS, CarbonTheme, LANGUAGE_LABELS, LangBadge, tokenizeLine, resolveTheme, langBadge,
} from '@/components/ui/carbon-code-block'

export interface CodeSnippetData {
  code: string
  language: string
  theme: CarbonTheme
  title?: string
  showLineNumbers?: boolean
}

interface CodeSnippetModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialData?: CodeSnippetData | null
  onSaveSnippet: (snippet: CodeSnippetData) => void
}

const SUPPORTED_LANGUAGES = [
  { id: 'cpp', name: 'C++', ext: 'cpp' },
  { id: 'python', name: 'Python', ext: 'py' },
  { id: 'java', name: 'Java', ext: 'java' },
  { id: 'javascript', name: 'JavaScript', ext: 'js' },
  { id: 'typescript', name: 'TypeScript', ext: 'ts' },
  { id: 'c', name: 'C', ext: 'c' },
  { id: 'csharp', name: 'C#', ext: 'cs' },
  { id: 'go', name: 'Go', ext: 'go' },
  { id: 'rust', name: 'Rust', ext: 'rs' },
  { id: 'sql', name: 'SQL', ext: 'sql' },
  { id: 'html', name: 'HTML', ext: 'html' },
]

const THEME_ORDER: CarbonTheme[] = ['trackr', 'midnight', 'dracula', 'sunset', 'cyberpunk', 'minimal']

// Same metrics for the textarea and the coloured layer under it, so the caret lines up exactly
const EDITOR_TEXT = 'font-mono text-[13px] leading-[1.7] tracking-normal whitespace-pre [tab-size:2]'

export function CodeSnippetModal(props: CodeSnippetModalProps) {
  // Remount the editor on every open so it starts from the snippet being edited
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      {props.open && <SnippetEditor {...props} />}
    </Dialog>
  )
}

function SnippetEditor({ onOpenChange, initialData, onSaveSnippet }: CodeSnippetModalProps) {
  const [code, setCode] = useState(initialData?.code || '')
  const [language, setLanguage] = useState(initialData?.language || 'cpp')
  const [theme, setTheme] = useState<CarbonTheme>(initialData?.theme || 'trackr')
  const [title, setTitle] = useState(initialData?.title || '')
  const [showLineNumbers, setShowLineNumbers] = useState(initialData?.showLineNumbers ?? true)
  const [error, setError] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // On desktop, put the cursor in the code straight away (on phones this would pop the keyboard up)
  useEffect(() => {
    if (!window.matchMedia('(pointer: fine)').matches) return
    const id = setTimeout(() => textareaRef.current?.focus({ preventScroll: true }), 60)
    return () => clearTimeout(id)
  }, [])

  const t = resolveTheme(theme)
  const lines = code.split('\n')
  const ext = SUPPORTED_LANGUAGES.find(l => l.id === language)?.ext || 'txt'
  const gutterWidth = `${String(lines.length).length + 1}ch`

  const replaceSelection = (target: HTMLTextAreaElement, text: string, cursorOffset = text.length) => {
    const { selectionStart: start, selectionEnd: end } = target
    const next = code.slice(0, start) + text + code.slice(end)
    setCode(next)
    requestAnimationFrame(() => {
      target.selectionStart = target.selectionEnd = start + cursorOffset
    })
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const target = e.currentTarget
    if (e.key === 'Tab') {
      e.preventDefault()
      replaceSelection(target, '  ')
    } else if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      // Keep the current line's indent, and indent once more after an opening bracket or colon
      e.preventDefault()
      const before = code.slice(0, target.selectionStart)
      const currentLine = before.slice(before.lastIndexOf('\n') + 1)
      const indent = currentLine.match(/^\s*/)?.[0] || ''
      const extra = /[{[(:]\s*$/.test(currentLine) ? '  ' : ''
      replaceSelection(target, '\n' + indent + extra)
    }
  }

  const handleAttach = () => {
    if (!code.trim()) {
      setError(true)
      textareaRef.current?.focus()
      return
    }
    onSaveSnippet({ code: code.replace(/\s+$/, ''), language, theme, title: title.trim() || undefined, showLineNumbers })
    onOpenChange(false)
  }

  return (
    <DialogContent
      overlayClassName="z-[10000] bg-black/60 backdrop-blur-[2px]"
      className="z-[10001] flex max-h-[92dvh] w-[calc(100vw-1.5rem)] flex-col gap-0 overflow-hidden rounded-[20px] border border-black/[0.06] bg-white p-0 shadow-[0_24px_80px_-12px_rgba(0,0,0,0.45)] sm:max-w-[680px] dark:border-white/[0.08] dark:bg-[#0F0F12]"
    >
      {/* Header */}
      <div className="flex items-baseline gap-2 px-5 pt-4 pb-3 pr-12">
        <DialogTitle className="text-[17px] font-bold tracking-[-0.01em] text-[#0f1419] dark:text-[#e7e9ea]">
          Code snippet
        </DialogTitle>
        <span className="hidden text-[12.5px] text-[#536471] sm:inline dark:text-[#71767b]">Type or paste, it colours as you go</span>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto px-5 pb-4 no-scrollbar">
        {/* Language */}
        <div className="-mx-5 flex gap-1.5 overflow-x-auto px-5 no-scrollbar" role="radiogroup" aria-label="Language">
          {SUPPORTED_LANGUAGES.map((lang) => {
            const selected = language === lang.id
            const { color } = langBadge(lang.id)
            return (
              <button
                key={lang.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setLanguage(lang.id)}
                className={`flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-600/60 cursor-pointer ${
                  selected
                    ? 'bg-[#0f1419] text-white dark:bg-white dark:text-[#0f1419]'
                    : 'bg-black/[0.04] text-[#536471] hover:bg-black/[0.07] dark:bg-white/[0.06] dark:text-[#a1a1aa] dark:hover:bg-white/[0.1]'
                }`}
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
                {lang.name}
              </button>
            )
          })}
        </div>

        {/* Editor */}
        <div
          className="overflow-hidden rounded-[14px] transition-shadow [contain:inline-size]"
          style={{
            backgroundColor: t.bg,
            boxShadow: error ? 'inset 0 0 0 1.5px #F4212E' : `inset 0 0 0 1px ${t.border}`,
          }}
        >
          <div className="flex h-10 items-center gap-2.5 pl-3 pr-3" style={{ backgroundColor: t.bar, borderBottom: `1px solid ${t.border}` }}>
            <LangBadge language={language} light={t.light} />
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={`main.${ext}`}
              maxLength={50}
              aria-label="File name (optional)"
              spellCheck={false}
              className="min-w-0 flex-1 bg-transparent font-mono text-[12.5px] font-medium outline-none placeholder:opacity-45"
              style={{ color: t.tokens.variable }}
            />
            <span className="shrink-0 font-mono text-[11px] tabular-nums" style={{ color: t.tokens.comment }}>
              {lines.length} {lines.length === 1 ? 'line' : 'lines'}
            </span>
          </div>

          <div className="flex max-h-[44dvh] min-h-[220px] overflow-auto py-3 no-scrollbar">
            {showLineNumbers && (
              <div
                aria-hidden
                className={`${EDITOR_TEXT} sticky left-0 z-[1] shrink-0 select-none pl-3 pr-3 text-right tabular-nums`}
                style={{ color: t.gutter, backgroundColor: t.bg, minWidth: gutterWidth, boxSizing: 'content-box' }}
              >
                {lines.map((_, i) => <div key={i}>{i + 1}</div>)}
              </div>
            )}
            <div className={`relative grid min-w-0 flex-1 ${showLineNumbers ? '' : 'pl-4'}`}>
              <pre aria-hidden className={`${EDITOR_TEXT} pointer-events-none col-start-1 row-start-1 m-0 pr-4`} style={{ color: t.tokens.plain }}>
                {lines.map((line, i) => (
                  <div key={i}>{line ? tokenizeLine(line, language, t.tokens) : ' '}</div>
                ))}
              </pre>
              <textarea
                ref={textareaRef}
                value={code}
                onChange={(e) => { setCode(e.target.value); if (error) setError(false) }}
                onKeyDown={handleKeyDown}
                wrap="off"

                spellCheck={false}
                autoCapitalize="off"
                autoComplete="off"
                autoCorrect="off"
                aria-label={`${LANGUAGE_LABELS[language] || language} code`}
                placeholder={`Paste your ${LANGUAGE_LABELS[language] || language} code…`}
                className={`${EDITOR_TEXT} col-start-1 row-start-1 m-0 block h-full w-full resize-none overflow-hidden border-0 bg-transparent p-0 pr-4 text-transparent outline-none placeholder:italic`}
                style={{ caretColor: t.accent, minHeight: '100%' }}
              />
            </div>
          </div>
        </div>
        {error && <p className="-mt-2 text-[12.5px] font-medium text-[#F4212E]">Add some code first.</p>}

        {/* Theme + options */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2" role="radiogroup" aria-label="Theme">
            {THEME_ORDER.map((key) => {
              const cfg = THEME_CONFIGS[key]
              const selected = theme === key
              return (
                <button
                  key={key}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={cfg.name}
                  title={cfg.name}
                  onClick={() => setTheme(key)}
                  className={`relative grid h-9 w-9 place-items-center rounded-full transition-transform active:scale-90 cursor-pointer ${
                    selected ? 'scale-105' : 'hover:scale-105'
                  }`}
                  style={{ backgroundColor: cfg.bg, boxShadow: `inset 0 0 0 1px ${cfg.light ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.08)'}`, outline: selected ? `2px solid ${cfg.accent}` : undefined, outlineOffset: 2 }}
                >
                  <span className="flex gap-[3px]">
                    <span className="h-[7px] w-[7px] rounded-full" style={{ backgroundColor: cfg.tokens.keyword }} />
                    <span className="h-[7px] w-[7px] rounded-full" style={{ backgroundColor: cfg.tokens.string }} />
                  </span>
                </button>
              )
            })}
            <span className="ml-1 text-[12.5px] font-semibold text-[#0f1419] dark:text-[#e7e9ea]">{t.name}</span>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-[12.5px] font-medium text-[#536471] dark:text-[#a1a1aa]">
            Line numbers
            <button
              type="button"
              role="switch"
              aria-checked={showLineNumbers}
              onClick={() => setShowLineNumbers(v => !v)}
              className={`relative h-[22px] w-[38px] rounded-full transition-colors cursor-pointer ${showLineNumbers ? 'bg-violet-600' : 'bg-black/15 dark:bg-white/20'}`}
            >
              <span className={`absolute top-[3px] left-[3px] h-4 w-4 rounded-full bg-white shadow transition-transform duration-200 ${showLineNumbers ? 'translate-x-4' : ''}`} />
            </button>
          </label>
        </div>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-end gap-2 border-t border-black/[0.06] px-5 py-3 dark:border-white/[0.07]">
        <button
          type="button"
          onClick={() => onOpenChange(false)}
          className="h-9 rounded-full px-4 text-[13.5px] font-semibold text-[#536471] transition-colors hover:bg-black/[0.05] dark:text-[#a1a1aa] dark:hover:bg-white/[0.06] cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleAttach}
          className="flex h-9 items-center gap-1.5 rounded-full bg-violet-600 px-5 text-[13.5px] font-bold text-white transition-[background-color,transform] hover:bg-violet-700 active:scale-95 cursor-pointer"
        >
          <Check className="h-4 w-4" strokeWidth={2.6} />
          {initialData ? 'Update snippet' : 'Add to post'}
        </button>
      </div>
    </DialogContent>
  )
}
