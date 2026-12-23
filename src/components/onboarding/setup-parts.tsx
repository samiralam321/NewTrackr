'use client'

import { Berry } from "@/components/profile/profile-banners"
import { SETUP_STEPS, type SetupStep } from "@/lib/onboarding"

const PURPLE: [string, string, string] = ["#DDD6FE", "#8B5CF6", "#4C1D95"]

/** The berry that shows the way. It wears the headlamp that lights what is being talked about. */
export function GuideBerry({ happy = false, lamp, uid = "guide", className = "" }: { happy?: boolean; lamp?: React.Ref<SVGCircleElement>; uid?: string; className?: string }) {
  return (
    <span aria-hidden="true" className={`block pointer-events-none ${className}`}>
      <span className={`block origin-bottom ${happy ? "setup-hop" : ""}`}>
        <svg viewBox="-48 -70 96 118" className="bn-root block w-full h-auto overflow-visible">
          <Berry
            uid={uid} x={0} y={0} look body={PURPLE}
            front={
              <>
                <path d="M-38.5 -11 Q0 -27 38.5 -11 L35 -20.5 Q0 -37 -35 -20.5Z" fill="#1B1433" />
                <circle cy="-25" r="11.5" fill="#1B1433" />
                <circle ref={lamp} cy="-25" r="8" fill="#FFF7DB" className="setup-lamp" />
              </>
            }
          />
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
    <span className="inline-flex items-center gap-2.5 text-[15px] leading-5 font-semibold text-white tabular-nums">
      <svg viewBox="0 0 34 26" className="w-[34px] h-[26px]" aria-hidden="true">
        <rect x="0" y="0" width="34" height="11" rx="3.5" {...part("banner")} />
        <circle cx="8.5" cy="12.5" r="7.5" className="setup-ink-fill" />
        <circle cx="8.5" cy="12.5" r="5.5" {...part("photo")} />
        <rect x="18" y="14" width="16" height="3.4" rx="1.7" {...part("details")} />
        <rect x="1" y="21" width="24" height="3.4" rx="1.7" {...part("details")} />
      </svg>
      {at + 1} of {SETUP_STEPS.length}
    </span>
  )
}
