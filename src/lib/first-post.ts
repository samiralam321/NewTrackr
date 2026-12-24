/**
 * Someone's first post, written from three taps: what they are working on, which part of it, and how it is going.
 *
 * There are many formats (a list, a question, a log, a note to yourself...), each with several ways to say it. The
 * order is shuffled per person, and the formats the newest members just used go to the back, so first posts next to
 * each other in the feed don't look alike. It only ever says what the person tapped: nothing here makes up progress.
 */

/** A label on the post itself, like "pinned:" (lib/post-actions.ts). The part after the colon is the format. */
const PREFIX = "first:"
export const firstTag = (format = "own") => `${PREFIX}${format}`
export const isFirstPost = (p: { tags?: string[] | null }) => !!p.tags?.some(t => t.startsWith(PREFIX))

/** Posts you already said something under: "Say hi" is not offered again (kept on this device) */
const GREETED = "trackr_greeted"
const greeted = (): string[] => { try { return JSON.parse(localStorage.getItem(GREETED) || "[]") } catch { return [] } }
export function markGreeted(postId: string) {
  const list = greeted()
  if (!list.includes(postId)) try { localStorage.setItem(GREETED, JSON.stringify([postId, ...list].slice(0, 100))) } catch {}
}
/** A new member's first post, a few days old at most, that you haven't answered yet */
export const canGreet = (p: { id: string; user_id: string; created_at: string; tags?: string[] | null }, uid?: string | null) =>
  !!uid && p.user_id !== uid && isFirstPost(p) && Date.now() - Date.parse(p.created_at) < 3 * 86400000 && !greeted().includes(p.id)

export type Mood = "start" | "good" | "stuck" | "back"
export const MOODS: { id: Mood; label: string }[] = [
  { id: "start", label: "Just starting" },
  { id: "good", label: "Going well" },
  { id: "stuck", label: "A bit stuck" },
  { id: "back", label: "Back after a break" },
]

/** `doing` follows "I'm", `about` is a thing: "learning React" and "React" */
export type Subject = { doing: string; about: string; tag?: string }
type Part = { label: string; doing?: string; about?: string; tag?: string }
export type TopicId = "dsa" | "web" | "app" | "ai" | "exams" | "project" | "jobs" | "design" | "data" | "cloud" | "speaking"
export type Topic = { id: TopicId; label: string; ask: string; verb: string; whole: Subject; parts: Part[] }

export const TOPICS: Topic[] = [
  { id: "dsa", label: "DSA", ask: "Which part?", verb: "learning", whole: { doing: "learning DSA", about: "DSA", tag: "DSA" },
    parts: [{ label: "Arrays", about: "arrays" }, { label: "Recursion", about: "recursion" }, { label: "Linked lists", about: "linked lists" }, { label: "Trees", about: "trees" }, { label: "Graphs", about: "graphs" }, { label: "DP", about: "dynamic programming" }] },
  { id: "web", label: "Web dev", ask: "What are you using?", verb: "learning", whole: { doing: "learning web development", about: "web development", tag: "WebDev" },
    parts: [{ label: "HTML & CSS" , about: "HTML and CSS" }, { label: "JavaScript" }, { label: "React" }, { label: "Next.js" }, { label: "Backend", about: "backend development" }] },
  { id: "exams", label: "Exams", ask: "Which one?", verb: "preparing for", whole: { doing: "preparing for my exams", about: "my exams" },
    parts: [{ label: "Semester exams", about: "my semester exams" }, { label: "Board exams", about: "my board exams" }, { label: "GATE", tag: "GATE" }, { label: "JEE", tag: "JEE" }, { label: "NEET", tag: "NEET" }] },
  { id: "project", label: "A project", ask: "What kind?", verb: "working on", whole: { doing: "working on a project", about: "my project" },
    parts: [{ label: "College project", about: "my college project" }, { label: "Final year project", about: "my final year project" }, { label: "Side project", about: "my side project" }, { label: "My portfolio", about: "my portfolio" }] },
  { id: "ai", label: "AI and ML", ask: "Which part?", verb: "studying", whole: { doing: "learning AI and machine learning", about: "machine learning", tag: "MachineLearning" },
    parts: [{ label: "Python", tag: "Python" }, { label: "Machine learning", about: "machine learning" }, { label: "Deep learning", about: "deep learning" }, { label: "Building with LLMs", doing: "building with LLMs", about: "LLMs" }] },
  { id: "jobs", label: "Placements", ask: "What's first?", verb: "working on", whole: { doing: "preparing for placements", about: "placement prep", tag: "Placements" },
    parts: [{ label: "Aptitude", doing: "practising aptitude for placements", about: "aptitude" }, { label: "My resume", about: "my resume" }, { label: "Interviews", doing: "preparing for interviews", about: "interview prep" }, { label: "Finding an internship", doing: "looking for an internship", about: "the internship search" }] },
  { id: "app", label: "App dev", ask: "What are you using?", verb: "learning", whole: { doing: "learning app development", about: "app development", tag: "AppDev" },
    parts: [{ label: "Flutter" }, { label: "React Native" }, { label: "Kotlin" }, { label: "Swift" }] },
  { id: "design", label: "Design", ask: "What kind?", verb: "learning", whole: { doing: "learning design", about: "design", tag: "Design" },
    parts: [{ label: "UI design" }, { label: "Figma" }, { label: "Graphic design", about: "graphic design" }, { label: "Video editing", about: "video editing" }] },
  { id: "data", label: "Data", ask: "Which part?", verb: "learning", whole: { doing: "learning data analysis", about: "data analysis", tag: "DataAnalysis" },
    parts: [{ label: "SQL" }, { label: "Excel" }, { label: "Power BI" }, { label: "Statistics", about: "statistics" }] },
  { id: "cloud", label: "Cloud and security", ask: "Which part?", verb: "learning", whole: { doing: "learning cloud and security", about: "cloud and security", tag: "Cloud" },
    parts: [{ label: "Linux" }, { label: "Networking", about: "networking" }, { label: "AWS" }, { label: "Docker" }, { label: "Cyber security", about: "cyber security" }] },
  { id: "speaking", label: "Communication", ask: "Which part?", verb: "working on", whole: { doing: "working on my communication", about: "communication", tag: "Communication" },
    parts: [{ label: "Speaking English", about: "my spoken English" }, { label: "Public speaking", about: "my public speaking" }, { label: "Writing", about: "my writing" }] },
]

export function subjectOf(topic: Topic, part?: Part): Subject {
  if (!part) return topic.whole
  const about = part.about ?? part.label
  return { doing: part.doing ?? `${topic.verb} ${about}`, about, tag: part.tag ?? topic.whole.tag }
}
/** Typed in their own words */
export function ownSubject(text: string): Subject {
  const about = text.trim().replace(/\s+/g, " ").replace(/[.!?,]+$/, "").slice(0, 60)
  // "learning guitar" already is something you do
  const does = /^[a-z]{2,}ing\s+\S/i.test(about)
  const lower = about.charAt(0).toLowerCase() + about.slice(1)
  return does ? { doing: lower, about: lower.replace(/^\S+\s+(for\s+|on\s+)?/, "") } : { doing: `working on ${about}`, about }
}

// Chance, but the same every time for the same person ---------------------------------------------------------

function dice(seed: string) {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  return () => {
    h = (h + 0x6d2b79f5) | 0
    let t = Math.imul(h ^ (h >>> 15), 1 | h)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// The formats -----------------------------------------------------------------------------------------------

type Ink = {
  s: Subject
  mood: Mood
  /** First name, or "" */
  name: string
  college: string
  date: string
  pick: (...of: string[]) => string
  /** The line that fits how it is going */
  by: (lines: Record<Mood, string[]>) => string
}
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
const lines = (...l: (string | false)[]) => l.filter(x => x !== false).join("\n")

/** What is "my resume" to me is "a resume" in a question to others */
const others = (about: string) => !about.startsWith("my ") ? about : /(project|portfolio|resume|idea|startup|app|website|channel|thesis|book|game)$/i.test(about) ? about.replace(/^my /, "a ") : about.slice(3)

const FORMATS: Record<string, (i: Ink) => string> = {
  hello: ({ s, name, college, pick, by }) => lines(
    `${pick("Hey everyone", "Hi all", "Hello Trackr")}${name ? `, ${name} here` : ""}${college ? ` from ${college}` : ""}.`,
    "",
    `These days I'm ${s.doing}. ${by({
      start: ["I've only just started, so everything is new.", "Very early days, but I'm excited."],
      good: ["It's going better than I expected.", "It's starting to make sense, which feels great."],
      stuck: ["It's testing my patience right now.", "I'm a bit stuck, but I'm not dropping it."],
      back: ["I took a break and I'm getting back into it.", "I'd stopped for a while. Not any more."],
    })}`,
    "",
    pick("What are you all working on?", "Say hi if you're on the same thing.", "Who else is here for this?")),

  log: ({ s, pick, by }) => lines(
    pick("Day 1", "Log 01", "Day one, on record"),
    "",
    `Topic: ${s.about}`,
    `Status: ${by({ start: ["just getting started", "page one"], good: ["going well", "on a good run"], stuck: ["stuck, still trying", "confused, not quitting"], back: ["back after a break", "restarting"] })}`,
    `Next: ${pick("a little more tomorrow", "show up again tomorrow", "one more step tomorrow")}`),

  checklist: ({ s, pick, by }) => lines(
    pick("Today's list", "Small wins today", "Done and to do"),
    "",
    "✓ Joined Trackr",
    `✓ ${by({ start: [`Decided to start with ${s.about}`], good: [`Kept going with ${s.about}`], stuck: [`Admitted I'm stuck on ${s.about}`], back: [`Came back to ${s.about}`] })}`,
    `✓ ${pick("Wrote my first post", "Posted instead of only reading")}`,
    `○ ${pick("Do it again tomorrow", "Come back tomorrow")}`),

  question: ({ s, pick, by }) => by({
    start: [`Question for anyone who has been through ${others(s.about)}: what do you wish someone had told you on day one?`, `If you had to start ${others(s.about)} again from zero, what would you do first?`],
    good: [`I'm ${s.doing} and enjoying it. What should I try next to push myself a bit?`, `For people who have done ${others(s.about)}: how did you keep the momentum going?`],
    stuck: [`I'm ${s.doing} and I've hit a wall. What finally made it click for you?`, `Honest question about ${others(s.about)}: how long did it take before it stopped feeling impossible?`],
    back: [`How do you restart ${others(s.about)} after a long break? From the beginning, or right where you left off?`, `Getting back to ${s.about} after a gap. What helped you find your rhythm again?`],
  }) + pick("", "", "\n\nAll advice welcome."),

  oneline: ({ s, by }) => by({
    start: [`Day 1 of ${s.doing}. That's the post.`, `Everyone starts somewhere. I'm starting with ${s.about}.`],
    good: [`Me and ${s.about}: getting along, finally.`, `Some days it just clicks. Today was one of those days with ${s.about}.`],
    stuck: [`${cap(s.about)}: 1. Me: 0. We play again tomorrow.`, `Stuck on ${s.about}. Posting it so I can laugh about it later.`],
    back: [`Took a break from ${s.about}. The break is over.`, `Back to ${s.about}. No big speech, just back.`],
  }),

  vote: ({ s, pick, by }) => lines(
    `${by({ start: ["Help me start right.", "Help me pick."], good: ["Help me plan my next week."], stuck: ["Help me get unstuck."], back: ["Help me get back on track."] })} I'm ${s.doing}. What works best?`,
    "",
    ...(pick("a", "b") === "a"
      ? ["A) Watch first, then practise", "B) Practise from the first minute", "C) Learn it with a friend"]
      : ["A) 30 minutes every single day", "B) Long sessions on weekends", "C) Whenever the mood is right"]),
    "",
    pick("Comment A, B or C.", "A, B or C? Tell me why too.")),

  promise: ({ s, pick, by }) => lines(
    pick("I'm posting this so I can't quietly give up.", "Saying it in public so it counts.", "Putting this here so someone can hold me to it."),
    "",
    `The plan: ${by({ start: [`start ${s.about} and stay with it`], good: [`keep going with ${s.about}, a little every day`], stuck: [`stay with ${s.about} until things click`], back: [`get back to ${s.about}, and this time not stop`] })}.`,
    "",
    pick("If I go quiet, remind me.", "Ask me about it next week.")),

  thenNow: ({ s, by }) => by({
    start: [lines(`Me, for weeks: "I'll start ${s.about} on Monday."`, "", "Me, today: started. It isn't even Monday."), lines(`Before: thinking about ${s.about}.`, `Now: actually doing something about it.`)],
    good: [lines(`Me at the start of ${s.about}: what is going on?`, "", "Me now: okay, I kind of like this."), lines(`${cap(s.about)}, then: confusing.`, `${cap(s.about)}, now: still a little confusing, but fun.`)],
    stuck: [lines(`Me this morning: today I finish ${s.about}.`, "", `Me now: ${s.about} finished me.`), lines(`What I planned: one quick hour of ${s.about}.`, "What happened: we need to talk.")],
    back: [lines(`Me, a while ago: "Just a short break from ${s.about}."`, "", "Me, today: okay, that was not short. Back now."), lines(`Last time I touched ${s.about}: too long ago.`, "Next time: tomorrow.")],
  }),

  buddy: ({ s, college, pick, by }) => lines(
    pick("Looking for a study buddy.", "Anyone want to do this together?", "Two people are harder to stop than one."),
    "",
    `I'm ${s.doing}${by({ start: [" and I'm at the very beginning"], good: [" and it's going well"], stuck: [" and I could use some company"], back: [" again after a break"] })}. ${pick("If you are too, comment and let's check in on each other.", "Same boat? Leave a comment and we'll keep each other going.")}${college ? pick("", ` Anyone from ${college} here?`) : ""}`),

  three: ({ s, college, pick, by }) => lines(
    pick("Three things about me", "Quick intro in three lines", "1, 2, 3, hello"),
    "",
    `1. ${college ? `I study at ${college}` : pick("I'm new here", "This is my first post")}`,
    `2. I'm ${s.doing}`,
    `3. ${by({ start: ["I have no idea what I'm doing yet, and that's fine", "I'm at step one and happy about it"], good: ["I'm enjoying it more than I thought I would"], stuck: ["I'm stuck right now, so be nice", "I ask a lot of questions"], back: ["I stopped once. I'm not stopping again"] })}`,
    "",
    pick("Your turn.", "Now you.", "Tell me your three.")),

  oneTip: ({ s, pick, by }) => lines(
    `${pick("One tip.", "Give me one tip.", "Just one tip, please.")} The topic is ${s.about}.`,
    "",
    `${by({ start: ["I'm brand new to it.", "Pretend I know nothing, because I don't."], good: ["It's going fine, I just want to get better."], stuck: ["I'm stuck, so make it a good one."], back: ["I'm picking it up again after a break."] })} ${pick("I'll try the best one tomorrow and tell you how it went.", "I'll actually try it and report back.")}`),

  toFuture: ({ s, date, pick, by }) => lines(
    pick("Dear future me,", "Note to future me:", "To me, a few months from now:"),
    "",
    `On ${date} you were ${s.doing.replace(/\bmy\b/g, "your")}. ${by({ start: ["You had just begun and everything looked big."], good: ["It was going well and you were proud of it."], stuck: ["You were stuck and you kept at it anyway."], back: ["You had stopped, and you chose to come back."] })}`,
    "",
    pick("Hope you kept going.", "I hope this makes you smile.", "Don't forget how this felt.")),

  status: ({ s, pick, by }) => lines(
    pick("Current status", "Status report", "Live from my desk"),
    "",
    `Working on: ${s.about}`,
    `Energy: ${pick("decent", "powered by chai", "surprisingly good")}`,
    `Confidence: ${by({ start: ["loading", "just installed"], good: ["going up", "better than last week"], stuck: ["missing, please return if found", "hiding"], back: ["restarting", "coming back slowly"] })}`,
    `Giving up: ${pick("no", "not today", "not an option")}`),

  honest: ({ s, pick, by }) => lines(
    pick("I almost didn't post this.", "First posts are awkward, so here goes.", "Nobody asked, but here I am."),
    "",
    by({
      start: [`I'm only at the beginning with ${s.about}, and it felt too small to share. But everyone here started somewhere too.`],
      good: [`I'm ${s.doing}, it's going well, and I wanted to tell someone.`],
      stuck: [`I'm ${s.doing} and right now it's hard. Feels better just writing that down.`],
      back: [`I stopped ${s.doing} for a while and felt bad about it. Today I'm back, and that's enough.`],
    })),

  bet: ({ s, pick, by }) => lines(
    pick("A month from now I want to scroll back to this post", "Saving this post for next month. I want to read it again") + by({
      start: [` and laugh at how new ${s.about} felt.`, ` and see how far I got from zero.`],
      good: [` and see how much further I got with ${s.about}.`],
      stuck: [` and wonder why ${s.about} ever scared me.`],
      back: [` and be able to say I didn't stop again.`],
    }),
    "",
    `Today: ${s.doing}.`,
    pick("See you in a month.", "Let's see.")),

  simple: ({ s, pick, by }) => `${pick("First post. Nothing fancy.", "Okay, first post.", "Breaking the ice.")} I'm ${s.doing}${by({ start: [", still at the very start", ", and I just began"], good: [", and it's going well", ", and I'm enjoying it"], stuck: [", and it's not easy right now", ", slowly"], back: [", again, after a break"] })}. ${pick("What did you work on today?", "What's everyone else building or studying?", "Tell me what you're on, I'm curious.")}`,
}
export const FORMAT_IDS = Object.keys(FORMATS)

export type Draft = { format: string; text: string }

/**
 * Every format, written for this person.
 * @param recent formats of the newest first posts in the feed, newest first: they come last
 */
export function writeDrafts(s: Subject, mood: Mood, who: { id: string; name: string; college?: string | null }, recent: string[] = [], now = new Date()): Draft[] {
  const order = dice(`${who.id}|order|${s.about}`)
  const ids = FORMAT_IDS.map(id => ({ id, at: order() })).sort((a, b) => a.at - b.at).map(f => f.id)
  const age = (id: string) => { const i = recent.indexOf(id); return i < 0 ? Infinity : i }
  // Nobody's recent format first; among the used ones, the one used longest ago
  ids.sort((a, b) => (age(a) === age(b) ? 0 : age(b) - age(a)))
  const college = (who.college || "").trim()
  return ids.map(format => {
    const roll = dice(`${who.id}|${format}|${s.about}|${mood}`)
    const pick = (...of: string[]) => of[Math.floor(roll() * of.length)]
    let text = FORMATS[format]({
      s, mood, pick, by: l => pick(...l[mood]), name: who.name,
      college: college.length <= 60 ? college : "",
      date: now.toLocaleDateString("en-GB", { day: "numeric", month: "long" }),
    })
    // Some carry a hashtag, most don't
    if (s.tag && roll() < 0.35) text += `\n\n#${s.tag}`
    return { format, text }
  })
}

/** Different words from every person who says hello, too */
export function greeting(name: string, seed: string) {
  const roll = dice(seed), n = name ? ` ${name}` : ""
  const all = [
    `Welcome${n}! Good to have you here.`, `Hey${n}, welcome to Trackr!`, `Nice first post${n}. Welcome!`, `Hi${n}! Glad you posted. Keep going.`,
    `Welcome in${n}! Looking forward to your next one.`, `Great start${n}. See you tomorrow?`, `Hello${n}! Happy to see you here.`, `First one done${n}, nice. Welcome!`,
  ]
  return all[Math.floor(roll() * all.length)]
}
