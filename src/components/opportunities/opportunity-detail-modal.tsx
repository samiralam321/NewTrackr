'use client'

import { useEffect } from "react"
import { X, ExternalLink, Calendar, MapPin, Award, Bookmark, Users } from "lucide-react"
import { motion } from "framer-motion"
import type { Opportunity } from "@/lib/opportunities/types"
import { computeDaysRemaining } from "@/lib/opportunities/validators"
import { OpportunityLogo } from "./opportunity-logo"

interface OpportunityDetailModalProps {
  opportunity: Opportunity | null
  isOpen: boolean
  onClose: () => void
  isBookmarked: boolean
  onToggleBookmark: (oppId: string) => void
}

function fullDate(iso: string, withTime: boolean) {
  const d = new Date(iso)
  return d.toLocaleString('en-IN', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  })
}

/** Bottom sheet on phones, centred dialog on larger screens. */
export function OpportunityDetailModal({ opportunity, isOpen, onClose, isBookmarked, onToggleBookmark }: OpportunityDetailModalProps) {
  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [isOpen, onClose])

  if (!isOpen || !opportunity) return null
  const o = opportunity
  const days = computeDaysRemaining(o.registration_deadline)
  const isContest = !!o.start_date && o.start_date === o.registration_deadline
  const reward = o.stipend || o.prize_pool
  const deadlineLabel = o.deadline_estimated ? 'Posted' : isContest ? 'Starts' : 'Apply by'
  const urgency = o.deadline_estimated ? null : days <= 0 ? 'Today' : days === 1 ? 'Tomorrow' : days <= 7 ? `In ${days} days` : null

  return (
    <div className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center sm:p-6" role="dialog" aria-modal="true" aria-labelledby="opp-title">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={onClose} className="absolute inset-0 bg-black/50" />

      <motion.div
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', damping: 30, stiffness: 340 }}
        className="relative z-10 w-full sm:max-w-[600px] max-h-[92dvh] sm:max-h-[86vh] flex flex-col bg-white dark:bg-black rounded-t-3xl sm:rounded-2xl sm:border sm:border-[#eff3f4] dark:sm:border-[#2f3336] shadow-2xl overflow-hidden"
      >
        <div className="sm:hidden mx-auto mt-2.5 h-1 w-10 rounded-full bg-[#cfd9de] dark:bg-[#333639]" aria-hidden="true" />

        <div className="flex items-start gap-3 px-5 pt-4 pb-4 border-b border-[#eff3f4] dark:border-[#2f3336]">
          <OpportunityLogo src={o.organizer_logo} url={o.official_url} alt={o.organizer} size="lg" />
          <div className="min-w-0 flex-1">
            <p className="text-[14px] text-[#536471] dark:text-[#71767b] truncate">
              <span className="font-bold text-[#0f1419] dark:text-[#e7e9ea]">{o.organizer}</span>{o.source_name !== o.organizer && <> · {o.source_name}</>}
            </p>
            <h2 id="opp-title" className="mt-0.5 text-[19px] font-extrabold leading-tight text-[#0f1419] dark:text-[#e7e9ea] text-pretty">{o.title}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="grid place-items-center w-9 h-9 -mr-1.5 rounded-full text-[#0f1419] dark:text-[#e7e9ea] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] shrink-0 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto overscroll-contain flex-1 px-5 py-4 space-y-5 text-[15px] leading-relaxed text-[#0f1419] dark:text-[#e7e9ea]">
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

        <div className="flex items-center gap-2 px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] border-t border-[#eff3f4] dark:border-[#2f3336]">
          <button
            type="button"
            onClick={() => onToggleBookmark(o.id)}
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
      </motion.div>
    </div>
  )
}
