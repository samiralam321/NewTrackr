import { useId } from "react"

// Trackr's own streak mark. The flame changes with the streak, so it means something at a glance:
// orange to start, red after a week, then the colour of the tick: gold from 30 days, violet from 100.
type Tier = { from: string; to: string; core: string; text: string; label: string }

const TIERS: { min: number; tier: Tier }[] = [
  { min: 100, tier: { from: "#C4B5FD", to: "#7C3AED", core: "#F3E8FF", text: "#8B5CF6", label: "100+ day streak" } },
  { min: 30, tier: { from: "#FDE68A", to: "#F59E0B", core: "#FFFBEB", text: "#D08700", label: "30+ day streak" } },
  { min: 7, tier: { from: "#FF7A45", to: "#E11D48", core: "#FFD0B0", text: "#F43F5E", label: "7+ day streak" } },
  { min: 1, tier: { from: "#FFB020", to: "#FF5A1F", core: "#FFE7A3", text: "#F97316", label: "Streak" } },
]
const COLD: Tier = { from: "#D4D4D8", to: "#A1A1AA", core: "#F4F4F5", text: "#8B98A5", label: "No streak yet" }

export function streakTier(days: number): Tier {
  return TIERS.find(t => days >= t.min)?.tier || COLD
}

export const FLAME_OUTER = "M12 1.8C12.7 4.7 14.8 6.3 16.5 8.2C18.5 10.4 19.7 12.7 19.7 15.3C19.7 19.4 16.3 22.2 12 22.2C7.7 22.2 4.3 19.4 4.3 15.3C4.3 12.8 5.4 10.9 7 9.3C7.3 10.9 8.1 12.1 9.4 12.7C9 8.9 10.2 5.1 12 1.8Z"
export const FLAME_CORE = "M12.1 11.4C13 13.2 15.3 14.4 15.3 17C15.3 19 13.8 20.4 12 20.4C10.2 20.4 8.7 19 8.7 17.2C8.7 15.4 10 14.3 10.8 13.2C11.2 14.1 11.8 14.7 12.5 14.8C12.1 13.7 11.9 12.6 12.1 11.4Z"

export function StreakFlame({ days = 1, className = "h-4 w-4" }: { days?: number; className?: string }) {
  const id = useId().replace(/:/g, "")
  const t = streakTier(days)
  return (
    <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={`sf${id}`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor={t.to} />
          <stop offset="1" stopColor={t.from} />
        </linearGradient>
      </defs>
      <path d={FLAME_OUTER} fill={`url(#sf${id})`} />
      <path d={FLAME_CORE} fill={t.core} />
    </svg>
  )
}

/** Flame + day count, e.g. on a post header. */
export function StreakBadge({ days, className = "", iconClassName = "h-3.5 w-3.5", suffix = "" }: {
  days: number
  className?: string
  iconClassName?: string
  suffix?: string
}) {
  const t = streakTier(days)
  return (
    <span
      className={`inline-flex items-center gap-[3px] font-bold tabular-nums ${className}`}
      style={{ color: t.text }}
      title={`${days}-day streak`}
      aria-label={`${days}-day streak`}
    >
      <StreakFlame days={days} className={iconClassName} />
      {days}{suffix}
    </span>
  )
}
