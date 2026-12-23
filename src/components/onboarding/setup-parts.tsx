'use client'

import { Berry } from "@/components/profile/profile-banners"
import { SETUP_STEPS, type SetupStep } from "@/lib/onboarding"

const PURPLE: [string, string, string] = ["#DDD6FE", "#8B5CF6", "#4C1D95"]

/** The berry that shows the way. It looks over the edge of whatever it stands behind. */
export function GuideBerry({ happy = false, className = "" }: { happy?: boolean; className?: string }) {
  return (
    <span aria-hidden="true" className={`block pointer-events-none ${className}`}>
      <span className={`block ${happy ? "setup-hop" : ""}`}>
        <svg viewBox="-48 -70 96 118" className="bn-root block w-full h-auto overflow-visible">
          <Berry uid="guide" x={0} y={0} look={!happy} body={PURPLE} />
        </svg>
      </span>
    </span>
  )
}

/** Progress, drawn as the profile itself: banner, photo, words. A part is filled in when it is done. */
export function ProgressGlyph({ did, step }: { did: SetupStep[]; step: SetupStep }) {
  const at = SETUP_STEPS.indexOf(step)
  const part = (s: SetupStep) => ({ className: `setup-glyph ${s === step && !did.includes(s) ? "is-now" : ""}`, fill: "#fff", fillOpacity: did.includes(s) ? 1 : 0.28 })
  return (
    <span className="inline-flex items-center gap-2 text-[13px] leading-4 font-semibold text-white/90 tabular-nums">
      <svg viewBox="0 0 34 26" className="w-[34px] h-[26px]" aria-hidden="true">
        <rect x="0" y="0" width="34" height="11" rx="3.5" {...part("banner")} />
        <circle cx="8.5" cy="12.5" r="7.5" className="fill-violet-600" />
        <circle cx="8.5" cy="12.5" r="5.5" {...part("photo")} />
        <rect x="18" y="14" width="16" height="3.4" rx="1.7" {...part("details")} />
        <rect x="1" y="21" width="24" height="3.4" rx="1.7" {...part("details")} />
      </svg>
      {at + 1} of {SETUP_STEPS.length}
    </span>
  )
}
