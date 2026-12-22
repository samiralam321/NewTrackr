'use client'

import { BottomSheet } from "@/components/ui/smooth-sheet"

const REPORT_REASONS = ["Spam or scam", "Harassment or bullying", "Hate speech", "Sexual content", "Shares private information", "Something else"]
const title = "text-[19px] leading-6 font-extrabold text-[#0f1419] dark:text-[#e7e9ea]"

/** One question, one button. Tapping outside, swiping down or Back means no. A card in the middle on desktop. */
export function ConfirmSheet({ open, onClose, heading, body, action, onConfirm, zIndex }: {
  open: boolean
  onClose: () => void
  heading: string
  body: string
  action: string
  onConfirm: () => void
  zIndex?: number
}) {
  return (
    <BottomSheet open={open} onClose={onClose} label={heading} zIndex={zIndex} className="md:w-[380px] md:mx-auto md:bottom-[38vh] md:rounded-[20px]">
      <div className="px-5 pt-1.5 pb-4">
        <p className={title}>{heading}</p>
        <p className="mt-1 mb-4 text-[15px] leading-5 text-[#536471] dark:text-[#71767b]">{body}</p>
        <button type="button" onClick={onConfirm} className="w-full h-12 rounded-full bg-[#f4212e] text-white text-[16px] font-bold cursor-pointer active:scale-[0.98] transition-transform">{action}</button>
      </div>
    </BottomSheet>
  )
}

/** Pick a reason and it is sent: no typing, no second button */
export function ReportSheet({ open, onClose, label, onPick, zIndex }: { open: boolean; onClose: () => void; label: string; onPick: (reason: string) => void; zIndex?: number }) {
  return (
    <BottomSheet open={open} onClose={onClose} label={label} zIndex={zIndex} className="md:w-[420px] md:mx-auto md:bottom-[26vh] md:rounded-[20px]">
      <p className={`px-5 pt-1.5 ${title}`}>What&apos;s wrong with it?</p>
      <p className="px-5 pt-0.5 pb-1.5 text-[14px] text-[#536471] dark:text-[#71767b]">Your report is private.</p>
      <div className="pb-2.5">
        {REPORT_REASONS.map(r => (
          <button key={r} type="button" onClick={() => onPick(r)} className="block w-full h-12 px-5 text-left text-[16px] font-medium text-[#0f1419] dark:text-[#e7e9ea] cursor-pointer hover:bg-black/[0.03] dark:hover:bg-white/[0.05] active:bg-black/[0.05] dark:active:bg-white/[0.08]">{r}</button>
        ))}
      </div>
    </BottomSheet>
  )
}
