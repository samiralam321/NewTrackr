'use client'

import { useCallback, useImperativeHandle, useLayoutEffect, useRef, useState } from "react"
import { X, ExternalLink, Calendar, MapPin, Award, Bookmark, Users } from "lucide-react"
import type { Opportunity } from "@/lib/opportunities/types"
import { computeDaysRemaining } from "@/lib/opportunities/validators"
import { BottomSheet } from "@/components/ui/smooth-sheet"
import { OpportunityLogo } from "./opportunity-logo"

export type OpportunityCardHandle = {
  open: (o: Opportunity) => void
  /** Makes the closed card ready with a listing, before the first tap */
  prepare: (o: Opportunity) => void
}

function fullDate(iso: string, withTime: boolean) {
  const d = new Date(iso)
  return d.toLocaleString('en-IN', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  })
}

/**
 * Slides up from the bottom on phones, a card in the middle on larger screens. Which listing it shows is kept here and
 * not in the feed: opening it must not redraw the whole list while the card is sliding.
 */
export function OpportunityDetailModal({ ref, isSaved, onToggleBookmark }: {
  ref: React.Ref<OpportunityCardHandle>
  isSaved: (o: Opportunity) => boolean
  onToggleBookmark: (o: Opportunity, fromCard: boolean) => void
}) {
  // The listing stays while the card slides away
  const [o, setOpportunity] = useState<Opportunity | null>(null)
  const [open, setOpen] = useState(false)
  const onClose = useCallback(() => setOpen(false), [])
  useImperativeHandle(ref, () => ({
    open: next => { setOpportunity(next); setOpen(true) },
    prepare: next => setOpportunity(now => now ?? next),
  }), [])

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      label={o?.title ?? "Opportunity"}
      zIndex={9999}
      warm={!!o}
      className="sheet-card flex flex-col max-h-[92dvh] md:inset-0 md:m-auto md:h-fit md:w-full md:max-w-[600px] md:max-h-[86vh] md:rounded-2xl"
    >
      {o && <Listing o={o} isBookmarked={isSaved(o)} onClose={onClose} onToggleBookmark={onToggleBookmark} />}
    </BottomSheet>
  )
}

function Listing({ o, isBookmarked, onClose, onToggleBookmark }: {
  o: Opportunity
  isBookmarked: boolean
  onClose: () => void
  onToggleBookmark: (o: Opportunity, fromCard: boolean) => void
}) {
  // The card is used again for the next listing: that one starts at its top
  const scroll = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { if (scroll.current) scroll.current.scrollTop = 0 }, [o.id])

  const days = computeDaysRemaining(o.registration_deadline)
  const isContest = !!o.start_date && o.start_date === o.registration_deadline
  const reward = o.stipend || o.prize_pool
  const deadlineLabel = o.deadline_estimated ? 'Posted' : isContest ? 'Starts' : 'Apply by'
  const urgency = o.deadline_estimated ? null : days <= 0 ? 'Today' : days === 1 ? 'Tomorrow' : days <= 7 ? `In ${days} days` : null

  return (
    <>
      <div className="shrink-0 flex items-start gap-3 px-5 pt-2.5 md:pt-4 pb-4 border-b border-[#eff3f4] dark:border-[#2f3336]">
        <OpportunityLogo key={o.id} src={o.organizer_logo} url={o.official_url} alt={o.organizer} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="text-[14px] text-[#536471] dark:text-[#71767b] truncate">
            <span className="font-bold text-[#0f1419] dark:text-[#e7e9ea]">{o.organizer}</span>{o.source_name !== o.organizer && <> · {o.source_name}</>}
          </p>
          <h2 className="mt-0.5 text-[19px] font-extrabold leading-tight text-[#0f1419] dark:text-[#e7e9ea] text-pretty">{o.title}</h2>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="grid place-items-center w-9 h-9 -mr-1.5 rounded-full text-[#0f1419] dark:text-[#e7e9ea] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] shrink-0 cursor-pointer">
          <X className="w-5 h-5" />
        </button>
      </div>

      <div ref={scroll} data-sheet-scroll className="min-h-0 overflow-y-auto overscroll-contain flex-1 px-5 py-4 space-y-5 text-[15px] leading-relaxed text-[#0f1419] dark:text-[#e7e9ea]">
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
          <div className="flex gap-2.5">
            <Calendar className="w-[18px] h-[18px] mt-0.5 text-[#536471] shrink-0" />
            <div>
              <dt className="text-[13px] text-[#536471] dark:text-[#71767b]">{deadlineLabel}</dt>
              <dd className="font-semibold">
                {o.deadline_estimated ? fullDate(o.created_at, false) : fullDate(o.registration_deadline, isContest || o.source_name !== 'Unstop')}
                {urgency && <span className="ml-1.5 text-[#f4212e]">({urgency})</span>}
              </dd>
            </div>
          </div>
          <div className="flex gap-2.5">
            <MapPin className="w-[18px] h-[18px] mt-0.5 text-[#536471] shrink-0" />
            <div>
              <dt className="text-[13px] text-[#536471] dark:text-[#71767b]">Where</dt>
              <dd className="font-semibold">{o.location}</dd>
            </div>
          </div>
          {reward && (
            <div className="flex gap-2.5">
              <Award className="w-[18px] h-[18px] mt-0.5 text-[#00875a] shrink-0" />
              <div>
                <dt className="text-[13px] text-[#536471] dark:text-[#71767b]">{o.stipend ? 'Stipend' : 'Prizes'}</dt>
                <dd className="font-semibold text-[#00875a] dark:text-emerald-400">{reward}</dd>
              </div>
            </div>
          )}
          <div className="flex gap-2.5">
            <Users className="w-[18px] h-[18px] mt-0.5 text-[#536471] shrink-0" />
            <div>
              <dt className="text-[13px] text-[#536471] dark:text-[#71767b]">Who can apply</dt>
              <dd className="font-semibold">{o.eligibility}</dd>
            </div>
          </div>
        </dl>

        <section>
          <h3 className="text-[16px] font-bold mb-1">About</h3>
          <p className="whitespace-pre-line text-[#0f1419]/85 dark:text-[#e7e9ea]/80">{o.full_description || o.description}</p>
        </section>

        {o.skills.length > 0 && (
          <section>
            <h3 className="text-[16px] font-bold mb-2">Skills and themes</h3>
            <ul className="flex flex-wrap gap-1.5">
              {o.skills.map(s => (
                <li key={s} className="px-3 py-1 rounded-full text-[13.5px] font-medium bg-[#eff3f4] dark:bg-[#202327] text-[#0f1419] dark:text-[#e7e9ea]">{s}</li>
              ))}
            </ul>
          </section>
        )}

        <p className="text-[13px] text-[#536471] dark:text-[#71767b]">
          {o.source_name !== o.organizer && `Listed on ${o.source_name}. `}{o.deadline_estimated && "No closing date was given, so apply early. "}Check details and rules on the official page before applying.
        </p>
      </div>

      <div className="shrink-0 flex items-center gap-2 px-5 py-3 border-t border-[#eff3f4] dark:border-[#2f3336]">
        <button
          type="button"
          onClick={() => onToggleBookmark(o, true)}
          aria-pressed={isBookmarked}
          className={`inline-flex items-center gap-2 h-11 px-4 rounded-full border text-[15px] font-bold transition-colors cursor-pointer ${
            isBookmarked ? 'border-violet-600 text-violet-600 bg-violet-50 dark:bg-violet-950/40' : 'border-[#cfd9de] dark:border-[#536471] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
          }`}
        >
          <Bookmark className={`w-[18px] h-[18px] ${isBookmarked ? 'fill-current' : ''}`} /> {isBookmarked ? 'Saved' : 'Save'}
        </button>
        <a
          href={o.application_url}
          target="_blank"
          rel="noopener noreferrer"
          className="ml-auto flex-1 sm:flex-none inline-flex items-center justify-center gap-2 h-11 px-6 rounded-full bg-violet-600 hover:bg-violet-700 text-white text-[15px] font-bold transition-colors"
        >
          {isContest ? 'Register' : 'Apply'} {o.source_name !== o.organizer ? `on ${o.source_name}` : 'now'} <ExternalLink className="w-4 h-4" />
        </a>
      </div>
    </>
  )
}
