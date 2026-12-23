"use client"

import { useEffect, useId, useRef, useState, type ReactNode } from "react"

/*
 * Profile banners: quiet, minimal scenes, each with one Trackr berry character in it.
 * Everything is drawn in a 600×200 box and cropped to fit (phones ≈ 3:1, desktop wider).
 * The character always sits on the right, because the profile photo covers the bottom-left.
 * Motion lives in globals.css (bn-*) and switches off for people who prefer reduced motion.
 */

const INK = "#1B1433"
type Palette = [light: string, mid: string, dark: string]

export function Berry({
  uid, x, y, s = 1, body, sleepy = false, look = false, delay = 0, children, front,
}: {
  uid: string; x: number; y: number; s?: number; body: Palette
  sleepy?: boolean; look?: boolean; delay?: number; children?: ReactNode; front?: ReactNode
}) {
  const g = `${uid}-b${x}${y}`
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx="0" cy="46" rx="30" ry="5" fill="#000" opacity="0.13" className="bn-shadow" style={{ animationDelay: `${delay}s` }} />
      <g className="bn-bob" style={{ animationDelay: `${delay}s` }}>
        <defs>
          <radialGradient id={g} cx="0.36" cy="0.3" r="0.85">
            <stop offset="0" stopColor={body[0]} />
            <stop offset="0.55" stopColor={body[1]} />
            <stop offset="1" stopColor={body[2]} />
          </radialGradient>
        </defs>
        {children}
        {/* sprout */}
        <path d="M0 -38 Q1 -46 0 -52" stroke="#166534" strokeWidth="3" strokeLinecap="round" fill="none" />
        <g className="bn-sway">
          <path d="M0 -50 C-6 -62 -22 -62 -26 -54 C-18 -48 -8 -47 0 -50Z" fill="#4ADE80" stroke="#166534" strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M0 -50 C6 -62 22 -62 26 -54 C18 -48 8 -47 0 -50Z" fill="#22C55E" stroke="#166534" strokeWidth="2.4" strokeLinejoin="round" />
        </g>
        {/* body */}
        <circle r="40" fill={`url(#${g})`} stroke={INK} strokeWidth="3" />
        <ellipse cx="-15" cy="-19" rx="10" ry="5.5" fill="#fff" opacity="0.5" transform="rotate(-28 -15 -19)" />
        {/* face */}
        {sleepy ? (
          <g stroke={INK} strokeWidth="3" strokeLinecap="round" fill="none">
            <path d="M-19 -1 Q-13 4 -7 -1" />
            <path d="M7 -1 Q13 4 19 -1" />
          </g>
        ) : (
          <g className="bn-blink" style={{ animationDelay: `${delay + 1.3}s` }}>
            <g className={look ? "bn-look" : undefined}>
              <ellipse cx="-13" cy="-2" rx="5" ry="6" fill={INK} />
              <ellipse cx="13" cy="-2" rx="5" ry="6" fill={INK} />
              <circle cx="-11" cy="-4.5" r="1.9" fill="#fff" />
              <circle cx="15" cy="-4.5" r="1.9" fill="#fff" />
            </g>
          </g>
        )}
        <ellipse cx="-25" cy="9" rx="6" ry="3.5" fill="#FB7185" opacity="0.45" />
        <ellipse cx="25" cy="9" rx="6" ry="3.5" fill="#FB7185" opacity="0.45" />
        {sleepy
          ? <ellipse cx="0" cy="13" rx="3" ry="2.4" fill={INK} opacity="0.8" />
          : <path d="M-7 11 Q0 18 7 11" stroke={INK} strokeWidth="3" strokeLinecap="round" fill="none" />}
        {front}
      </g>
    </g>
  )
}

function Scene({ children, label }: { children: ReactNode; label: string }) {
  return (
    <svg viewBox="0 0 600 200" preserveAspectRatio="xMidYMid slice" className="block h-full w-full" role="img" aria-label={label}>
      {children}
    </svg>
  )
}

function Dawn({ uid }: { uid: string }) {
  return (
    <Scene label="Sunrise banner">
      <defs>
        <linearGradient id={`${uid}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFF7ED" />
          <stop offset="1" stopColor="#FFD9C7" />
        </linearGradient>
      </defs>
      <rect width="600" height="200" fill={`url(#${uid}-sky)`} />
      <circle cx="455" cy="160" r="92" fill="#FFC9A8" opacity="0.45" className="bn-pulse" />
      <circle cx="455" cy="160" r="66" fill="#FFB088" opacity="0.7" />
      <g className="bn-glide" stroke="#C2410C" strokeWidth="2.2" strokeLinecap="round" fill="none" opacity="0.55">
        <path d="M300 48 q6 -6 12 0 q6 -6 12 0" />
        <path d="M335 66 q5 -5 10 0 q5 -5 10 0" />
      </g>
      <path d="M0 176 C120 150 260 162 360 170 C450 177 520 160 600 158 L600 200 L0 200Z" fill="#FFE4D4" />
      <Berry uid={uid} x={455} y={128} s={0.82} body={["#FFE4D6", "#FB923C", "#C2410C"]} />
    </Scene>
  )
}

function Midnight({ uid }: { uid: string }) {
  const stars = [[40, 30], [110, 70], [170, 24], [240, 56], [300, 22], [350, 84], [390, 40], [560, 110], [585, 30], [80, 120], [210, 110], [520, 150]]
  return (
    <Scene label="Night sky banner">
      <defs>
        <linearGradient id={`${uid}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0B1026" />
          <stop offset="1" stopColor="#272361" />
        </linearGradient>
      </defs>
      <rect width="600" height="200" fill={`url(#${uid}-sky)`} />
      {stars.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 1.8 : 1.2} fill="#E0E7FF" className="bn-twinkle" style={{ animationDelay: `${(i * 0.37) % 3}s` }} />
      ))}
      <mask id={`${uid}-moon`}>
        <rect width="600" height="200" fill="#fff" />
        <circle cx="541" cy="45" r="17" fill="#000" />
      </mask>
      <circle cx="530" cy="52" r="20" fill="#FDE68A" mask={`url(#${uid}-moon)`} />
      <circle cx="530" cy="52" r="30" fill="#FDE68A" opacity="0.08" mask={`url(#${uid}-moon)`} />
      {["z", "z", "Z"].map((t, i) => (
        <text key={i} x={488 + i * 10} y={104 - i * 12} fontSize={11 + i * 3} fontWeight="700" fill="#C7D2FE" fontFamily="ui-rounded, system-ui, sans-serif" className="bn-rise" style={{ animationDelay: `${i * 0.9}s` }}>{t}</text>
      ))}
      <g className="bn-drift">
        <path d="M388 178 a22 22 0 0 1 34 -16 a26 26 0 0 1 48 -4 a20 20 0 0 1 30 20 Z" fill="#3F3A8C" opacity="0.9" />
      </g>
      <Berry uid={uid} x={445} y={136} s={0.74} sleepy body={["#C7D2FE", "#6366F1", "#3730A3"]} />
    </Scene>
  )
}

function Orbit({ uid }: { uid: string }) {
  return (
    <Scene label="Space banner">
      <defs>
        <radialGradient id={`${uid}-sky`} cx="0.75" cy="0.4" r="0.9">
          <stop offset="0" stopColor="#5B21B6" />
          <stop offset="1" stopColor="#1E0B3B" />
        </radialGradient>
      </defs>
      <rect width="600" height="200" fill={`url(#${uid}-sky)`} />
      {[[60, 40], [150, 90], [260, 30], [330, 120], [570, 170], [590, 60], [210, 160]].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="1.4" fill="#fff" className="bn-twinkle" style={{ animationDelay: `${i * 0.5}s` }} />
      ))}
      <g transform="translate(300 62)">
        <circle r="22" fill="#C4B5FD" />
        <circle cx="-7" cy="-6" r="6" fill="#DDD6FE" />
        <ellipse rx="38" ry="9" fill="none" stroke="#F0ABFC" strokeWidth="3" transform="rotate(-18)" opacity="0.85" />
      </g>
      <g className="bn-float">
        <Berry
          uid={uid} x={468} y={104} s={0.8} body={["#FBCFE8", "#EC4899", "#9D174D"]} delay={0.4}
          front={<circle r="50" fill="#fff" fillOpacity="0.08" stroke="#fff" strokeOpacity="0.55" strokeWidth="2.5" />}
        />
      </g>
    </Scene>
  )
}

function Meadow({ uid }: { uid: string }) {
  return (
    <Scene label="Meadow banner">
      <rect width="600" height="200" fill="#EAFBF3" />
      <g className="bn-drift" fill="#fff">
        <path d="M90 52 a16 16 0 0 1 30 -6 a12 12 0 0 1 20 10 a10 10 0 0 1 -2 18 h-48 a11 11 0 0 1 0 -22Z" />
        <path d="M300 34 a12 12 0 0 1 22 -4 a9 9 0 0 1 15 8 a8 8 0 0 1 -2 13 h-36 a8 8 0 0 1 1 -17Z" opacity="0.9" />
      </g>
      <path d="M0 160 C110 128 220 132 330 152 C420 168 520 136 600 130 L600 200 L0 200Z" fill="#BBF7D0" />
      <path d="M0 182 C150 160 300 176 420 172 C500 169 560 160 600 162 L600 200 L0 200Z" fill="#86EFAC" />
      {[[360, 160], [395, 168], [560, 150]].map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <path d="M0 0 v10" stroke="#15803D" strokeWidth="2" />
          <circle r="4" fill={i === 1 ? "#FDE047" : "#F9A8D4"} />
        </g>
      ))}
      <Berry uid={uid} x={478} y={128} s={0.82} look body={["#FECDD3", "#FB7185", "#BE123C"]} />
    </Scene>
  )
}

function Tide({ uid }: { uid: string }) {
  const wave = "M0 0 C25 -8 75 -8 100 0 C125 8 175 8 200 0 C225 -8 275 -8 300 0 C325 8 375 8 400 0 C425 -8 475 -8 500 0 C525 8 575 8 600 0 C625 -8 675 -8 700 0 C725 8 775 8 800 0 L800 60 L0 60Z"
  return (
    <Scene label="Ocean banner">
      <defs>
        <linearGradient id={`${uid}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#F0F9FF" />
          <stop offset="1" stopColor="#BAE6FD" />
        </linearGradient>
      </defs>
      <rect width="600" height="200" fill={`url(#${uid}-sky)`} />
      <circle cx="560" cy="46" r="18" fill="#FDE68A" />
      <g transform="translate(0 150)"><path d={wave} fill="#7DD3FC" className="bn-wave-slow" /></g>
      <g className="bn-tilt">
        <Berry uid={uid} x={455} y={136} s={0.78} body={["#FEF9C3", "#FACC15", "#A16207"]} />
      </g>
      <g transform="translate(0 166)"><path d={wave} fill="#38BDF8" className="bn-wave" /></g>
      <g transform="translate(0 184)"><path d={wave} fill="#0EA5E9" className="bn-wave-fast" /></g>
    </Scene>
  )
}

function Lofi({ uid }: { uid: string }) {
  return (
    <Scene label="Rainy study banner">
      <rect width="600" height="200" fill="#2B1D40" />
      {/* window */}
      <rect x="300" y="26" width="120" height="96" rx="10" fill="#3B2A57" stroke="#55407A" strokeWidth="3" />
      <path d="M360 26 v96 M300 74 h120" stroke="#55407A" strokeWidth="3" />
      <clipPath id={`${uid}-win`}><rect x="302" y="28" width="116" height="92" rx="8" /></clipPath>
      <g clipPath={`url(#${uid}-win)`} stroke="#A78BFA" strokeWidth="1.6" strokeLinecap="round" opacity="0.7">
        {[312, 330, 348, 370, 388, 406].map((x, i) => (
          <path key={x} d={`M${x} 20 l-4 12`} className="bn-rain" style={{ animationDelay: `${(i * 0.23) % 0.9}s` }} />
        ))}
      </g>
      <path d="M0 176 H600" stroke="#4A3766" strokeWidth="3" />
      {["♪", "♫"].map((n, i) => (
        <text key={i} x={520 + i * 16} y={80 + i * 8} fontSize="16" fill="#F0ABFC" className="bn-rise" style={{ animationDelay: `${i * 1.4}s` }}>{n}</text>
      ))}
      <g className="bn-nod">
        <Berry
          uid={uid} x={478} y={128} s={0.8} body={["#DDD6FE", "#8B5CF6", "#4C1D95"]}
          front={
            <g>
              <path d="M-43 -4 C-44 -52 44 -52 43 -4" stroke="#F472B6" strokeWidth="6" strokeLinecap="round" fill="none" />
              <rect x="-50" y="-12" width="13" height="22" rx="6" fill="#F472B6" stroke={INK} strokeWidth="2.5" />
              <rect x="37" y="-12" width="13" height="22" rx="6" fill="#F472B6" stroke={INK} strokeWidth="2.5" />
            </g>
          }
        />
      </g>
    </Scene>
  )
}

function Paper({ uid }: { uid: string }) {
  return (
    <Scene label="Minimal banner">
      <defs>
        <pattern id={`${uid}-dots`} width="18" height="18" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1.2" fill="#D6D3D1" />
        </pattern>
      </defs>
      <rect width="600" height="200" fill="#FAFAF7" />
      <rect width="600" height="200" fill={`url(#${uid}-dots)`} />
      <Berry uid={uid} x={470} y={196} s={1.15} look body={["#EDE9FE", "#A78BFA", "#6D28D9"]} />
    </Scene>
  )
}

function Terminal({ uid }: { uid: string }) {
  return (
    <Scene label="Code banner">
      <rect width="600" height="200" fill="#0B0F0E" />
      <defs>
        <pattern id={`${uid}-grid`} width="24" height="24" patternUnits="userSpaceOnUse">
          <path d="M24 0 H0 V24" fill="none" stroke="#14201C" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width="600" height="200" fill={`url(#${uid}-grid)`} />
      <g fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace" fontSize="15">
        <text x="168" y="54" fill="#4B5F57">{"// daily loop"}</text>
        <text x="168" y="80"><tspan fill="#C4B5FD">while</tspan><tspan fill="#E5E7EB"> (</tspan><tspan fill="#6EE7B7">alive</tspan><tspan fill="#E5E7EB">) {"{"}</tspan></text>
        <text x="190" y="104"><tspan fill="#7DD3FC">learn</tspan><tspan fill="#E5E7EB">(); </tspan><tspan fill="#7DD3FC">ship</tspan><tspan fill="#E5E7EB">();</tspan></text>
        <text x="168" y="128" fill="#E5E7EB">{"}"}</text>
        <rect x="180" y="116" width="8" height="15" fill="#6EE7B7" className="bn-cursor" />
      </g>
      <Berry
        uid={uid} x={478} y={122} s={0.8} body={["#BBF7D0", "#22C55E", "#14532D"]}
        front={
          <g fill="none" stroke={INK} strokeWidth="2.6">
            <rect x="-24" y="-11" width="19" height="16" rx="5" fill="#fff" fillOpacity="0.15" />
            <rect x="5" y="-11" width="19" height="16" rx="5" fill="#fff" fillOpacity="0.15" />
            <path d="M-5 -4 h10" />
          </g>
        }
      />
    </Scene>
  )
}

function Commit({ uid }: { uid: string }) {
  // A git graph: a feature branch splits off main, gets two commits and merges back; the commits light up in order
  const dots: [number, number, string][] = [[176, 92, "#A78BFA"], [232, 92, "#A78BFA"], [276, 52, "#F472B6"], [324, 52, "#F472B6"], [372, 92, "#A78BFA"]]
  return (
    <Scene label="Git commit banner">
      <rect width="600" height="200" fill="#0F0D1A" />
      <defs>
        <radialGradient id={`${uid}-glow`} cx="0.8" cy="0.55" r="0.5">
          <stop offset="0" stopColor="#7C3AED" stopOpacity="0.35" />
          <stop offset="1" stopColor="#7C3AED" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="600" height="200" fill={`url(#${uid}-glow)`} />
      <g fill="none" strokeWidth="3" strokeLinecap="round">
        <path d="M150 92 H420" stroke="#3B3363" />
        <path d="M232 92 C252 92 252 52 276 52 H324 C348 52 348 92 372 92" stroke="#4A2D52" />
      </g>
      {dots.map(([x, y, c], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <circle r="8" fill="#0F0D1A" stroke={c} strokeWidth="3" />
          <circle r="4" fill={c} className="bn-commit" style={{ animationDelay: `${i * 0.55}s` }} />
        </g>
      ))}
      <g fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace" fontSize="11" fontWeight="600">
        <text x="150" y="118" fill="#6B6490">main</text>
        <text x="270" y="34" fill="#9D5C8F">feat/streaks</text>
      </g>
      <g transform="translate(420 92)">
        <g className="bn-pulse">
          <circle r="11" fill="#22C55E" />
          <path d="M-5 0 l3.5 3.5 l6.5 -7" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </g>
      </g>
      <Berry
        uid={uid} x={500} y={118} s={0.78} body={["#DDD6FE", "#8B5CF6", "#4C1D95"]}
        front={
          <g>
            <rect x="-36" y="22" width="72" height="34" rx="6" fill="#2A2540" stroke={INK} strokeWidth="3" />
            <circle cx="0" cy="39" r="6" fill="#A78BFA" className="bn-twinkle" />
          </g>
        }
      />
    </Scene>
  )
}

function Circuit({ uid }: { uid: string }) {
  // A circuit board: signals run along the traces into a chip
  const traces = [
    "M0 40 H120 L150 70 H262",
    "M0 140 H90 L120 110 H262",
    "M286 34 V0",
    "M338 34 V-10",
    "M362 90 H420 L450 60 H600",
    "M312 146 V210",
  ]
  return (
    <Scene label="Circuit board banner">
      <rect width="600" height="200" fill="#052620" />
      <defs>
        <pattern id={`${uid}-pcb`} width="20" height="20" patternUnits="userSpaceOnUse">
          <circle cx="10" cy="10" r="1" fill="#0B3A31" />
        </pattern>
      </defs>
      <rect width="600" height="200" fill={`url(#${uid}-pcb)`} />
      <g fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        {traces.map((d, i) => <path key={i} d={d} stroke="#0F5446" />)}
        {traces.map((d, i) => (
          <path key={`p${i}`} d={d} pathLength={100} stroke="#5EEAD4" strokeDasharray="10 100" className="bn-trace" style={{ animationDelay: `${i * 0.6}s` }} />
        ))}
      </g>
      {[[120, 40], [90, 140], [450, 60]].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="4.5" fill="#052620" stroke="#2DD4BF" strokeWidth="2.5" />
      ))}
      {/* chip */}
      <g transform="translate(262 34)">
        {[0, 1, 2, 3].map(i => (
          <g key={i} fill="#9CA3AF">
            <rect x={-8} y={14 + i * 22} width="8" height="5" rx="1" />
            <rect x={100} y={14 + i * 22} width="8" height="5" rx="1" />
          </g>
        ))}
        <rect width="100" height="112" rx="10" fill="#111827" stroke="#2DD4BF" strokeOpacity="0.5" strokeWidth="2" />
        <text x="50" y="62" textAnchor="middle" fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace" fontSize="13" fontWeight="700" fill="#5EEAD4" letterSpacing="2">TRK-01</text>
        <circle cx="14" cy="14" r="3" fill="#5EEAD4" className="bn-twinkle" />
      </g>
      <Berry
        uid={uid} x={508} y={128} s={0.78} body={["#FED7AA", "#F97316", "#9A3412"]}
        front={
          <g>
            <path d="M-38 -20 C-38 -52 38 -52 38 -20 Z" fill="#FACC15" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
            <path d="M0 -47 V-22" stroke="#CA8A04" strokeWidth="5" strokeLinecap="round" />
            <rect x="-47" y="-24" width="94" height="9" rx="4.5" fill="#FDE047" stroke={INK} strokeWidth="3" />
          </g>
        }
      />
    </Scene>
  )
}

export const PROFILE_BANNERS = [
  { id: "dawn", name: "Sunrise", Scene: Dawn },
  { id: "midnight", name: "Night", Scene: Midnight },
  { id: "orbit", name: "Orbit", Scene: Orbit },
  { id: "meadow", name: "Meadow", Scene: Meadow },
  { id: "tide", name: "Tide", Scene: Tide },
  { id: "lofi", name: "Rainy study", Scene: Lofi },
  { id: "paper", name: "Paper", Scene: Paper },
  { id: "terminal", name: "Code", Scene: Terminal },
  { id: "commit", name: "Commit", Scene: Commit },
  { id: "circuit", name: "Circuit", Scene: Circuit },
] as const

export type BannerId = (typeof PROFILE_BANNERS)[number]["id"]

/** A photo someone uploaded as their banner (or just picked, before it is uploaded) */
export const isBannerPhoto = (banner?: string | null): banner is string =>
  !!banner && /^(blob:|https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\/avatars\/)/.test(banner)

/** The scene a user chose, or a steady per-user default so profiles don't all look the same. */
export function resolveBannerId(banner?: string | null, userId?: string | null): BannerId {
  const chosen = PROFILE_BANNERS.find(b => b.id === banner)
  if (chosen) return chosen.id
  let h = 0
  for (const ch of userId || "trackr") h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return PROFILE_BANNERS[h % PROFILE_BANNERS.length].id
}

export function ProfileBanner({ banner, userId, className = "" }: { banner?: string | null; userId?: string | null; className?: string }) {
  const uid = useId().replace(/:/g, "")
  const id = resolveBannerId(banner, userId)
  const { Scene: S } = PROFILE_BANNERS.find(b => b.id === id)!
  const root = useRef<HTMLDivElement>(null)
  const [broken, setBroken] = useState<string | null>(null) // a photo that can't be loaded: the scene is shown instead
  const photo = isBannerPhoto(banner) && broken !== banner ? banner : null
  // A moving banner makes a phone redraw on every frame, also when it is scrolled away: then it stands still
  useEffect(() => {
    const el = root.current
    if (!el) return
    const seen = new IntersectionObserver(([e]) => el.toggleAttribute("data-away", !e.isIntersecting))
    seen.observe(el)
    return () => seen.disconnect()
  }, [])
  return (
    <div ref={root} className={`bn-root overflow-hidden ${className}`}>
      {photo
        // eslint-disable-next-line @next/next/no-img-element -- already the right size
        ? <img src={photo} alt="" draggable={false} onError={() => setBroken(photo)} className="block h-full w-full object-cover" />
        : <S uid={uid} />}
    </div>
  )
}
