/**
 * Landing page: Features, Why Trackr, Community and the closing call to action.
 * Each feature card carries a tiny live demo of the feature itself, drawn in HTML and animated in CSS
 * ("Landing motion" in globals.css), so the page shows the product instead of describing it.
 */

import Link from "next/link"
import {
  Flame, Code2, Trophy, Briefcase, AtSign, ShieldCheck, Star, CheckCircle2,
  Copy, Bell, BookOpen, TrendingUp, UsersRound, Target, ArrowRight,
} from "lucide-react"
import { LandingMotion } from "./landing-motion"

type StatTile = { value: string; label: string; color: string }

function SectionHeading({ eyebrow, title, accent, sub }: { eyebrow: string; title: string; accent: string; sub: string }) {
  return (
    <div className="text-center max-w-2xl mx-auto mb-12 md:mb-16">
      <div data-reveal className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-violet-50 border border-violet-100 text-violet-700 text-xs font-semibold uppercase tracking-wider mb-4">
        <span className="lp-dot" aria-hidden="true" />
        {eyebrow}
      </div>
      <h2 data-reveal style={{ ["--d" as string]: "80ms" }} className="text-3xl sm:text-4xl md:text-[44px] md:leading-[1.1] font-bold text-[#2D2459] mb-4 tracking-tight text-balance">
        {title} <span className="lp-gradient-text">{accent}</span>
      </h2>
      <p data-reveal style={{ ["--d" as string]: "160ms" }} className="text-gray-500 text-base sm:text-lg text-pretty">
        {sub}
      </p>
    </div>
  )
}

function FeatureCard({
  i, icon, tint, title, body, foot, footColor, children,
}: {
  i: number
  icon: React.ReactNode
  tint: string
  title: string
  body: string
  foot: React.ReactNode
  footColor: string
  children: React.ReactNode
}) {
  return (
    <article
      data-reveal
      style={{ ["--d" as string]: `${(i % 3) * 90}ms` }}
      className="lp-card group relative flex flex-col rounded-3xl border border-violet-100/70 bg-white overflow-hidden"
    >
      {/* Live demo stage */}
      <div className="lp-stage relative h-[168px] border-b border-violet-100/60 bg-[#FAF9FF] overflow-hidden" aria-hidden="true">
        {children}
      </div>
      <div className="flex flex-col flex-1 p-6 sm:p-7">
        <div className="flex items-center gap-3 mb-3">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6 ${tint}`}>
            {icon}
          </div>
          <h3 className="font-semibold text-lg text-gray-900">{title}</h3>
        </div>
        <p className="text-sm text-gray-600 leading-relaxed flex-1">{body}</p>
        <div className={`mt-5 pt-4 border-t border-gray-100 flex items-center justify-between text-xs font-semibold ${footColor}`}>
          <span>{foot}</span>
          <ArrowRight className="w-3.5 h-3.5 opacity-0 -translate-x-1 transition-all duration-300 group-hover:opacity-100 group-hover:translate-x-0" />
        </div>
      </div>
    </article>
  )
}

/* ─────────────── Feature demos ─────────────── */

function CodeDemo() {
  const lines = [
    <><span className="text-[#C792EA]">int</span> <span className="text-[#82AAFF]">maxProfit</span>(vector&lt;<span className="text-[#C792EA]">int</span>&gt;&amp; p) {"{"}</>,
    <>  <span className="text-[#C792EA]">int</span> lo = INT_MAX, best = <span className="text-[#F78C6C]">0</span>;</>,
    <>  <span className="text-[#C792EA]">for</span> (<span className="text-[#C792EA]">int</span> x : p) {"{"}</>,
    <>    lo = <span className="text-[#82AAFF]">min</span>(lo, x);</>,
    <>    best = <span className="text-[#82AAFF]">max</span>(best, x - lo);</>,
    <>  {"}"} <span className="text-[#C792EA]">return</span> best;</>,
  ]
  return (
    <div className="absolute inset-x-5 top-5 bottom-0 rounded-t-xl bg-[#1E1B2E] shadow-[0_10px_30px_-10px_rgba(45,36,89,0.5)] overflow-hidden">
      <div className="flex items-center gap-1.5 px-3 h-7 border-b border-white/5">
        <span className="w-2 h-2 rounded-full bg-[#FF5F57]" />
        <span className="w-2 h-2 rounded-full bg-[#FEBC2E]" />
        <span className="w-2 h-2 rounded-full bg-[#28C840]" />
        <span className="ml-2 text-[10px] text-white/40 font-mono">solution.cpp</span>
        <span className="ml-auto text-[9px] font-bold text-violet-300 bg-violet-500/15 rounded px-1.5 py-0.5">C++</span>
        <Copy className="w-3 h-3 text-white/40 lp-copy" />
      </div>
      <div className="px-3 py-2 font-mono text-[10.5px] leading-[17px] text-[#D6DEEB]">
        {lines.map((l, n) => (
          <div key={n} className="flex whitespace-pre">
            <span className="w-4 shrink-0 text-white/20 select-none">{n + 1}</span>
            <span className="lp-type" style={{ ["--i" as string]: n }}>{l}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function StreakDemo() {
  const days = ["M", "T", "W", "T", "F", "S", "S"]
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4">
      <div className="flex items-baseline gap-1.5">
        <Flame className="w-7 h-7 text-orange-500 fill-orange-400 lp-flicker self-center" />
        <span className="text-3xl font-extrabold text-gray-900 tabular-nums">7</span>
        <span className="text-sm font-semibold text-gray-500">day streak</span>
      </div>
      <div className="flex gap-2">
        {days.map((d, n) => (
          <div key={n} className="flex flex-col items-center gap-1">
            <div className="lp-day w-8 h-8 rounded-full grid place-items-center" style={{ ["--i" as string]: n }}>
              <Flame className="w-4 h-4" />
            </div>
            <span className="text-[10px] font-semibold text-gray-400">{d}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function RanksDemo() {
  const rows = [
    { name: "Ananya · NSUT", pts: "2,140", av: "/avatars/peach.svg", cls: "lp-rank-a" },
    { name: "Kabir · DTU", pts: "2,085", av: "/avatars/mango.svg", cls: "lp-rank-b" },
    { name: "You", pts: "2,190", av: "/avatars/grape.svg", cls: "lp-rank-you" },
  ]
  return (
    <div className="absolute inset-x-6 top-1/2 -translate-y-1/2 h-[126px]">
      {rows.map(r => (
        <div
          key={r.name}
          className={`${r.cls} absolute inset-x-0 top-0 h-[38px] flex items-center gap-2.5 px-3 rounded-xl bg-white border border-gray-100 shadow-sm`}
        >
          <span className="lp-rank-num w-4 text-xs font-bold text-gray-400 tabular-nums" />
          {/* eslint-disable-next-line @next/next/no-img-element -- animated SVG avatar */}
          <img src={r.av} alt="" width={24} height={24} className="w-6 h-6 rounded-full" loading="lazy" />
          <span className="text-xs font-semibold text-gray-800 truncate">{r.name}</span>
          <span className="ml-auto text-[11px] font-bold text-gray-500 tabular-nums">{r.pts}</span>
        </div>
      ))}
    </div>
  )
}

function OpportunitiesDemo() {
  const cards = [
    { tag: "Hackathon", tagCls: "bg-orange-50 text-orange-600", title: "Smart India Hackathon", meta: "Team of 6 · National" },
    { tag: "Internship", tagCls: "bg-blue-50 text-blue-600", title: "SDE Intern · Summer", meta: "Applications open" },
    { tag: "Contest", tagCls: "bg-emerald-50 text-emerald-600", title: "Weekly Coding Contest", meta: "Sunday · 8:00 PM" },
  ]
  return (
    <div className="absolute inset-x-7 top-[46px] h-[86px]">
      {cards.map((c, n) => (
        <div
          key={c.title}
          className="lp-deck absolute inset-0 rounded-2xl bg-white border border-gray-100 shadow-[0_8px_24px_-12px_rgba(45,36,89,0.35)] p-3.5"
          style={{ animationDelay: `${-n * 3}s` }}
        >
          <div className="flex items-center justify-between">
            <span className={`text-[10px] font-bold uppercase tracking-wide rounded-full px-2 py-0.5 ${c.tagCls}`}>{c.tag}</span>
            <Briefcase className="w-3.5 h-3.5 text-gray-300" />
          </div>
          <p className="mt-2 text-[13px] font-bold text-gray-900 truncate">{c.title}</p>
          <p className="text-[11px] text-gray-500">{c.meta}</p>
        </div>
      ))}
    </div>
  )
}

function MentionsDemo() {
  return (
    <div className="absolute inset-x-6 top-1/2 -translate-y-1/2">
      <div className="relative rounded-2xl bg-white border border-gray-100 shadow-sm p-3.5 flex gap-2.5">
        {/* eslint-disable-next-line @next/next/no-img-element -- animated SVG avatar */}
        <img src="/avatars/blueberry.svg" alt="" width={32} height={32} className="w-8 h-8 rounded-full shrink-0" loading="lazy" />
        <div className="min-w-0">
          <p className="text-[11px] font-bold text-gray-900">Rahul <span className="font-normal text-gray-400">· 2m</span></p>
          <p className="text-[12px] text-gray-700 leading-snug">
            Cracked it with two pointers, thanks <span className="lp-mention">@priya</span> for the hint!
          </p>
        </div>
        <div className="lp-bell absolute -top-3 -right-2 w-9 h-9 rounded-full bg-white border border-violet-100 shadow-md grid place-items-center">
          <Bell className="w-4 h-4 text-violet-600" />
          <span className="lp-badge absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-violet-600 text-white text-[9px] font-bold grid place-items-center">1</span>
        </div>
      </div>
    </div>
  )
}

function FocusDemo() {
  const noise = ["😂 Memes", "📈 Trending", "🔁 Viral", "👀 Gossip"]
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6">
      <div className="relative w-full h-9">
        {noise.map((n, k) => (
          <span
            key={n}
            className="lp-noise absolute top-1 text-[11px] font-semibold text-gray-500 bg-white border border-gray-200 rounded-full px-2.5 py-1 whitespace-nowrap"
            style={{ left: `${4 + k * 24}%`, ["--i" as string]: k }}
          >
            {n}
          </span>
        ))}
      </div>
      <div className="w-full rounded-2xl bg-white border border-gray-100 shadow-sm px-3.5 py-2.5 flex items-center gap-3">
        <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
        <span className="text-xs font-semibold text-gray-800">Algorithmic feed</span>
        <span className="lp-switch ml-auto relative w-9 h-5 rounded-full">
          <span className="lp-knob absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow" />
        </span>
      </div>
    </div>
  )
}

/* ─────────────── Sections ─────────────── */

export function LandingSections({ collegesLabel, statTiles }: { collegesLabel: string; statTiles: StatTile[] }) {
  const benefits = [
    {
      icon: <BookOpen className="w-6 h-6" />, tint: "from-emerald-400 to-teal-500", ring: "text-emerald-600",
      title: "Built for Serious Learners",
      body: "No distractions, memes, or doomscrolling algorithms. A clean, purpose-built space focused 100% on skills, problem solving, and growth.",
      foot: "Zero algorithmic noise",
    },
    {
      icon: <Flame className="w-6 h-6" />, tint: "from-orange-400 to-rose-500", ring: "text-orange-600",
      title: "Real Daily Accountability",
      body: "Streaks, flame milestone badges, and peer check-ins keep you disciplined when motivation fades. You show up because consistency compounds.",
      foot: "Daily habit compounding",
    },
    {
      icon: <TrendingUp className="w-6 h-6" />, tint: "from-violet-500 to-indigo-500", ring: "text-violet-600",
      title: "Visible Proof of Work",
      body: "Every daily log, solved LeetCode problem, and syntax-highlighted code block builds a living timeline of your real engineering journey.",
      foot: "Show your actual journey",
    },
    {
      icon: <UsersRound className="w-6 h-6" />, tint: "from-pink-400 to-fuchsia-500", ring: "text-pink-600",
      title: "Supportive Campus Community",
      body: "Find teammates for hackathons like SIH, ask questions, learn from seniors, and connect with peers from colleges nationwide.",
      foot: collegesLabel,
    },
  ]

  const stories = [
    {
      quote: "Trackr helped me maintain a 90-day DSA streak without missing a single day. Logging each question solved kept me accountable, and I recently cracked an SDE intern offer!",
      img: "/student-1.webp", name: "Aarav Sharma", meta: "DTU · 92 Day Streak 🔥",
    },
    {
      quote: "I used to start a web development project and abandon it after 3 days. Sharing daily milestone updates with my campus peers on Trackr completely changed my discipline.",
      img: "/student-2.webp", name: "Priya Patel", meta: "IIT Delhi · Full-Stack Dev",
    },
    {
      quote: "The hackathon opportunities tab and college leaderboards are pure gold. Found teammates for Smart India Hackathon directly from our university leaderboard!",
      img: "/student-3.webp", name: "Rohan Verma", meta: "VIT · SIH 2026 Finalist",
    },
  ]

  return (
    <>
      <LandingMotion />

      {/* ================= FEATURES ================= */}
      <section id="features" data-inview className="scroll-mt-0 py-20 md:py-28 bg-white relative overflow-hidden">
        <div className="lp-orb lp-orb-a" aria-hidden="true" />
        <div className="relative max-w-7xl mx-auto px-5 sm:px-8">
          <SectionHeading
            eyebrow="Engineered for Serious Coders"
            title="Everything You Need to Stay"
            accent="100% Consistent"
            sub="Trackr is laser-focused on accountability, community, and real engineering growth without the social media noise."
          />

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 md:gap-6">
            <FeatureCard i={0} icon={<Code2 className="w-5 h-5" />} tint="bg-violet-100 text-violet-600"
              title="Rich Code Snippets" footColor="text-violet-600" foot="Supports C++, Java, Python, TS & more"
              body="Share clean, syntax-highlighted code blocks with line numbering, language tags, and instant one-click copy.">
              <CodeDemo />
            </FeatureCard>
            <FeatureCard i={1} icon={<Flame className="w-5 h-5 fill-current" />} tint="bg-orange-100 text-orange-500"
              title="Authentic Streak Engine" footColor="text-orange-600" foot="Never break the chain"
              body="Show up every day to build your streak score. Track consistency on your profile with Twitter-style streak badges.">
              <StreakDemo />
            </FeatureCard>
            <FeatureCard i={2} icon={<Trophy className="w-5 h-5" />} tint="bg-amber-100 text-amber-600"
              title="Campus & Global Ranks" footColor="text-amber-600" foot={collegesLabel}
              body="Filter leaderboards by your specific college or compete globally across engineering students nationwide.">
              <RanksDemo />
            </FeatureCard>
            <FeatureCard i={3} icon={<Briefcase className="w-5 h-5" />} tint="bg-blue-100 text-blue-600"
              title="Curated Opportunities" footColor="text-blue-600" foot="One-click bookmark & apply"
              body="Stay ahead with real-time updates for SIH, nationwide hackathons, internships, placements, and coding contests.">
              <OpportunitiesDemo />
            </FeatureCard>
            <FeatureCard i={4} icon={<AtSign className="w-5 h-5" />} tint="bg-purple-100 text-purple-600"
              title="Smart @Mentions & Tags" footColor="text-purple-600" foot="Real-time notifications & messaging"
              body="Tag classmates using their exact @username, discuss problem approaches, quote posts, and receive instant alerts.">
              <MentionsDemo />
            </FeatureCard>
            <FeatureCard i={5} icon={<ShieldCheck className="w-5 h-5" />} tint="bg-emerald-100 text-emerald-600"
              title="Pure Focus, Zero Noise" footColor="text-emerald-600" foot="100% Student-first environment"
              body="No doomscrolling algorithms or vanity traps. Every feed item represents authentic student learning and progress.">
              <FocusDemo />
            </FeatureCard>
          </div>
        </div>
      </section>

      {/* ================= WHY TRACKR ================= */}
      <section id="why-trackr" data-inview className="scroll-mt-0 py-20 md:py-28 bg-[#FBFBFE] border-y border-violet-100/50 relative overflow-hidden">
        <div className="lp-grid-bg" aria-hidden="true" />
        <div className="relative max-w-7xl mx-auto px-5 sm:px-8">
          <SectionHeading
            eyebrow="The Trackr Advantage"
            title="Why Trackr?"
            accent="Four Key Benefits"
            sub="Designed from the ground up to solve the consistency problem for student developers."
          />

          <div className="relative">
            {/* The path that joins the four steps draws itself in */}
            <div data-reveal className="lp-path hidden lg:block absolute left-[12.5%] right-[12.5%] top-[34px] h-[2px]" aria-hidden="true" />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 md:gap-6">
              {benefits.map((b, n) => (
                <div key={b.title} data-reveal style={{ ["--d" as string]: `${n * 120 + 150}ms` }} className="flex flex-col items-center lg:items-stretch">
                  <div className="relative z-10 mx-auto mb-5">
                    <div className={`lp-step-icon w-[68px] h-[68px] rounded-[22px] bg-gradient-to-br ${b.tint} text-white grid place-items-center shadow-lg`} style={{ ["--i" as string]: n }}>
                      {b.icon}
                    </div>
                    <span className="absolute -top-2 -right-3 text-[11px] font-extrabold text-[#2D2459] bg-white border border-violet-100 rounded-full px-1.5 py-0.5 shadow-sm tabular-nums">
                      0{n + 1}
                    </span>
                  </div>
                  <div className="lp-card group flex-1 w-full bg-white p-6 sm:p-7 rounded-3xl border border-violet-100/70 flex flex-col text-center lg:text-left">
                    <h3 className="font-semibold text-lg text-gray-900 mb-2.5">{b.title}</h3>
                    <p className="text-sm text-gray-500 leading-relaxed flex-1">{b.body}</p>
                    <div className={`mt-5 pt-4 border-t border-gray-100 flex items-center justify-center lg:justify-start gap-1.5 text-xs font-semibold ${b.ring}`}>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{b.foot}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ================= COMMUNITY ================= */}
      <section id="community" className="scroll-mt-0 py-20 md:py-28 bg-white relative overflow-hidden">
        <div className="lp-orb lp-orb-b" aria-hidden="true" />
        <div className="relative max-w-7xl mx-auto px-5 sm:px-8">
          <SectionHeading
            eyebrow="Thriving Student Network"
            title="Built by Students,"
            accent="Powered by Community"
            sub="Join a nationwide peer circle of passionate learners building consistency every single day."
          />

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-5 mb-12 md:mb-16 text-center">
            {statTiles.map((tile, n) => (
              <div key={tile.label} data-reveal style={{ ["--d" as string]: `${n * 80}ms` }} className="lp-stat relative bg-[#FAF9FF] px-4 py-6 sm:p-6 rounded-2xl border border-violet-100/70 overflow-hidden">
                <span data-count={tile.value} className={`block text-3xl sm:text-4xl font-extrabold tabular-nums tracking-tight ${tile.color}`}>{tile.value}</span>
                <p className="text-xs sm:text-sm font-medium text-gray-500 mt-1">{tile.label}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 md:gap-6">
            {stories.map((s, n) => (
              <figure key={s.name} data-reveal style={{ ["--d" as string]: `${n * 110}ms` }} className="lp-card group relative bg-[#FAF9FF] p-7 sm:p-8 rounded-3xl border border-violet-100/70 flex flex-col justify-between overflow-hidden">
                <span className="lp-quote absolute -top-3 right-5 text-[120px] leading-none font-serif text-violet-200/70 select-none" aria-hidden="true">&rdquo;</span>
                <div className="relative">
                  <div className="flex items-center gap-1 text-amber-400 mb-4" aria-label="5 out of 5 stars">
                    {[0, 1, 2, 3, 4].map(k => (
                      <Star key={k} className="lp-star w-4 h-4 fill-current" style={{ ["--i" as string]: k }} />
                    ))}
                  </div>
                  <blockquote className="text-gray-700 text-[15px] leading-relaxed mb-6">&ldquo;{s.quote}&rdquo;</blockquote>
                </div>
                <figcaption className="relative flex items-center gap-3 pt-4 border-t border-violet-100/70">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.img} alt={s.name} className="w-10 h-10 rounded-full object-cover ring-2 ring-white shadow" loading="lazy" />
                  <div>
                    <p className="text-sm font-semibold text-gray-900">{s.name}</p>
                    <p className="text-xs text-gray-500">{s.meta}</p>
                  </div>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* ================= BOTTOM CTA ================= */}
      <section className="py-16 md:py-24 bg-white" data-inview>
        <div className="max-w-7xl mx-auto px-4 sm:px-8">
          <div data-reveal className="lp-cta relative rounded-[2.5rem] flex flex-col justify-center overflow-hidden min-h-[360px] md:min-h-[440px] bg-[#F4F1FE]">
            <div className="lp-cta-blob lp-cta-blob-1" aria-hidden="true" />
            <div className="lp-cta-blob lp-cta-blob-2" aria-hidden="true" />

            <div className="absolute bottom-0 left-0 right-0 w-full overflow-hidden leading-none z-0" aria-hidden="true">
              <svg viewBox="0 0 1200 120" preserveAspectRatio="none" className="lp-wave relative block w-[200%] h-[60px] md:h-[110px]">
                <path d="M0,60 C150,100 300,20 450,60 C600,100 750,20 900,60 C1050,100 1200,20 1200,60 L1200,120 L0,120 Z" className="fill-[#EBE5FD]" transform="scale(0.5 1)" />
                <path d="M0,60 C150,100 300,20 450,60 C600,100 750,20 900,60 C1050,100 1200,20 1200,60 L1200,120 L0,120 Z" className="fill-[#EBE5FD]" transform="translate(600 0) scale(0.5 1)" />
              </svg>
            </div>

            {/* Sparkles */}
            {[
              { l: "6%", t: "12%", s: 14, i: 0 }, { l: "32%", t: "8%", s: 10, i: 1 }, { l: "94%", t: "9%", s: 16, i: 2 },
              { l: "55%", t: "93%", s: 10, i: 3 }, { l: "4%", t: "58%", s: 12, i: 4 },
            ].map(s => (
              <svg key={s.i} className="lp-spark absolute z-10 text-violet-400" style={{ left: s.l, top: s.t, width: s.s, height: s.s, ["--i" as string]: s.i }} viewBox="0 0 24 24" aria-hidden="true">
                <path fill="currentColor" d="M12 0l2.6 9.4L24 12l-9.4 2.6L12 24l-2.6-9.4L0 12l9.4-2.6z" />
              </svg>
            ))}

            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/cta-left.webp" alt="" aria-hidden="true" loading="lazy"
              className="lp-float hidden md:block absolute bottom-6 lg:bottom-8 left-4 lg:left-12 w-[300px] lg:w-[400px] h-auto object-contain z-10" />

            <div className="relative z-20 w-full md:w-auto max-w-xl mx-auto md:mr-0 md:ml-[43%] lg:ml-[44%] py-12 px-6 md:pl-0 text-center md:text-left">
              {/* Phones: the mascot sits above the heading */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/avatars/grape.svg" alt="" aria-hidden="true" width={72} height={72} loading="lazy" className="lp-float md:hidden mx-auto mb-4 w-[72px] h-[72px] rounded-full shadow-lg shadow-violet-200" />
              <h2 className="text-3xl lg:text-[44px] lg:leading-[1.1] font-bold text-[#2D2459] mb-4 tracking-tight text-balance">
                Ready to build your <span className="lp-gradient-text">future?</span>
              </h2>
              <p className="text-base text-[#615C75] mb-8 leading-relaxed">
                Join students who are showing up every single day to master code and land great careers.
              </p>
              <div className="flex flex-col sm:flex-row sm:flex-wrap items-center justify-center md:justify-start gap-3 sm:gap-4">
                <Link
                  href="/auth"
                  prefetch={true}
                  className="lp-shine group relative overflow-hidden w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#6B46C1] hover:bg-[#553C9A] text-white rounded-xl px-8 py-4 text-base font-semibold shadow-lg shadow-violet-300/60 transition-[transform,background-color] duration-200 hover:-translate-y-0.5 active:scale-[0.97]"
                >
                  Get Started for Free
                  <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
                </Link>
                <a
                  href="#community"
                  className="w-full sm:w-auto inline-flex items-center justify-center rounded-xl px-8 py-4 text-base font-semibold border border-violet-200 bg-white/60 hover:bg-white transition-[transform,background-color] duration-200 hover:-translate-y-0.5 active:scale-[0.97] text-[#6B46C1]"
                >
                  Explore Community
                </a>
              </div>
              <div className="mt-6 flex items-center justify-center md:justify-start gap-4 text-xs font-medium text-[#615C75]">
                <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Free for students</span>
                <span className="inline-flex items-center gap-1.5"><Target className="w-3.5 h-3.5 text-violet-500" /> 1 min to log your day</span>
              </div>
            </div>

            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/cta-right.webp" alt="" aria-hidden="true" loading="lazy"
              className="lp-sway hidden xl:block absolute bottom-8 right-0 w-52 h-auto object-contain z-10" />
          </div>
        </div>
      </section>
    </>
  )
}
