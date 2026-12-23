'use client'

/** The finished profile as a card you can hold: it spins in, follows the finger or the mouse, and catches the light. */

import { useEffect, useRef } from "react"
import { GraduationCap, Link2 } from "lucide-react"
import { Berry, ProfileBanner } from "@/components/profile/profile-banners"
import type { Person } from "@/lib/onboarding"
import { smallImage } from "@/lib/small-image"
import { getUserHandle } from "@/lib/utils/user"

const CREW: { x: number; w: number; lift: number; body: [string, string, string] }[] = [
  { x: 7, w: 58, lift: 0.5, body: ["#FED7AA", "#F97316", "#9A3412"] },
  { x: 24, w: 72, lift: 0.66, body: ["#BBF7D0", "#22C55E", "#14532D"] },
  { x: 44, w: 86, lift: 0.74, body: ["#DDD6FE", "#8B5CF6", "#4C1D95"] },
  { x: 67, w: 70, lift: 0.62, body: ["#FBCFE8", "#EC4899", "#831843"] },
  { x: 85, w: 56, lift: 0.48, body: ["#BAE6FD", "#0EA5E9", "#0C4A6E"] },
]

export function ProfilePass({ person }: { person: Person }) {
  const stage = useRef<HTMLDivElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const shine = useRef<HTMLSpanElement>(null)
  const name = person.full_name?.trim() || "Student"

  useEffect(() => {
    const box = stage.current, el = card.current
    if (!box || !el) return
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { el.style.transform = "none"; return }
    let raf = 0, last = 0
    const begun = performance.now()
    let x = 14, y = -430, vx = 0, vy = 0 // degrees
    let aimX = 0, aimY = 0, busy = false
    const frame = (t: number) => {
      const dt = Math.min(1 / 30, last ? (t - last) / 1000 : 1 / 60)
      last = t
      const s = (t - begun) / 1000
      // Left alone it sways, so that the light keeps moving over it
      const tx = busy ? aimX : Math.sin(s * 0.9) * 3.2, ty = busy ? aimY : Math.sin(s * 0.62) * 7
      const k = s < 1.6 ? 24 : 90, c = s < 1.6 ? 6.6 : 13
      vx += ((tx - x) * k - vx * c) * dt; vy += ((ty - y) * k - vy * c) * dt
      x += vx * dt; y += vy * dt
      el.style.transform = `rotateX(${x.toFixed(2)}deg) rotateY(${y.toFixed(2)}deg)`
      if (shine.current) shine.current.style.transform = `translate3d(${(y * 5.5).toFixed(1)}%,0,0) skewX(-18deg)`
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    const aim = (e: PointerEvent) => {
      const r = box.getBoundingClientRect()
      busy = true
      aimY = Math.max(-1, Math.min(1, (e.clientX - r.x) / r.width * 2 - 1)) * 24
      aimX = -Math.max(-1, Math.min(1, (e.clientY - r.y) / r.height * 2 - 1)) * 16
    }
    const rest = () => { busy = false }
    box.addEventListener("pointermove", aim)
    box.addEventListener("pointerdown", aim)
    box.addEventListener("pointerleave", rest)
    box.addEventListener("pointercancel", rest)
    const lift = (e: PointerEvent) => { if (e.pointerType !== "mouse") rest() }
    box.addEventListener("pointerup", lift)
    return () => {
      cancelAnimationFrame(raf)
      box.removeEventListener("pointermove", aim)
      box.removeEventListener("pointerdown", aim)
      box.removeEventListener("pointerleave", rest)
      box.removeEventListener("pointercancel", rest)
      box.removeEventListener("pointerup", lift)
    }
  }, [])

  const face = "absolute inset-0 rounded-[30px] overflow-hidden [backface-visibility:hidden]"
  return (
    <div ref={stage} className="relative w-full aspect-[320/404] touch-none select-none [perspective:1100px]">
      {CREW.map((c, i) => (
        <span key={i} aria-hidden="true" className="setup-crew absolute top-0" style={{ left: `${c.x}%`, width: c.w, marginLeft: -c.w / 4, "--lift": `${-c.lift * 100}%`, animationDelay: `${1050 + Math.abs(i - 2) * 90}ms` } as React.CSSProperties}>
          <span className="setup-cheer block" style={{ animationDelay: `${1500 + i * 110}ms` }}>
            <svg viewBox="-48 -70 96 118" className="bn-root block w-full h-auto overflow-visible"><Berry uid={`crew${i}`} x={0} y={0} body={c.body} delay={i * 0.3} /></svg>
          </span>
        </span>
      ))}
      <div ref={card} className="setup-pass absolute inset-0 [transform-style:preserve-3d] will-change-transform" style={{ transform: "rotateY(-430deg)" }}>
        <div className={`${face} flex flex-col bg-white dark:bg-[#0c0e10]`}>
          <div className="relative h-[37%] shrink-0"><ProfileBanner banner={person.banner} userId={person.id} className="absolute inset-0" /></div>
          {/* eslint-disable-next-line @next/next/no-img-element -- avatars come from several hosts */}
          <img src={smallImage(person.avatar_url, 384) || `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=7C3AED&color=fff&size=200`} alt="" draggable={false} className="relative -mt-[58px] ml-5 w-[108px] h-[108px] rounded-full object-cover bg-white border-[5px] border-white dark:border-[#0c0e10]" />
          <div className="flex-1 min-h-0 flex flex-col px-6 pt-2 pb-5">
            <p className="truncate text-[27px] leading-8 font-extrabold tracking-[-0.03em] text-[#0f1419] dark:text-[#e7e9ea]">{name}</p>
            <p className="truncate text-[16px] leading-5 text-[#536471] dark:text-[#8b98a5]">{getUserHandle(person)}</p>
            {person.bio?.trim() && <p className="mt-2.5 line-clamp-2 text-[16px] leading-[21px] text-[#0f1419] dark:text-[#e7e9ea]">{person.bio}</p>}
            <div className="mt-auto flex flex-col gap-1.5 text-[14.5px] leading-5 text-[#536471] dark:text-[#8b98a5]">
              {person.college && <span className="flex min-w-0 items-center gap-1.5"><GraduationCap className="w-[18px] h-[18px] shrink-0" aria-hidden="true" /><span className="truncate">{person.college}</span></span>}
              {person.website && <span className="flex min-w-0 items-center gap-1.5"><Link2 className="w-[18px] h-[18px] shrink-0" aria-hidden="true" /><span className="truncate">{person.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}</span></span>}
            </div>
          </div>
          <span ref={shine} aria-hidden="true" className="setup-shine absolute -inset-y-6 left-[8%] w-[34%] pointer-events-none" />
        </div>
        {/* The back, seen while it spins */}
        <div aria-hidden="true" className={`${face} grid place-items-center bg-[#0f1419] [transform:rotateY(180deg)]`}>
          <svg viewBox="-60 -82 120 142" className="w-[52%] h-auto overflow-visible"><Berry uid="passback" x={0} y={0} body={["#DDD6FE", "#8B5CF6", "#4C1D95"]} /></svg>
        </div>
      </div>
    </div>
  )
}
