'use client'

/**
 * One day on Trackr. The panel stays put while the page scrolls: the front screen's painting goes from morning to night
 * and the phone shows what a student does at each hour. Scrolling moves the clock, the light and the sun;
 * the four scenes themselves are CSS transitions (landing.css, "Day").
 */

import { useEffect, useRef, useState } from "react"
import { Bell, Check, Copy, Flame, Heart, House, Mail, MessageCircle, Repeat2, Trophy } from "lucide-react"
import { VerifiedBadge } from "@/components/ui/verified-badge"

const SCENES = [
  { at: 8 * 60 + 40, title: "Write down one thing you learned.", body: "A line, a photo or a piece of code. It takes about a minute, and your streak has started." },
  { at: 13 * 60 + 21, title: "Someone sees it, and helps.", body: "Other students reply with the trick you missed, the notes they kept, or simply “same here”." },
  { at: 18 * 60 + 30, title: "Five questions. One try.", body: "The Daily Arena opens with a fresh set every day, and a short solution to each when you finish." },
  { at: 21 * 60 + 5, title: "Five days in, you get the Blue Tick.", body: "You can’t buy it. It says one thing about you: you keep showing up." },
]
const clamp = (n: number) => Math.min(1, Math.max(0, n))
const clock = (m: number) => `${((Math.floor(m / 60) + 11) % 12) + 1}:${String(Math.floor(m % 60)).padStart(2, "0")}`

export function DayStory() {
  const [scene, setScene] = useState(0)
  const [seen, setSeen] = useState(false) // The phone makes its entrance once, when it first comes into view
  const track = useRef<HTMLDivElement>(null)
  const big = useRef<HTMLSpanElement>(null), small = useRef<HTMLSpanElement>(null), half = useRef<HTMLSpanElement>(null)
  const dusk = useRef<HTMLDivElement>(null), night = useRef<HTMLDivElement>(null)
  const sun = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let frame = 0
    const draw = () => {
      frame = 0
      const el = track.current
      if (!el) return
      const r = el.getBoundingClientRect()
      if (r.bottom < -200 || r.top > innerHeight + 200) return
      if (r.top < innerHeight * (innerWidth >= 900 ? 0.55 : 0.42)) setSeen(true)
      const p = clamp(-r.top / (r.height - innerHeight))
      // Each scene rests on its own time, and the clock runs between them
      const s = p * 4 - 0.5, i = Math.max(0, Math.min(2, Math.floor(s))), f = clamp((clamp(s - i) - 0.2) / 0.6)
      const now = SCENES[i].at + (SCENES[i + 1].at - SCENES[i].at) * f
      const text = clock(now)
      if (big.current && big.current.textContent !== text) {
        big.current.textContent = text
        if (small.current) small.current.textContent = text
        if (half.current) half.current.textContent = now < 720 ? "am" : "pm"
      }
      if (dusk.current) dusk.current.style.opacity = String(clamp((p - 0.42) / 0.14))
      if (night.current) night.current.style.opacity = String(clamp((p - 0.68) / 0.14))
      if (sun.current) {
        // It stays clear of the words: up through the gap beside the phone, or across the top corners on a narrow screen
        const up = clamp(p / 0.4), wide = innerWidth >= 900 && innerWidth > innerHeight
        const x = wide ? 51 + up * 7 + clamp((p - 0.4) / 0.25) * 22 : 10 + clamp((p - 0.17) / 0.16) * 79
        const y = wide ? 72 - 60 * Math.sin((up * Math.PI) / 2) : 8 - up * 2
        sun.current.style.transform = `translate(${x}cqw, ${y}cqh)`
        sun.current.style.opacity = String(1 - clamp((p - 0.62) / 0.08))
      }
      setScene(Math.min(3, Math.floor(p * 4)))
    }
    const ask = () => { if (!frame) frame = requestAnimationFrame(draw) }
    draw()
    addEventListener("scroll", ask, { passive: true })
    addEventListener("resize", ask)
    return () => { removeEventListener("scroll", ask); removeEventListener("resize", ask); cancelAnimationFrame(frame) }
  }, [])

  return (
    <div ref={track} className="ld-track">
      <div className="ld-stage" data-scene={scene} data-seen={seen}>
        {/* eslint-disable @next/next/no-img-element -- the painting is one ready-made file per hour */}
        <div className="ld-sky ld-day"><img src="/hero-bg.webp" alt="" loading="lazy" decoding="async" /></div>
        <div ref={sun} className="ld-sun" aria-hidden="true" />
        <div ref={dusk} className="ld-sky ld-dusk" style={{ opacity: 0 }}><img src="/landing/dusk.webp" alt="" loading="lazy" decoding="async" /></div>
        <div ref={night} className="ld-sky ld-night" style={{ opacity: 0 }}><img src="/landing/night.webp" alt="" loading="lazy" decoding="async" /><i className="ld-moon" /></div>
        {/* eslint-enable @next/next/no-img-element */}

        <div className="ld-copy">
          <p className="ld-clock" aria-hidden="true"><span ref={big}>8:40</span> <span ref={half}>am</span></p>
          <ol className="ld-lines">
            {SCENES.map((s, i) => (
              <li key={s.at} data-state={i === scene ? "on" : i < scene ? "past" : "next"}>
                <h3>{s.title}</h3>
                <p>{s.body}</p>
              </li>
            ))}
          </ol>
        </div>

        <div className="ld-phone" aria-hidden="true">
          <div className="ld-screen">
            <div className="ld-status"><span ref={small}>8:40</span><i /><b /></div>
            <Feed />
            <Arena />
            <Streak />
            <div className="ld-tabs">
              <span className="t-home"><House /></span><span className="t-arena"><Trophy /></span><span className="t-bell"><Bell /><em /></span><span><Mail /></span>
              {/* eslint-disable-next-line @next/next/no-img-element -- animated SVG avatar */}
              <span><img src="/avatars/peach.svg" alt="" loading="lazy" /></span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function Who({ img, name, handle, when }: { img: string; name: string; handle: string; when: string }) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- animated SVG avatar */}
      <img className="av" src={`/avatars/${img}.svg`} alt="" loading="lazy" />
      <p className="who"><b>{name}</b> {handle} · {when}</p>
    </>
  )
}

function Feed() {
  return (
    <div className="ld-app ld-feed">
      <div className="ld-bar">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-160.webp" alt="" loading="lazy" /><b>Trackr</b>
      </div>
      <div className="ld-scroll">
        <div className="ld-post">
          <Who img="peach" name="Meera Nair" handle="@meera" when="now" />
          <p className="say">Finally understood two pointers. No more nested loops.</p>
          <div className="ld-code">
            <p><span>Python</span><Copy /></p>
            <pre>{"i, j = 0, "}<u>len</u>{"(a) - 1\n"}<s>while</s>{" i < j:\n  t = a[i] + a[j]\n  "}<s>if</s>{" t == k: "}<s>break</s>{"\n  "}<s>if</s>{" t < k: i += 1\n  "}<s>else</s>{": j -= 1"}</pre>
          </div>
          <div className="acts"><span className="c"><MessageCircle /><em>2</em></span><span><Repeat2 /></span><span className="h"><Heart /><em>1</em></span></div>
        </div>
        <div className="ld-post ld-other">
          <Who img="lemon" name="Arjun Das" handle="@arjun" when="12m" />
          <p className="say">Day 3 of learning SQL. Joins make sense now, once you draw them.</p>
        </div>
        <div className="ld-post ld-reply r1">
          <Who img="ninja" name="Dev Mehta" handle="@dev" when="2m" />
          <p className="say">Same trick solves 3Sum. Sort first, then fix one number.</p>
        </div>
        <div className="ld-post ld-reply r2">
          <Who img="peach" name="Meera Nair" handle="@meera" when="now" />
          <p className="say">Just tried it. It works!</p>
        </div>
      </div>
      <p className="ld-write">Post your reply</p>
      <div className="ld-posted"><Check /> Posted</div>
    </div>
  )
}

function Arena() {
  const options = ["O(1)", "O(log n)", "O(n)", "O(n log n)"]
  return (
    <div className="ld-app ld-arena">
      <div className="ld-steps">{[0, 1, 2, 3, 4].map(n => <i key={n} data-on={n < 3} />)}</div>
      <p className="n">Question 3 of 5</p>
      <p className="q">How long does binary search take on n sorted numbers?</p>
      {options.map((o, n) => <p key={o} className={`o ${n === 1 ? "yes" : ""}`}>{o}<Check /></p>)}
      <p className="sol"><b>Solution</b>Each step throws away half of what is left, so 1,000 numbers need only about 10 steps.</p>
    </div>
  )
}

function Streak() {
  return (
    <div className="ld-app ld-streak">
      <Flame className="flame" />
      <p className="five">5</p>
      <p className="days">days in a row</p>
      <div className="dots">{["M", "T", "W", "T", "F"].map((d, n) => <span key={n} style={{ ["--i" as string]: n }}><i><Check /></i>{d}</span>)}</div>
      <div className="earned">
        {/* eslint-disable-next-line @next/next/no-img-element -- animated SVG avatar */}
        <img src="/avatars/peach.svg" alt="" loading="lazy" />
        <p><b>Meera Nair <VerifiedBadge level={1} /></b>Blue Tick earned</p>
      </div>
      <p className="more">25 days to the Golden Tick</p>
    </div>
  )
}
