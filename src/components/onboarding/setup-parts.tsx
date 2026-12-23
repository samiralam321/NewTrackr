'use client'

import { Camera, GraduationCap, ImagePlus, Link2 } from "lucide-react"
import { Berry, ProfileBanner } from "@/components/profile/profile-banners"
import { SETUP_STEPS, hasOwnPhoto, type Person, type SetupStep } from "@/lib/onboarding"
import { smallImage } from "@/lib/small-image"
import { getUserHandle } from "@/lib/utils/user"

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

const DASH = "stroke-[#b6c2ca] dark:stroke-[#4d565e] fill-violet-500/[0.05]"
const ICON = "text-[#536471] dark:text-[#8b98a5]"

/**
 * Someone's profile as a pencil outline, with their name already on it. Parts they have are shown for real, so it
 * is a sketch at the start and a finished profile at the end.
 */
export function ProfileSketch({ person, inked = false }: { person: Person; inked?: boolean }) {
  const photo = hasOwnPhoto(person.avatar_url) ? person.avatar_url! : null
  const name = person.full_name?.trim() || "Student"
  const bar = "block h-[9px] rounded-full bg-[#e3e8eb] dark:bg-[#2f3336]"
  const showBanner = !!person.banner || inked
  return (
    <div className={`setup-sketch relative w-full rounded-[26px] bg-white dark:bg-[#0c0e10] ${inked ? "is-inked" : ""}`}>
      <svg aria-hidden="true" className="absolute inset-0 w-full h-full overflow-visible pointer-events-none">
        <rect x="0" y="0" width="100%" height="100%" rx="26" pathLength={1} className="setup-edge fill-none stroke-[#0f1419] dark:stroke-[#e7e9ea]" strokeWidth="2" />
      </svg>

      <div data-setup-banner="" className="setup-part relative h-[124px] sm:h-[142px] m-[7px] rounded-[20px] overflow-hidden" style={{ "--i": 1 } as React.CSSProperties}>
        {showBanner ? (
          <ProfileBanner banner={person.banner} userId={person.id} className="absolute inset-0" />
        ) : (
          <>
            <svg aria-hidden="true" className="absolute inset-0 w-full h-full"><rect x="1" y="1" rx="19" strokeWidth="2" strokeDasharray="7 7" className={DASH} style={{ width: "calc(100% - 2px)", height: "calc(100% - 2px)" }} /></svg>
            <ImagePlus className={`absolute right-5 top-5 w-6 h-6 ${ICON}`} strokeWidth={1.8} aria-hidden="true" />
          </>
        )}
      </div>

      <div data-setup-sketch="photo" className="setup-part absolute left-5 top-[82px] sm:top-[96px] w-[92px] h-[92px] rounded-full bg-white dark:bg-[#0c0e10] p-1" style={{ "--i": 0 } as React.CSSProperties}>
        {photo || inked ? (
          // eslint-disable-next-line @next/next/no-img-element -- avatars come from several hosts
          <img src={smallImage(person.avatar_url, 384) || `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=7C3AED&color=fff&size=200`} alt="" className="w-full h-full rounded-full object-cover bg-white" />
        ) : (
          <>
            <svg aria-hidden="true" viewBox="0 0 84 84" className="w-full h-full"><circle cx="42" cy="42" r="40.5" strokeWidth="2" strokeDasharray="7 7" className={DASH} /></svg>
            <Camera className={`absolute inset-0 m-auto w-6 h-6 ${ICON}`} strokeWidth={1.8} aria-hidden="true" />
          </>
        )}
      </div>

      <div className="px-5 pt-[52px] pb-5">
        <p className="setup-name truncate text-[21px] leading-7 font-extrabold tracking-[-0.02em] text-[#0f1419] dark:text-[#e7e9ea]">{name}</p>
        <p className="truncate text-[15px] leading-5 text-[#536471] dark:text-[#8b98a5]">{getUserHandle(person)}</p>
        <div className="setup-part mt-3 min-h-10" style={{ "--i": 2 } as React.CSSProperties}>
          {person.bio?.trim()
            ? <p className="line-clamp-2 text-[15px] leading-5 text-[#0f1419] dark:text-[#e7e9ea]">{person.bio}</p>
            : !inked && <span className="flex flex-col gap-[11px] pt-[5px]"><span className={`${bar} w-[88%]`} /><span className={`${bar} w-[56%]`} /></span>}
        </div>
        {(person.college || person.website || !inked) && (
          <div className="setup-part mt-3 flex items-center gap-4 min-h-5 text-[14px] leading-5 text-[#536471] dark:text-[#8b98a5]" style={{ "--i": 2.5 } as React.CSSProperties}>
            {(person.college || !inked) && <span className="flex min-w-0 items-center gap-1.5"><GraduationCap className="w-[17px] h-[17px] shrink-0" aria-hidden="true" />{person.college ? <span className="truncate">{person.college}</span> : <span className={`${bar} w-20`} />}</span>}
            {(person.website || !inked) && <span className="flex min-w-0 items-center gap-1.5"><Link2 className="w-[17px] h-[17px] shrink-0" aria-hidden="true" />{person.website ? <span className="truncate">{person.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}</span> : <span className={`${bar} w-14`} />}</span>}
          </div>
        )}
      </div>
    </div>
  )
}
