/**
 * Someone's first post, written from three taps: what they are working on, which part of it, and the line that is
 * true for them right now ("I understand the solution but can't write it on my own").
 *
 * There are many formats (a question, a plan, a hello, one plain line...), each with several ways to say it. The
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

/** `doing` follows "I'm", `about` is a thing: "learning React" and "React" */
export type Subject = { doing: string; about: string; tag?: string }
type Part = { label: string; doing?: string; about?: string; tag?: string }
/** Where someone stands. `new`: at the beginning, `up`: going well, `hard`: it isn't, `back`: after a break */
type Mood = "new" | "up" | "hard" | "back"
/** What someone says about themself, picked from a list or typed. This is what makes the post theirs. */
export type Truth = { say: string; /** The same thing, said another way */ or?: string; mood?: Mood }
type TopicId = "dsa" | "web" | "app" | "ai" | "exams" | "project" | "jobs" | "design" | "data" | "cloud" | "speaking"
export type Topic = {
  id: TopicId; label: string; ask: string; verb: string; whole: Subject; parts: Part[]
  truths: Truth[]
  /** What students on this really ask each other */
  asks: string[]
  /** What someone could do about it this week; follows "I'll" */
  plans: string[]
}
const is = (mood: Mood, ...lines: [string, string][]): Truth[] => lines.map(([say, or]) => ({ say, or, mood }))

export const TOPICS: Topic[] = [
  { id: "dsa", label: "DSA", ask: "Which part?", verb: "learning", whole: { doing: "learning DSA", about: "DSA", tag: "DSA" },
    parts: [{ label: "Arrays", about: "arrays" }, { label: "Recursion", about: "recursion" }, { label: "Linked lists", about: "linked lists" }, { label: "Trees", about: "trees" }, { label: "Graphs", about: "graphs" }, { label: "DP", about: "dynamic programming" }],
    truths: [...is("hard", ["I understand the solution but can't write it on my own", "Reading a solution is fine, writing one from scratch is where I get stuck"], ["I forget the approach after two days", "I solve something, and two days later I can't remember how"]), ...is("new", ["I've watched videos but barely practised", "So far it's mostly been videos and very little practice"]), ...is("up", ["I'm solving a little every day", "A little every day, nothing heroic"], ["I solved one without looking at the answer", "Got through one without opening the solution"]), ...is("back", ["I stopped for months and I'm starting again", "I hadn't touched it for months until now"])],
    asks: ["Do you follow a sheet or just pick problems?", "How long do you try before opening the solution?", "Do you write it on paper first?", "How do you revise old problems?", "C++ or Java for this?"],
    plans: ["do two problems a day and not open the solution for the first 30 minutes", "go back to the problems I couldn't solve", "do one topic at a time instead of jumping around"] },
  { id: "web", label: "Web dev", ask: "What are you using?", verb: "learning", whole: { doing: "learning web development", about: "web development", tag: "WebDev" },
    parts: [{ label: "HTML & CSS", about: "HTML and CSS" }, { label: "JavaScript" }, { label: "React" }, { label: "Next.js" }, { label: "Backend", about: "backend development" }],
    truths: [...is("hard", ["I can follow a tutorial but get lost when I start from a blank file", "Tutorials make sense, then I open an empty file and don't know what to type"], ["I spend more time fixing CSS than writing code", "Most of my time goes into CSS that won't behave"]), ...is("new", ["I only know the basics so far", "I know the basics and that's about it"]), ...is("up", ["I'm building something small to learn it", "Trying to learn it by making something small"], ["I put my first page online", "My first page is online now"]), ...is("back", ["I left it halfway last time", "Last time I got halfway and stopped"])],
    asks: ["What should I build after the usual to-do app?", "Did you learn it from docs or videos?", "How much JavaScript is enough before React?", "What was the first thing you built on your own?"],
    plans: ["build one small page without a tutorial", "make something of my own, however small", "read the docs before opening YouTube"] },
  { id: "exams", label: "Exams", ask: "Which one?", verb: "preparing for", whole: { doing: "preparing for my exams", about: "my exams" },
    parts: [{ label: "Semester exams", about: "my semester exams" }, { label: "Board exams", about: "my board exams" }, { label: "GATE", tag: "GATE" }, { label: "JEE", tag: "JEE" }, { label: "NEET", tag: "NEET" }],
    truths: [...is("hard", ["The syllabus is long and I'm behind", "I'm behind and there's a lot left to cover"], ["I study, then forget it a week later", "Things I studied last week are already gone"], ["I keep picking up my phone", "My phone is the main problem, if I'm honest"]), ...is("new", ["I haven't really started yet", "I keep saying I'll start and haven't"]), ...is("up", ["I'm keeping up with my timetable for once", "For once I'm actually following my timetable"]), ...is("back", ["I lost two weeks and I'm catching up", "Two weeks went by with nothing done, so I'm catching up"])],
    asks: ["Do you finish the syllabus first or start previous year papers early?", "How many hours do you actually study in a day?", "How do you revise without reading everything again?", "Morning or late night, what works for you?"],
    plans: ["finish one chapter a day and solve questions from it the same evening", "do previous year papers before touching a new chapter", "keep my phone in another room while I study"] },
  { id: "project", label: "A project", ask: "What kind?", verb: "working on", whole: { doing: "working on a project", about: "my project" },
    parts: [{ label: "College project", about: "my college project" }, { label: "Final year project", about: "my final year project" }, { label: "Side project", about: "my side project" }, { label: "My portfolio", about: "my portfolio" }],
    truths: [...is("new", ["I have the idea but nothing built yet", "The idea is there, the code isn't"], ["I'm still deciding what to build", "I have a few ideas and can't pick one"]), ...is("up", ["The first version works", "The first version is running"], ["It's slowly coming together", "Slow, but it's getting somewhere"]), ...is("hard", ["One bug has been bothering me for days", "I've been stuck on the same bug for days"]), ...is("back", ["I left it for a while and opened it again today", "Opened it again today after a long time"])],
    asks: ["How do you decide what to leave out of the first version?", "Do you plan everything first or just start?", "Do you work alone or with a team?", "How do you finish things instead of starting new ones?"],
    plans: ["get the smallest version working first", "fix one thing a day", "show it to one person before adding more"] },
  { id: "ai", label: "AI and ML", ask: "Which part?", verb: "studying", whole: { doing: "studying AI and machine learning", about: "machine learning", tag: "MachineLearning" },
    parts: [{ label: "Python", tag: "Python" }, { label: "Machine learning", about: "machine learning" }, { label: "Deep learning", about: "deep learning" }, { label: "Building with LLMs", doing: "building with LLMs", about: "LLMs" }],
    truths: [...is("hard", ["The maths is slowing me down", "I get stuck on the maths more than the code"], ["I can run the notebook but can't explain why it works", "The notebook runs, but I couldn't tell you why"]), ...is("new", ["I'm still on the basics", "Still early, still basics"]), ...is("up", ["I trained my first model", "Got my first model trained"], ["I'm working through a course, one lesson a day", "One lesson a day from a course, that's the routine"]), ...is("back", ["I dropped a course halfway and picked it up again", "Went back to a course I had left in the middle"])],
    asks: ["How much maths do you really need at the start?", "Course first or a small project first?", "Which dataset did you start with?", "Do you code things from scratch or go straight to the library?"],
    plans: ["finish one lesson a day and write the code myself", "take one small dataset and do it end to end", "write down the maths I don't get and sort it out"] },
  { id: "jobs", label: "Placements", ask: "What's first?", verb: "working on", whole: { doing: "preparing for placements", about: "placement prep", tag: "Placements" },
    parts: [{ label: "Aptitude", doing: "practising aptitude for placements", about: "aptitude" }, { label: "My resume", about: "my resume" }, { label: "Interviews", doing: "preparing for interviews", about: "interview prep" }, { label: "Finding an internship", doing: "looking for an internship", about: "the internship search" }],
    truths: [...is("hard", ["I've applied to many places and heard nothing back", "Sent a lot of applications, no replies yet"], ["I go blank when someone asks me about myself", "\"Tell me about yourself\" still makes me go blank"]), ...is("new", ["I don't know where to begin", "There's so much advice that I can't tell where to begin"], ["My resume is almost empty", "There isn't much on my resume yet"]), ...is("up", ["I'm doing a bit every day", "A bit every day, that's all I can manage with classes"]), ...is("back", ["I gave up on it last semester and I'm trying again", "Last semester I gave up on this, so this is round two"])],
    asks: ["What did you put on your resume with no experience?", "How many months before placements did you start?", "Do referrals really make a difference?", "What did they ask you in your first interview?"],
    plans: ["fix my resume and ask one senior to look at it", "do one mock interview, even if it goes badly", "apply to a few places a day and keep a list"] },
  { id: "app", label: "App dev", ask: "What are you using?", verb: "learning", whole: { doing: "learning app development", about: "app development", tag: "AppDev" },
    parts: [{ label: "Flutter" }, { label: "React Native" }, { label: "Kotlin" }, { label: "Swift" }],
    truths: [...is("hard", ["Setting it up took longer than writing any code", "I spent more time on setup errors than on code"], ["I understand the screens but not state management", "Making screens is okay, state management isn't"]), ...is("new", ["I've only just installed everything", "Just got everything installed"]), ...is("up", ["I got my first screen running on my own phone", "My first screen is running on my own phone"], ["I'm building a small app to learn it", "Making a small app so I actually learn it"]), ...is("back", ["I started it last year and never finished an app", "Started last year, never finished a single app"])],
    asks: ["What was the first app you finished?", "Flutter or native, if you had to start today?", "How do you test it without a good phone?", "Is it worth publishing a small app?"],
    plans: ["finish one small app, even an ugly one", "build one screen a day", "stop switching frameworks and stay with this one"] },
  { id: "design", label: "Design", ask: "What kind?", verb: "learning", whole: { doing: "learning design", about: "design", tag: "Design" },
    parts: [{ label: "UI design" }, { label: "Figma" }, { label: "Graphic design", about: "graphic design" }, { label: "Video editing", about: "video editing" }],
    truths: [...is("hard", ["I can tell when something looks wrong but not why", "I can see it looks off, I just can't say why"], ["My work never looks like what I had in mind", "What I make and what I pictured are still far apart"]), ...is("new", ["I'm still learning the tools", "Still finding my way around the tools"]), ...is("up", ["I'm copying designs I like to understand them", "Right now I remake designs I like to see how they work"], ["I finished a piece I actually like", "Finally made something I like looking at"]), ...is("back", ["I haven't made anything in months", "It's been months since I made anything"])],
    asks: ["How did you get better at picking colours?", "Do you copy good work to learn, or start from scratch?", "Where do you find ideas?", "Who do you show your work to?"],
    plans: ["remake one screen I like every day", "finish one piece and ask for feedback", "learn spacing and type before anything fancy"] },
  { id: "data", label: "Data", ask: "Which part?", verb: "learning", whole: { doing: "learning data analysis", about: "data analysis", tag: "DataAnalysis" },
    parts: [{ label: "SQL" }, { label: "Excel" }, { label: "Power BI" }, { label: "Statistics", about: "statistics" }],
    truths: [...is("hard", ["I know the syntax but freeze on real questions", "The syntax is fine, real questions still stop me"], ["I don't know what to ask the data", "I open a dataset and don't know what to look for"]), ...is("new", ["I'm on the basics", "Only the basics so far"]), ...is("up", ["I practise a few questions a day", "A few questions a day, most days"], ["I made my first dashboard", "Finished my first dashboard"]), ...is("back", ["I learned some of it before and forgot most of it", "I learned this once and forgot most of it"])],
    asks: ["Where do you find data that isn't boring?", "What should I learn after this?", "What did your first project look like?", "How do you practise without a job in it?"],
    plans: ["solve five questions a day", "take one dataset and answer three questions from it", "redo the basics properly"] },
  { id: "cloud", label: "Cloud and security", ask: "Which part?", verb: "learning", whole: { doing: "learning cloud and security", about: "cloud and security", tag: "Cloud" },
    parts: [{ label: "Linux" }, { label: "Networking", about: "networking" }, { label: "AWS" }, { label: "Docker" }, { label: "Cyber security", about: "cyber security" }],
    truths: [...is("hard", ["There are too many terms and I mix them up", "So many terms, and I keep mixing them up"], ["I can copy the commands but don't know what they do", "I'm copying commands without really knowing what they do"]), ...is("new", ["I'm starting from zero", "Zero background in this"]), ...is("up", ["I set something up myself and it worked", "Set something up on my own and it worked"], ["I'm doing a small lab every day", "One small lab a day"]), ...is("back", ["I started a course before and never finished it", "There's an unfinished course from last time"])],
    asks: ["Certificate first or hands-on first?", "How do you practise without spending money?", "What do you wish you had learned earlier?", "Do you take notes or just keep using it?"],
    plans: ["do one small lab a day", "write down every command I use and what it does", "break something on purpose and fix it"] },
  { id: "speaking", label: "Communication", ask: "Which part?", verb: "working on", whole: { doing: "working on my communication", about: "communication", tag: "Communication" },
    parts: [{ label: "Speaking English", about: "my spoken English" }, { label: "Public speaking", about: "my public speaking" }, { label: "Writing", about: "my writing" }],
    truths: [...is("hard", ["I know what to say but it doesn't come out", "The words are in my head and stay there"], ["I stay quiet in groups", "In a group I'm usually the quiet one"]), ...is("new", ["I've been avoiding this for years", "I've put this off for years"]), ...is("up", ["I spoke up in class this week", "Said something in class this week, which I normally don't"], ["I'm practising a little every day", "A few minutes of practice every day"]), ...is("back", ["I practised for a while, then stopped", "I was regular for a while, then stopped"])],
    asks: ["Who do you practise with?", "Did recording yourself help?", "How did you stop being nervous?", "What helped you more, reading or talking?"],
    plans: ["talk for five minutes a day, even if it's to myself", "ask one question in class", "write something short every day"] },
]
/** When the topic itself was typed */
const ANY: Pick<Topic, "truths" | "asks" | "plans"> = {
  truths: [...is("new", ["I'm just getting started", "Still at the very beginning"]), ...is("up", ["I'm doing a little every day", "A little every day"], ["It's going better than I thought", "Going better than I thought it would"]), ...is("hard", ["It's harder than I expected", "Harder than it looked from outside"], ["I don't know what to do next", "I'm not sure what the next step is"]), ...is("back", ["I stopped for a while and I'm back at it", "Took a long gap, back at it now"])],
  asks: ["How did you start?", "What helped you the most?", "How do you keep going on days you don't feel like it?", "What would you do differently?"],
  plans: ["give it half an hour a day", "finish one small thing before starting another", "do a little even on bad days"],
}
export const truthsFor = (topic: Topic | null) => (topic ?? ANY).truths

export function subjectOf(topic: Topic, part?: Part): Subject {
  if (!part) return topic.whole
  const about = part.about ?? part.label
  return { doing: part.doing ?? `${topic.verb} ${about}`, about, tag: part.tag ?? topic.whole.tag }
}
const tidy = (text: string) => text.trim().replace(/\s+/g, " ")
/** Typed in their own words */
export function ownSubject(text: string): Subject {
  const about = tidy(text).replace(/[.!?,]+$/, "").slice(0, 60)
  // "learning guitar" already is something you do
  const does = /^[a-z]{2,}ing\s+\S/i.test(about)
  const lower = about.charAt(0).toLowerCase() + about.slice(1)
  return does ? { doing: lower, about: lower.replace(/^\S+\s+(for\s+|on\s+)?/, "") } : { doing: `working on ${about}`, about }
}
export const ownTruth = (text: string): Truth => ({ say: cap(tidy(text).replace(/[.,]+$/, "")) })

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
// Written the way students write: plain, short, one thought. No slogans, no jokes made for them, no labels.

type Ink = {
  s: Subject
  /** `doing` and `about` as others would say them: "working on a project", not "my project" */
  doing: string
  about: string
  mood?: Mood
  /** Their own line, as a sentence */
  say: string
  ask: string
  plan: string
  /** First name, or "" */
  name: string
  college: string
  pick: (...of: string[]) => string
}
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
/** For the middle of a sentence: "I", "I'm" and names keep their capital */
const low = (t: string) => (/^(I\b|[A-Z]{2}|C\+\+|Flutter|JavaScript)/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1))
const bare = (t: string) => t.replace(/[.]$/, "")
/** Typed on a phone, without the shift key. Short names like GATE and SQL stay. */
const lazy = (t: string) => t.replace(/[A-Za-z']+/g, w => (w.length > 1 && w === w.toUpperCase() ? w : w.toLowerCase())).replace(/\.(?=\n|$)/g, "")
const sentence = (t: string) => (/[!?]$/.test(t) ? t : `${t}.`)
const para = (...l: string[]) => l.filter(Boolean).join("\n\n")

const others = (text: string) => text.replace(/\bmy (?=[\w ]*(?:project|portfolio|resume|idea|startup|app|website|channel|book|game)$)/, "a ").replace(/\bmy /, "")

/** "" means: doesn't fit this person */
const FORMATS: Record<string, (i: Ink) => string> = {
  plain: ({ s, say, pick }) => `${pick(`${cap(s.doing)} these days.`, `I'm ${s.doing} right now.`, `Currently ${s.doing}.`)} ${say}`,
  lazy: ({ s, say, pick }) => lazy(`${pick(`been ${s.doing} lately.`, `${s.doing} these days.`)} ${say}`),
  lazyAsk: ({ s, say, ask }) => lazy(`${s.doing}. ${say}\n\n${ask}`),
  sayFirst: ({ s, say, pick }) => `${say} ${pick(`I'm ${s.doing}.`, `Currently ${s.doing}.`)}`,
  sayAsk: ({ s, say, ask }) => `I'm ${s.doing}. ${say} ${ask}`,
  askOnly: ({ s, ask, pick }) => para(ask, pick(`Asking because I'm ${s.doing}.`, `I'm ${s.doing} and curious how others do it.`)),
  advice: ({ about, ask, pick }) => `${pick("Need some advice on", "Question about", "Quick question on")} ${about}. ${ask}`,
  seniors: ({ s, say, mood, pick }) => mood && mood !== "up" ? `Seniors, ${pick("how did you deal with this?", "I need some help here.")} I'm ${s.doing}. ${say}` : "",
  doubts: ({ about, say, mood, pick }) => (mood === "hard" || mood === "new") && !about.startsWith("the ") ? `Is anyone here good ${about.startsWith("a ") ? "with" : "at"} ${about}? ${pick("I have a few small doubts.", "I have some basic doubts and nobody to ask.")} ${say}` : "",
  hello: ({ s, say, name, college, pick }) => name ? para(`${pick("Hi", "Hey", "Hello")}, I'm ${name}${college ? pick(` from ${college}`, `. I study at ${college}`) : ""}.`, `I'm ${s.doing}. ${say}`) : "",
  helloShort: ({ s, name, college, pick }) => name ? `${name}${college ? `, ${college}` : " here"}. ${cap(s.doing)}. ${pick("What about you?", "What are you all studying?", "Nice to meet you all.")}` : "",
  joined: ({ s, say, pick }) => `${pick("Joined today.", "Just made an account.", "New here.")} I'm ${s.doing}. ${say}`,
  anyone: ({ doing, say, pick }) => `${pick(`Anyone else ${doing}?`, `Is anyone here ${doing} too?`)} ${say}`,
  myCollege: ({ doing, say, college }) => college ? `Anyone from ${college} ${doing}? ${say}` : "",
  plan: ({ s, plan, pick }) => `${cap(s.doing)}. ${pick("This week", "From today", "For the next few days")} I'll ${plan}.`,
  sayPlan: ({ s, say, plan, pick }) => para(`I'm ${s.doing}. ${say}`, `${pick("So this week I'll", "This week I'll", "From tomorrow I'll")} ${plan}.`),
  planAsk: ({ s, plan, pick }) => `I'm ${s.doing} and thinking I should ${plan}. ${pick("Does that make sense?", "Would that work?", "Or is there a better way?")}`,
  update: ({ s, say, pick }) => `I'm ${s.doing}. ${say} ${pick("I'll post again in a week and say how it went.", "Will write here again when there's some progress.")}`,
  track: ({ s, say, pick }) => `${pick("I'll use this to keep track of", "Going to post here about")} ${s.about}, mostly so I stay regular. ${say}`,
  normal: ({ s, say, mood }) => mood === "hard" ? `I'm ${s.doing}. ${say} Is that normal?` : "",
  howLong: ({ s, say, mood, pick }) => mood === "hard" ? `${say} ${pick("How long did it take you to get past this?", "What did you do when this happened to you?")} I'm ${s.doing}.` : "",
  late: ({ doing, mood, pick }) => mood === "new" || mood === "back" ? `When did you start ${doing}? ${pick("I'm only doing it now and feel a bit late.", "It feels like everyone else is ahead of me.")}` : "",
  admit: ({ s, say, mood, pick }) => mood && mood !== "up" ? `${pick("Honestly,", "To be honest,", "I'll admit it,")} ${low(say)} I'm ${s.doing} and ${mood === "back" ? "I don't want to stop halfway again" : "I want to do it properly"}.` : "",
  smallThing: ({ s, say, mood, pick }) => mood === "up" ? `I'm ${s.doing}. ${say} ${pick("Small thing, but I'm happy with it.", "Not a big deal to most people, but it is to me.")}` : "",
  nextUp: ({ s, say, mood }) => mood === "up" ? `I'm ${s.doing}. ${say} What would you do next?` : "",
  regular: ({ s, pick }) => `Not aiming for anything big right now. Just ${s.doing} and trying to be regular${pick(".", " with it.")}`,
  again: ({ s, plan, mood, pick }) => mood === "back" ? `${pick("Starting again with", "Back to")} ${s.about} after a gap. This time I'll ${plan}.` : "",
  whereStart: ({ s, say, mood }) => mood === "new" ? `I'm ${s.doing}. ${say} If you've done this already, where would you start?` : "",
  resources: ({ about, pick }) => `${pick("What did you use for", "Any good resources for")} ${about}? ${pick("Free ones if possible.", "Videos, notes, books, anything that actually helped.", "I've saved too many links and need to pick one.")}`,
  partner: ({ doing, say, pick }) => `Looking for someone who's also ${doing}. ${say} ${pick("We could check in every few days.", "Even just sharing progress would help.")}`,
  full: ({ s, say, plan, ask }) => para(`I'm ${s.doing}.`, say, `Plan for this week: ${plan}.`, ask),
  notes: ({ s, say, plan }) => [`${cap(s.doing)}.`, `- ${low(bare(say))}`, `- this week: ${plan}`].join("\n"),
}
export const FORMAT_IDS = Object.keys(FORMATS)

export type Draft = { format: string; text: string }

/**
 * Every format that fits, written for this person.
 * @param recent formats of the newest first posts in the feed, newest first: they come last
 */
export function writeDrafts(topic: Topic | null, s: Subject, truth: Truth, who: { id: string; name: string; college?: string | null }, recent: string[] = []): Draft[] {
  const order = dice(`${who.id}|order|${s.about}`)
  const ids = FORMAT_IDS.map(id => ({ id, at: order() })).sort((a, b) => a.at - b.at).map(f => f.id)
  const age = (id: string) => { const i = recent.indexOf(id); return i < 0 ? Infinity : i }
  // Nobody's recent format first; among the used ones, the one used longest ago
  ids.sort((a, b) => (age(a) === age(b) ? 0 : age(b) - age(a)))
  const college = (who.college || "").trim()
  const { asks, plans } = topic ?? ANY
  return ids.map(format => {
    const roll = dice(`${who.id}|${format}|${s.about}|${truth.say}`)
    const pick = (...of: string[]) => of[Math.floor(roll() * of.length)]
    const text = FORMATS[format]({
      s, mood: truth.mood, pick, doing: others(s.doing), about: others(s.about), say: sentence(pick(truth.say, truth.or ?? truth.say)), ask: pick(...asks), plan: pick(...plans),
      name: who.name, college: college.length <= 60 ? college : "",
    })
    // A few carry a hashtag, most don't
    return { format, text: text && s.tag && roll() < 0.15 ? `${text}\n\n#${s.tag}` : text }
  }).filter(d => d.text)
}

/** Different words from every person who says hello, too */
export function greeting(name: string, seed: string) {
  const roll = dice(seed), n = name ? ` ${name}` : ""
  const all = [
    `Hi${n}, welcome!`, `Hey${n}, good to see you here.`, `Welcome${n}! How's it going so far?`, `Hi${n}! All the best with this.`,
    `Welcome${n}. Do post how it goes.`, `Hey${n}, nice to have you here.`, `Hi${n}, welcome. I'm around if you need help.`, `Hello${n}! Keep us posted.`,
  ]
  return all[Math.floor(roll() * all.length)]
}
