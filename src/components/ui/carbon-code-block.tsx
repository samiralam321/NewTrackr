'use client'

import React, { useState } from 'react'
import { Copy, Check, ChevronDown } from 'lucide-react'

export type CarbonTheme = 'trackr' | 'dracula' | 'sunset' | 'midnight' | 'cyberpunk' | 'minimal'

export interface CarbonCodeBlockProps {
  code: string
  language?: string
  theme?: CarbonTheme | string
  title?: string
  showLineNumbers?: boolean
  className?: string
}

// Language display labels
export const LANGUAGE_LABELS: Record<string, string> = {
  cpp: 'C++', 'c++': 'C++', c: 'C', python: 'Python', py: 'Python', java: 'Java',
  javascript: 'JavaScript', js: 'JavaScript', typescript: 'TypeScript', ts: 'TypeScript',
  csharp: 'C#', cs: 'C#', go: 'Go', golang: 'Go', rust: 'Rust', rs: 'Rust',
  sql: 'SQL', html: 'HTML', css: 'CSS',
}

// Short tag + the colour each language is known by
const LANG_BADGES: Record<string, { tag: string; color: string }> = {
  cpp: { tag: 'C++', color: '#6CA6E0' },
  c: { tag: 'C', color: '#A8B9CC' },
  python: { tag: 'PY', color: '#FFD43B' },
  java: { tag: 'JAVA', color: '#F89820' },
  javascript: { tag: 'JS', color: '#F7DF1E' },
  typescript: { tag: 'TS', color: '#4A9BE8' },
  csharp: { tag: 'C#', color: '#B07CD8' },
  go: { tag: 'GO', color: '#00ADD8' },
  rust: { tag: 'RS', color: '#E8A878' },
  sql: { tag: 'SQL', color: '#F0A030' },
  html: { tag: 'HTML', color: '#F06A3C' },
  css: { tag: 'CSS', color: '#4C9BE8' },
}

const LANG_ALIASES: Record<string, string> = {
  'c++': 'cpp', py: 'python', js: 'javascript', jsx: 'javascript', ts: 'typescript', tsx: 'typescript',
  cs: 'csharp', golang: 'go', rs: 'rust',
}

export function normalizeLang(lang?: string) {
  const l = (lang || '').toLowerCase()
  return LANG_ALIASES[l] || l
}

export function langBadge(lang?: string) {
  const key = normalizeLang(lang)
  return LANG_BADGES[key] || { tag: (key || 'code').slice(0, 4).toUpperCase(), color: '#A1A1AA' }
}

// Language keywords definition
const KEYWORDS: Record<string, Set<string>> = {
  cpp: new Set([
    'include', 'namespace', 'using', 'std', 'int', 'float', 'double', 'char', 'void', 'bool', 'long', 'unsigned',
    'auto', 'const', 'static', 'struct', 'class', 'public', 'private', 'protected', 'template',
    'typename', 'vector', 'string', 'cout', 'cin', 'endl', 'return', 'if', 'else', 'for', 'while',
    'switch', 'case', 'break', 'continue', 'new', 'delete', 'nullptr', 'true', 'false', 'sizeof', 'define',
  ]),
  python: new Set([
    'def', 'class', 'return', 'if', 'elif', 'else', 'for', 'while', 'break', 'continue',
    'import', 'from', 'as', 'try', 'except', 'finally', 'raise', 'with', 'lambda', 'yield',
    'async', 'await', 'pass', 'global', 'nonlocal', 'assert', 'None', 'True', 'False', 'in',
    'is', 'not', 'and', 'or', 'self',
  ]),
  java: new Set([
    'public', 'private', 'protected', 'static', 'final', 'void', 'int', 'double', 'float', 'long',
    'char', 'boolean', 'class', 'interface', 'extends', 'implements', 'new', 'return', 'if',
    'else', 'for', 'while', 'switch', 'case', 'break', 'continue', 'try', 'catch', 'finally',
    'throw', 'throws', 'import', 'package', 'null', 'true', 'false', 'this', 'super',
    'using', 'namespace', 'var', 'string', 'bool', 'readonly', 'override', 'virtual',
  ]),
  javascript: new Set([
    'const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while', 'do',
    'switch', 'case', 'break', 'continue', 'default', 'new', 'this', 'class', 'extends',
    'super', 'import', 'export', 'from', 'as', 'try', 'catch', 'finally', 'throw',
    'async', 'await', 'yield', 'typeof', 'instanceof', 'in', 'of', 'null', 'undefined', 'true', 'false',
  ]),
  typescript: new Set([
    'const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while', 'do',
    'switch', 'case', 'break', 'continue', 'default', 'new', 'this', 'class', 'extends',
    'super', 'import', 'export', 'from', 'as', 'try', 'catch', 'finally', 'throw',
    'async', 'await', 'yield', 'typeof', 'instanceof', 'in', 'of', 'null', 'undefined', 'true', 'false',
    'type', 'interface', 'enum', 'any', 'string', 'number', 'boolean', 'void', 'never', 'unknown', 'readonly',
  ]),
  go: new Set([
    'func', 'package', 'import', 'var', 'const', 'type', 'struct', 'interface', 'return',
    'if', 'else', 'for', 'range', 'switch', 'case', 'break', 'continue', 'go', 'chan',
    'select', 'defer', 'nil', 'true', 'false', 'string', 'int', 'bool', 'map', 'make',
  ]),
  rust: new Set([
    'fn', 'let', 'mut', 'pub', 'struct', 'enum', 'impl', 'trait', 'match', 'if', 'else',
    'for', 'while', 'loop', 'return', 'break', 'continue', 'use', 'mod', 'crate', 'self',
    'Self', 'true', 'false', 'None', 'Some', 'Ok', 'Err', 'in', 'as', 'const', 'static',
  ]),
  sql: new Set([
    'SELECT', 'FROM', 'WHERE', 'INSERT', 'INTO', 'UPDATE', 'DELETE', 'CREATE', 'TABLE', 'VALUES', 'SET',
    'ALTER', 'DROP', 'JOIN', 'LEFT', 'RIGHT', 'INNER', 'OUTER', 'ON', 'GROUP', 'BY',
    'ORDER', 'HAVING', 'LIMIT', 'OFFSET', 'AND', 'OR', 'NOT', 'NULL', 'PRIMARY', 'KEY',
    'FOREIGN', 'REFERENCES', 'AS', 'DISTINCT', 'UNION', 'ALL', 'COUNT', 'IN', 'IS', 'DESC', 'ASC',
  ]),
}
KEYWORDS.c = KEYWORDS.cpp
KEYWORDS.csharp = KEYWORDS.java

type TokenKind = 'keyword' | 'string' | 'number' | 'comment' | 'function' | 'type' | 'operator' | 'variable' | 'plain'

export interface ThemeConfig {
  name: string
  light?: boolean
  bg: string
  bar: string
  border: string
  gutter: string
  accent: string
  tokens: Record<TokenKind, string>
}

// Each theme is a complete, hand-tuned editor palette
export const THEME_CONFIGS: Record<CarbonTheme, ThemeConfig> = {
  trackr: {
    name: 'Violet', bg: '#14121C', bar: '#100E17', border: 'rgba(196,181,253,0.12)', gutter: '#4A4560', accent: '#A78BFA',
    tokens: { keyword: '#C4A7FF', string: '#9DE5B5', number: '#FFC27A', comment: '#6E6886', function: '#7DD3FC', type: '#F9A8D4', operator: '#9D97B5', variable: '#ECEAF4', plain: '#C9C5D8' },
  },
  midnight: {
    name: 'Midnight', bg: '#0F1521', bar: '#0B101A', border: 'rgba(130,170,255,0.12)', gutter: '#3B4660', accent: '#82AAFF',
    tokens: { keyword: '#82AAFF', string: '#C3E88D', number: '#F78C6C', comment: '#5A6782', function: '#FFCB6B', type: '#89DDFF', operator: '#89DDFF', variable: '#E2E8F0', plain: '#A9B4C8' },
  },
  dracula: {
    name: 'Dracula', bg: '#1E1F29', bar: '#191A22', border: 'rgba(189,147,249,0.14)', gutter: '#4D5068', accent: '#BD93F9',
    tokens: { keyword: '#FF79C6', string: '#F1FA8C', number: '#BD93F9', comment: '#6A76A8', function: '#50FA7B', type: '#8BE9FD', operator: '#FF79C6', variable: '#F8F8F2', plain: '#D6D6E0' },
  },
  sunset: {
    name: 'Ember', bg: '#1B1412', bar: '#16100E', border: 'rgba(255,138,101,0.13)', gutter: '#5A4840', accent: '#FF8A65',
    tokens: { keyword: '#FF8A65', string: '#FFD180', number: '#F48FB1', comment: '#7E6C64', function: '#80CBC4', type: '#FFAB91', operator: '#BCAAA4', variable: '#F5EDE8', plain: '#D7CCC8' },
  },
  cyberpunk: {
    name: 'Neon', bg: '#0A1315', bar: '#070F11', border: 'rgba(46,230,214,0.13)', gutter: '#2F4A4E', accent: '#2EE6D6',
    tokens: { keyword: '#2EE6D6', string: '#B5F26B', number: '#FFE066', comment: '#4B6A6E', function: '#D59BFF', type: '#FF6B9A', operator: '#8FD9D1', variable: '#E6FFFB', plain: '#B8D8D4' },
  },
  minimal: {
    name: 'Paper', light: true, bg: '#FBFAF7', bar: '#F3F1EC', border: 'rgba(15,20,25,0.09)', gutter: '#B8B4AA', accent: '#7C3AED',
    tokens: { keyword: '#7C3AED', string: '#0E7A4A', number: '#B45309', comment: '#9A968C', function: '#1D4ED8', type: '#BE185D', operator: '#6B6860', variable: '#1F2328', plain: '#3D3B36' },
  },
}

export function resolveTheme(theme?: string): ThemeConfig {
  return THEME_CONFIGS[(theme && theme in THEME_CONFIGS ? theme : 'trackr') as CarbonTheme]
}

// Tokenize one line of code into coloured spans
export function tokenizeLine(line: string, lang: string, colors: Record<TokenKind, string>): React.ReactNode[] {
  const normLang = normalizeLang(lang)
  const isPython = normLang === 'python'
  const isSql = normLang === 'sql'
  const commentPrefix = isPython ? '#' : (isSql ? '--' : '//')
  const langMap = KEYWORDS[normLang] || KEYWORDS.javascript

  const nodes: React.ReactNode[] = []
  const push = (kind: TokenKind, text: string, key: number) =>
    nodes.push(
      <span key={`${kind}-${key}`} style={{ color: colors[kind], fontStyle: kind === 'comment' ? 'italic' : undefined }}>
        {text}
      </span>
    )
  let i = 0

  while (i < line.length) {
    if (line.startsWith(commentPrefix, i)) { push('comment', line.slice(i), i); break }
    if (line.startsWith('/*', i)) {
      const end = line.indexOf('*/', i + 2)
      if (end !== -1) { push('comment', line.slice(i, end + 2), i); i = end + 2; continue }
      push('comment', line.slice(i), i); break
    }

    const char = line[i]
    if (char === '"' || char === "'" || char === '`') {
      const start = i
      i++
      while (i < line.length && line[i] !== char) i += line[i] === '\\' ? 2 : 1
      i = Math.min(i + 1, line.length)
      push('string', line.slice(start, i), start)
      continue
    }

    if (/\d/.test(char) && (i === 0 || /[^a-zA-Z0-9_]/.test(line[i - 1]))) {
      const start = i
      while (i < line.length && /[0-9.xXbBoOfFlL_]/.test(line[i])) i++
      push('number', line.slice(start, i), start)
      continue
    }

    if (/[a-zA-Z_$]/.test(char)) {
      const start = i
      while (i < line.length && /[a-zA-Z0-9_$]/.test(line[i])) i++
      const word = line.slice(start, i)
      if (langMap.has(word) || (isSql && langMap.has(word.toUpperCase()))) push('keyword', word, start)
      else if (line.slice(i).trimStart().startsWith('(')) push('function', word, start)
      else if (/^[A-Z][a-zA-Z0-9_]*$/.test(word)) push('type', word, start)
      else push('variable', word, start)
      continue
    }

    if (/[+\-*/%=<>!&|^~?:]/.test(char)) { push('operator', char, i); i++; continue }

    push('plain', char, i)
    i++
  }

  return nodes
}

export function LangBadge({ language, light = false, className = '' }: { language?: string; light?: boolean; className?: string }) {
  const { tag, color: base } = langBadge(language)
  // Bright language colours (Python yellow, JS yellow) need a darker shade on light themes
  const color = light ? `color-mix(in srgb, ${base} 62%, #000)` : base
  return (
    <span
      className={`inline-flex h-[20px] items-center rounded-[5px] px-1.5 font-mono text-[10px] font-bold tracking-[0.04em] ${className}`}
      style={{ color, backgroundColor: `color-mix(in srgb, ${base} ${light ? 20 : 12}%, transparent)`, boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${base} ${light ? 40 : 20}%, transparent)` }}
    >
      {tag}
    </span>
  )
}

const COLLAPSE_AFTER = 12

export function CarbonCodeBlock({
  code,
  language = 'javascript',
  theme = 'trackr',
  title,
  showLineNumbers = true,
  className = '',
}: CarbonCodeBlockProps) {
  const [copied, setCopied] = useState(false)
  const [isExpanded, setIsExpanded] = useState(false)

  const t = resolveTheme(theme)
  const cleanCode = (code || '').replace(/\s+$/, '')
  const lines = cleanCode.split('\n')
  const isCollapsible = lines.length > COLLAPSE_AFTER + 2
  const collapsed = isCollapsible && !isExpanded
  const gutterWidth = `${String(lines.length).length + 1.5}ch`

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation()
    try {
      await navigator.clipboard.writeText(cleanCode)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch (err) {
      console.warn('Failed to copy code:', err)
    }
  }

  return (
    <figure
      className={`my-2 w-full overflow-hidden rounded-[14px] text-left [contain:inline-size] ${className}`}
      style={{ backgroundColor: t.bg, boxShadow: `inset 0 0 0 1px ${t.border}${t.light ? '' : ', 0 1px 2px rgba(0,0,0,0.25)'}` }}
      onClick={(e) => e.stopPropagation()}
    >
      {/* File bar */}
      <figcaption
        className="flex h-10 items-center gap-2.5 pl-3 pr-1.5 select-none"
        style={{ backgroundColor: t.bar, borderBottom: `1px solid ${t.border}` }}
      >
        <LangBadge language={language} light={t.light} />
        {title && (
          <span className="min-w-0 truncate font-mono text-[12.5px] font-medium" style={{ color: t.tokens.variable }}>
            {title}
          </span>
        )}
        <span className="ml-auto shrink-0 font-mono text-[11px] tabular-nums" style={{ color: t.tokens.comment }}>
          {lines.length} {lines.length === 1 ? 'line' : 'lines'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label={copied ? 'Copied' : 'Copy code'}
          className="flex h-7 shrink-0 items-center gap-1.5 rounded-lg px-2 text-[11.5px] font-semibold transition-colors duration-150 active:scale-95 cursor-pointer"
          style={{ color: copied ? t.accent : t.tokens.plain, backgroundColor: copied ? `${t.accent}1A` : 'transparent' }}
          onMouseEnter={(e) => { if (!copied) e.currentTarget.style.backgroundColor = t.light ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.06)' }}
          onMouseLeave={(e) => { if (!copied) e.currentTarget.style.backgroundColor = 'transparent' }}
        >
          {copied ? <Check className="h-3.5 w-3.5" strokeWidth={2.6} /> : <Copy className="h-3.5 w-3.5" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </figcaption>

      {/* Code */}
      <div className="relative">
        <div
          className={`overflow-x-auto py-3 font-mono text-[12.5px] leading-[1.7] sm:text-[13px] select-text no-scrollbar ${
            collapsed ? 'overflow-y-hidden' : 'max-h-[560px] overflow-y-auto'
          }`}
          style={collapsed ? { maxHeight: `calc(${COLLAPSE_AFTER} * 1.7em + 0.75rem)` } : undefined}
        >
          <div className="min-w-max">
            {lines.map((line, idx) => (
              <div key={idx} className="flex pr-4">
                {showLineNumbers ? (
                  <span
                    className="sticky left-0 shrink-0 select-none pr-3 text-right tabular-nums"
                    style={{ width: gutterWidth, color: t.gutter, backgroundColor: t.bg, boxSizing: 'content-box', paddingLeft: '0.75rem' }}
                  >
                    {idx + 1}
                  </span>
                ) : (
                  <span className="w-4 shrink-0" />
                )}
                <code className="whitespace-pre" style={{ color: t.tokens.plain }}>
                  {line ? tokenizeLine(line, language, t.tokens) : ' '}
                </code>
              </div>
            ))}
          </div>
        </div>

        {collapsed && (
          <div
            className="absolute inset-x-0 bottom-0 flex h-20 items-end justify-center pb-2.5"
            style={{ background: `linear-gradient(to bottom, ${t.bg}00, ${t.bg}E6 55%, ${t.bg})` }}
          >
            <button
              type="button"
              onClick={() => setIsExpanded(true)}
              className="flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition-transform active:scale-95 cursor-pointer"
              style={{ color: t.tokens.variable, backgroundColor: t.bar, boxShadow: `inset 0 0 0 1px ${t.border}, 0 4px 14px rgba(0,0,0,${t.light ? 0.08 : 0.35})` }}
            >
              Show all {lines.length} lines
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {isCollapsible && isExpanded && (
        <button
          type="button"
          onClick={() => setIsExpanded(false)}
          className="flex w-full items-center justify-center gap-1.5 py-2 text-[11.5px] font-semibold cursor-pointer"
          style={{ color: t.tokens.comment, borderTop: `1px solid ${t.border}` }}
        >
          <ChevronDown className="h-3.5 w-3.5 rotate-180" />
          Collapse
        </button>
      )}
    </figure>
  )
}

// Compact preview of a snippet attached to a post that is still being written
export function SnippetAttachment({
  snippet, onEdit, onRemove, className = '',
}: {
  snippet: { code: string; language: string; theme?: string; title?: string }
  onEdit: () => void
  onRemove: () => void
  className?: string
}) {
  const t = resolveTheme(snippet.theme)
  const lines = snippet.code.split('\n')
  const shown = lines.slice(0, 3)
  return (
    <div
      className={`group relative w-full overflow-hidden rounded-[14px] text-left [contain:inline-size] ${className}`}
      style={{ backgroundColor: t.bg, boxShadow: `inset 0 0 0 1px ${t.border}` }}
    >
      <div className="flex h-9 items-center gap-2 pl-3 pr-1" style={{ backgroundColor: t.bar, borderBottom: `1px solid ${t.border}` }}>
        <LangBadge language={snippet.language} light={t.light} />
        {snippet.title && (
          <span className="min-w-0 truncate font-mono text-[12px] font-medium" style={{ color: t.tokens.variable }}>{snippet.title}</span>
        )}
        <span className="ml-auto shrink-0 font-mono text-[11px] tabular-nums" style={{ color: t.tokens.comment }}>
          {lines.length} {lines.length === 1 ? 'line' : 'lines'}
        </span>
        <button
          type="button"
          onClick={onEdit}
          className="h-7 shrink-0 rounded-lg px-2.5 text-[12px] font-semibold cursor-pointer"
          style={{ color: t.accent }}
        >
          Edit
        </button>
        <button
          type="button"
          onClick={onRemove}
          aria-label="Remove code snippet"
          className="grid h-7 w-7 shrink-0 place-items-center rounded-lg cursor-pointer"
          style={{ color: t.tokens.comment }}
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
      <button type="button" onClick={onEdit} className="block w-full cursor-pointer overflow-hidden px-3 py-2 text-left font-mono text-[12px] leading-[1.65]">
        {shown.map((line, i) => (
          <div key={i} className="truncate whitespace-pre" style={{ color: t.tokens.plain }}>
            {line ? tokenizeLine(line, snippet.language, t.tokens) : ' '}
          </div>
        ))}
        {lines.length > 3 && <div style={{ color: t.tokens.comment }}>…</div>}
      </button>
    </div>
  )
}
