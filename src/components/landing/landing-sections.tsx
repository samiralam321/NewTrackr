/**
 * Everything on the landing page below the front screen: one day on Trackr, a question to try, the streak vine,
 * what else is inside, why it works, what students say, and the painting again at dawn.
 * Styles and motion are in landing.css, which only this page loads.
 */

import Link from "next/link"
import { ArrowRight, Bookmark, Copy, Play } from "lucide-react"
import "./landing.css"
import { LandingMotion } from "./landing-motion"
import { FilmButton } from "./film"
import { DayStory } from "./day-story"
import { ArenaTry } from "./arena-try"
import { StreakVine } from "./streak-vine"
import { Berry } from "./berry"

type StatTile = { value: string; label: string }

/* eslint-disable @next/next/no-img-element -- small ready-made pictures and animated SVG avatars */

function CodePanel() {
  const lines = [
    <><i>int</i> <b>maxProfit</b>(vector&lt;<i>int</i>&gt;&amp; p) {"{"}</>,
    <>  <i>int</i> lo = INT_MAX, best = <u>0</u>;</>,
    <>  <i>for</i> (<i>int</i> x : p) {"{"}</>,
    <>    lo = <b>min</b>(lo, x);</>,
    <>    best = <b>max</b>(best, x - lo);</>,
    <>  {"}"}</>,
    <>  <i>return</i> best;</>,
    <>{"}"}</>,
  ]
  return (
    <article className="lf lf-code" data-inview>
      <h3>Code that still looks like code</h3>
      <p>Colours, line numbers and one-tap copy. C++, Java, Python, TypeScript and more.</p>
      <div className="lf-editor" aria-hidden="true">
        <div><span>C++</span><Copy /></div>
        <pre>{lines.map((l, n) => <code key={n} style={{ ["--i" as string]: n }}>{l}</code>)}</pre>
      </div>
    </article>
  )
}

function OpportunityPanel() {
  const rows = [
    { title: "Smart India Hackathon", meta: "Hackathon · Team of 6" },
    { title: "Google Summer of Code", meta: "Open source · Paid" },
    { title: "SDE Intern, Summer", meta: "Internship" },
    { title: "Weekly Coding Contest", meta: "Contest · Sunday, 8 pm" },
  ]
  return (
    <article className="lf lf-opps" data-inview>
      <h3>Openings, before they close</h3>
      <p>Internships, hackathons, scholarships and contests in one list. Save one and apply later.</p>
      <ul aria-hidden="true">
        {rows.map((r, n) => <li key={r.title} style={{ ["--i" as string]: n }}><span><b>{r.title}</b>{r.meta}</span><Bookmark /></li>)}
      </ul>
    </article>
  )
}

function MentionPanel() {
  return (
    <article className="lf lf-chat" data-inview>
      <h3>Ask the person who solved it</h3>
      <p>Mention a classmate and they hear about it at once. Take it to a private chat when it gets long.</p>
      <div aria-hidden="true">
        <p style={{ ["--i" as string]: 0 }}><img src="/avatars/mint.svg" alt="" loading="lazy" /><span><mark>@priya</mark> how did you get this to O(n)?</span></p>
        <p style={{ ["--i" as string]: 1 }} className="me"><span>Sort once, then walk in from both ends.</span><img src="/avatars/rosie.svg" alt="" loading="lazy" /></p>
        <p style={{ ["--i" as string]: 2 }}><img src="/avatars/mint.svg" alt="" loading="lazy" /><span>Got it. Thank you!</span></p>
      </div>
    </article>
  )
}

function RankPanel() {
  const rows = [
    { name: "Ananya", college: "NSUT", pts: "2,140", av: "bubblegum", cls: "a" },
    { name: "Kabir", college: "DTU", pts: "2,085", av: "mango", cls: "b" },
    { name: "You", college: "Your college", pts: "2,190", av: "grape", cls: "you" },
  ]
  return (
    <article className="lf lf-ranks" data-inview>
      <h3>See where your college stands</h3>
      <p>Rankings for your campus and for every college on Trackr. Points come from showing up.</p>
      <div aria-hidden="true">
        {rows.map(r => <p key={r.name} className={r.cls}><img src={`/avatars/${r.av}.svg`} alt="" loading="lazy" /><b>{r.name}</b><span>{r.college}</span><em>{r.pts}</em></p>)}
      </div>
    </article>
  )
}

const STATEMENT = ["It is easy to skip a day when nobody notices.", "On Trackr, somebody does."]

export function LandingSections({ collegesLabel, statTiles }: { collegesLabel: string; statTiles: StatTile[] }) {
  const reasons = [
    { title: "No algorithm", body: "No memes and nothing built to keep you scrolling. Just what other students learned today." },
    { title: "A reason to come back", body: "A streak you can see is harder to break than a promise you made to yourself." },
    { title: "Proof of your work", body: "Every post, solution and snippet stays on your profile, in order. Share it as one link." },
    { title: "People like you", body: `Find teammates, ask seniors and meet students from other campuses. ${collegesLabel}.` },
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

      <section id="how-it-works" className="l-how">
        <div className="l-wrap l-how-head">
          <h2 className="l-h2" data-reveal>One day <em>on Trackr</em></h2>
          <div data-reveal>
            <p className="l-sub">Small things, done daily. Scroll from morning to night to see how it goes.</p>
            <FilmButton className="l-film" label="Watch how Trackr works, 41 seconds">
              <span><Play aria-hidden="true" /></span> Watch the film, 41 seconds
            </FilmButton>
          </div>
        </div>
        <DayStory />
      </section>

      <section className="l-wrap l-arena"><ArenaTry /></section>

      <section className="l-vine"><div className="l-wrap"><StreakVine /></div></section>

      <section id="features" className="l-wrap l-feat">
        <h2 className="l-h2" data-reveal>And the rest of <em>student life</em></h2>
        <div className="l-grid"><CodePanel /><OpportunityPanel /><MentionPanel /><RankPanel /></div>
      </section>

      <section id="why-trackr" className="l-why">
        <div className="l-wrap">
          <h2 className="l-say">{STATEMENT.map((line, l) => (
            <span key={line} className="block">{line.split(" ").map((w, n) => <i key={n} style={{ ["--i" as string]: l * 9 + n }}>{w} </i>)}</span>
          ))}</h2>
          <dl>{reasons.map(r => <div key={r.title}><dt>{r.title}</dt><dd>{r.body}</dd></div>)}</dl>
        </div>
      </section>

      <section id="community" className="l-wrap l-people">
        <h2 className="l-h2" data-reveal>Built by students, <em>for students</em></h2>
        <div className="l-quotes">
          {stories.map(s => (
            <figure key={s.name} data-reveal>
              <blockquote>&ldquo;{s.quote}&rdquo;</blockquote>
              <figcaption><img src={s.img} alt="" loading="lazy" /><span><b>{s.name}</b>{s.meta}</span></figcaption>
            </figure>
          ))}
        </div>
        <dl className="l-stats">
          {statTiles.map(t => <div key={t.label}><dt>{t.label}</dt><dd data-count={t.value}>{t.value}</dd></div>)}
        </dl>
      </section>

      <section className="l-dawn">
        <img src="/landing/dawn.webp" alt="" loading="lazy" decoding="async" className="l-dawn-bg" />
        <div className="l-dawn-text">
          <h2 className="l-h2" data-reveal>Day one <em>can be today</em></h2>
          <p className="l-sub" data-reveal>Write one line about what you learned. It is free, and it takes a minute.</p>
          <Link href="/auth" prefetch={true} className="l-start">Start Your Journey <ArrowRight aria-hidden="true" /></Link>
        </div>
        <Berry className="l-dawn-berry" />
      </section>
    </>
  )
}
