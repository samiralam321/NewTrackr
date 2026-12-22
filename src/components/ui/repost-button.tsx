'use client'

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { BarChart2, PenLine, Repeat2 } from 'lucide-react'
import { ActionTooltip } from '@/components/ui/action-tooltip'
import { BottomSheet } from '@/components/ui/smooth-sheet'
import { layoutWidth, pageZoom, subscribeLayoutWidth } from '@/lib/layout-width'
import { openQuote, openRepostActivity, setRepost } from '@/lib/reposts'
import type { Post } from '@/lib/supabase/types'

const compact = (n: number) => (n < 1000 ? String(n) : new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n))

/** Repost and Quote, as on X: one green button with a menu (a sheet on phones, a popover on desktop). */
export function RepostButton({ post, currentUserId }: { post: Post; currentUserId: string | null }) {
  const [open, setOpen] = useState(false)
  const [pop, setPop] = useState(false)
  const isPhone = useSyncExternalStore(subscribeLayoutWidth, () => layoutWidth() < 768, () => false)
  const buttonRef = useRef<HTMLButtonElement>(null)

  const reposted = !!post.user_has_reposted
  const count = (post.reposts_count || 0) + (post.quotes_count || 0)

  const run = (action: () => void) => {
    setOpen(false)
    if (!currentUserId) { window.location.href = '/auth'; return }
    action()
  }

  const items: MenuItem[] = [
    {
      key: 'repost',
      label: reposted ? 'Undo repost' : 'Repost',
      hint: reposted ? 'Remove it from your profile' : 'Share it with your followers',
      icon: Repeat2,
      tone: reposted ? 'danger' : 'repost',
      onSelect: () => run(() => { setPop(!reposted); setRepost(post, currentUserId!, !reposted) }),
    },
    { key: 'quote', label: 'Quote', hint: 'Add your own thoughts on top', icon: PenLine, tone: 'quote', onSelect: () => run(() => openQuote(post)) },
  ]
  if (count > 0) {
    items.push({ key: 'view', label: 'View reposts and quotes', hint: 'See who shared it', icon: BarChart2, tone: 'plain', onSelect: () => run(() => openRepostActivity(post.id, post.reposts_count ? 'reposts' : 'quotes')) })
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={e => { e.stopPropagation(); setOpen(v => !v) }}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${reposted ? 'Reposted' : 'Repost or quote'}, ${count} ${count === 1 ? 'share' : 'shares'}`}
        className={`flex items-center gap-1.5 text-[14px] font-medium transition-colors cursor-pointer group/btn select-none ${
          reposted ? 'text-[#00ba7c]' : 'text-[#536471] dark:text-[#71767b] hover:text-[#00ba7c] dark:hover:text-[#00ba7c]'
        }`}
      >
        <ActionTooltip label="Repost" disabled={open}>
          <span className="p-2 rounded-full group-hover/btn:bg-[#00ba7c]/10 transition-colors block">
            <Repeat2
              className={`w-[19px] h-[19px] ${pop && reposted ? 'repost-pop' : ''}`}
              strokeWidth={reposted ? 2.6 : 2.2}
              onAnimationEnd={() => setPop(false)}
            />
          </span>
        </ActionTooltip>
        <span className="relative overflow-hidden h-[18px] min-w-[12px] leading-[18px] tabular-nums text-left">
          <span key={count} className={pop ? 'repost-count block' : 'block'}>{compact(count)}</span>
        </span>
      </button>

      {isPhone ? (
        <BottomSheet open={open} onClose={() => setOpen(false)} label="Repost or quote">
          <div className="px-2 pt-1 pb-2" role="menu" onClick={e => e.stopPropagation()}>
            {items.map(item => <SheetRow key={item.key} item={item} />)}
          </div>
          <div className="px-4 pb-3">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="w-full h-12 rounded-full border border-[#cfd9de] dark:border-[#536471] text-[16px] font-bold text-[#0f1419] dark:text-[#e7e9ea] active:bg-black/[0.04] dark:active:bg-white/[0.06]"
            >
              Cancel
            </button>
          </div>
        </BottomSheet>
      ) : open && <Popover items={items} anchor={buttonRef} onClose={() => setOpen(false)} />}
    </>
  )
}

type MenuItem = {
  key: string
  label: string
  hint: string
  icon: typeof Repeat2
  tone: 'repost' | 'quote' | 'danger' | 'plain'
  onSelect: () => void
}

const TONES = {
  repost: 'bg-[#00ba7c]/10 text-[#00a36c] dark:text-[#00ba7c]',
  quote: 'bg-violet-600/10 text-violet-600 dark:text-violet-400',
  danger: 'bg-[#f4212e]/10 text-[#f4212e]',
  plain: 'bg-[#536471]/10 text-[#536471] dark:text-[#8b98a5]',
}

function SheetRow({ item }: { item: MenuItem }) {
  const Icon = item.icon
  return (
    <button
      type="button"
      role="menuitem"
      onClick={item.onSelect}
      className="w-full flex items-center gap-3.5 px-3 h-[62px] rounded-2xl text-left active:bg-black/[0.04] dark:active:bg-white/[0.06]"
    >
      <span className={`w-10 h-10 rounded-full grid place-items-center shrink-0 ${TONES[item.tone]}`}><Icon className="w-5 h-5" strokeWidth={2.2} /></span>
      <span className="min-w-0">
        <span className={`block text-[16px] leading-5 font-bold ${item.tone === 'danger' ? 'text-[#f4212e]' : 'text-[#0f1419] dark:text-[#e7e9ea]'}`}>{item.label}</span>
        <span className="block text-[13px] leading-[18px] text-[#536471] dark:text-[#71767b] truncate">{item.hint}</span>
      </span>
    </button>
  )
}

/** Drawn on top of the page, so a list's edge can never cut it off. Opens upwards when there is no room below. */
function Popover({ items, anchor, onClose }: { items: MenuItem[]; anchor: React.RefObject<HTMLButtonElement | null>; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const el = ref.current, a = anchor.current?.getBoundingClientRect()
    if (!el || !a) return
    const z = pageZoom(), h = el.offsetHeight * z, w = el.offsetWidth * z
    const below = a.bottom + h + 12 < window.innerHeight
    el.style.top = `${(below ? a.bottom + 2 : a.top - h - 2) / z}px`
    el.style.left = `${Math.max(8, Math.min(a.left - 4, window.innerWidth - w - 8)) / z}px`
    el.style.transformOrigin = below ? 'top left' : 'bottom left'
    el.querySelector('button')?.focus({ preventScroll: true })
  }, [anchor])

  useEffect(() => {
    const button = anchor.current
    const outside = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node) && !button?.contains(e.target as Node)) onClose()
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { onClose(); button?.focus() }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
      e.preventDefault()
      const all = [...(ref.current?.querySelectorAll('button') ?? [])]
      const i = all.indexOf(document.activeElement as HTMLButtonElement)
      all[(i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length]?.focus()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', key)
    window.addEventListener('scroll', onClose, true)
    window.addEventListener('resize', onClose)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', key)
      window.removeEventListener('scroll', onClose, true)
      window.removeEventListener('resize', onClose)
    }
  }, [anchor, onClose])

  return createPortal(
    <div
      ref={ref}
      role="menu"
      onClick={e => e.stopPropagation()}
      className="fixed z-[300] min-w-[210px] py-1.5 rounded-2xl overflow-hidden bg-white dark:bg-black shadow-[0_0_15px_rgba(101,119,134,0.2),0_0_3px_1px_rgba(101,119,134,0.15)] dark:shadow-[0_0_15px_rgba(255,255,255,0.12),0_0_3px_1px_rgba(255,255,255,0.08)] animate-in fade-in zoom-in-95 duration-100"
    >
      {items.map(({ key, label, icon: Icon, tone, onSelect }) => (
        <button
          key={key}
          type="button"
          role="menuitem"
          onClick={onSelect}
          className={`w-full flex items-center gap-3 px-4 py-2.5 text-left text-[15px] font-bold whitespace-nowrap cursor-pointer outline-none hover:bg-[#f7f9f9] dark:hover:bg-[#16181c] focus-visible:bg-[#f7f9f9] dark:focus-visible:bg-[#16181c] ${
            tone === 'danger' ? 'text-[#f4212e]' : 'text-[#0f1419] dark:text-[#e7e9ea]'
          }`}
        >
          <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={2.2} />
          {label}
        </button>
      ))}
    </div>,
    document.body
  )
}
