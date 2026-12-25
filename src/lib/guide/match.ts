import { TOPICS, type Topic } from "./topics"

/** Finds the answer to a question typed the way people type: short, misspelled, half Hindi. */

// Said around a question, not part of it
const FILLER = new Set(("a an the is are am was were be been do does did to of in on at for from and or but if it its this that these those there here my me i we you your u ur can could would should will shall may please plz pls tell show give want need like just so then than how what when where why which who whom " +
  "kaise kya kyu kyun kab kahan kaun hai hain ho hota hoti karu karun karna kare karo krna kru krte karte mera meri mere mujhe mai main ka ki ke ko se me par aur bhi nahi nhi batao btao bhai bro sir hey hi hello any some about get got have has had with as by not no yes ok also using app trackr kaha milega milegi milta mile raha rahi rahe aa aata gayi gaya gaye bata samajh").split(" "))
// They do count for the phrases that are made of them ("who are you", "about trackr")
const SAME: Record<string, string> = {
  pic: "photo", pics: "photo", photos: "photo", tasveer: "photo", img: "image", images: "image", msg: "message", msgs: "message", dm: "message", texts: "message",
  colour: "color", colors: "color", colours: "color", pwd: "password", passwd: "password", pasword: "password", notif: "notification", notifs: "notification",
  naukri: "job", nokri: "job", paise: "money", paisa: "money", rupees: "money", muft: "free", banaya: "made", banaye: "made", likhu: "write", likhna: "write", likho: "write",
  hatana: "delete", hatao: "delete", hataye: "delete", badlu: "change", badalna: "change", badle: "change", band: "off", chalu: "on", dost: "friend", friends: "friend",
  posting: "post", posts: "post", posted: "post", intern: "internship", oppurtunity: "opportunity", oppurtunities: "opportunities", hackthon: "hackathon", toot: "broke", tut: "broke", tuti: "broke", dikkat: "problem", samasya: "problem",
  removed: "remove", deleted: "delete", deleting: "delete", editing: "edit", changing: "change", changed: "change", cannot: "cant", unable: "cant", scoring: "score", scored: "score", forgotten: "forgot", missed: "miss",
}
const same = (w: string) => SAME[w] ?? w

export const wordsOf = (text: string) =>
  text.toLowerCase().replace(/['’`]/g, "").replace(/log\s+in\b/g, "log in login").replace(/[^\p{L}\p{N}@]+/gu, " ").trim().split(" ").filter(Boolean).map(same)

/** One slip of the finger in a longer word */
function close(a: string, b: string): boolean {
  if (a === b) return true
  const [s, l] = a.length < b.length ? [a, b] : [b, a]
  if (s.length < 5 || l.length - s.length > 1) return l === `${s}s` && s.length > 2
  let i = 0
  while (i < s.length && s[i] === l[i]) i++
  if (s.length !== l.length) return s.slice(i) === l.slice(i + 1)
  // Two letters swapped, or a wrong one in a long word: "change" and "charge" are both words
  return (s.length > 6 && s.slice(i + 1) === l.slice(i + 1)) || (s[i] === l[i + 1] && s[i + 1] === l[i] && s.slice(i + 2) === l.slice(i + 2))
}

const PHRASES = TOPICS.flatMap(t => [...t.ask, t.q].map(p => ({ t, words: wordsOf(p), own: p === t.q })))

/** Words that Trackr has no claim to: on their own, half of a question, they prove nothing ("binary search") */
const COMMON = new Set("search code pay position idea internet loading problem error slow issue questions program contest competition money points marks display bio call alert stuck owner developer creator website event rank fake trust password email free ai cost price color profile".split(" "))

export type Match = { topic: Topic; score: number; /** Fits by one everyday word only */ weak: boolean; /** How much of the question the answer is about, 0 to 1 */ covers: number }

export function findTopics(question: string): Match[] {
  const words = wordsOf(question)
  const told = words.filter(w => !FILLER.has(w))
  const best = new Map<Topic, { score: number; weak: boolean; hit: Set<string> }>()
  for (const { t, words: phrase, own } of PHRASES) {
    const hits = phrase.map(p => words.find(w => close(w, p)))
    if (!phrase.length || (own ? words.length !== phrase.length : false) || hits.some(h => !h)) continue
    const heavy = phrase.filter(p => !FILLER.has(p)).length
    const score = own ? 20 : heavy * 2 + (phrase.length - heavy) * 0.6 + phrase.join("").length / 40
    const was = best.get(t) ?? { score: 0, weak: true, hit: new Set<string>() }
    // The best phrase decides; others that fit as well help a little
    was.score = Math.max(was.score, score) + Math.min(was.score, score) * 0.12
    if (heavy > 1 || !COMMON.has(phrase[0])) was.weak = false
    hits.forEach(h => h && was.hit.add(h))
    best.set(t, was)
  }
  return [...best]
    .map(([topic, { score, weak, hit }]) => ({ topic, score, weak, covers: told.length ? told.filter(w => hit.has(w)).length / told.length : 1 }))
    .sort((a, b) => b.score - a.score)
}

/** Hello, thanks, bye: answered without looking anything up */
export function smallTalk(question: string, name: string): string | null {
  const t = question.toLowerCase().replace(/[^\p{L}\s]/gu, " ").replace(/\s+/g, " ").trim()
  if (/^(hi+|hey+|hello+|hii+|yo|hola|namaste|namaskar|salaam|assalamualaikum|good (morning|evening|afternoon)|sup|whats up)( (tracky|trackr|there|bro|bhai|dear))?$/.test(t)) return `Hey${name ? ` ${name}` : ""}! What would you like to know?`
  if (/^(thanks?( you| u)?|thank you( so much| very much)?|thx|ty|shukriya|dhanyavaad|great|nice|cool|awesome|good|perfect|got it|ok(ay)?|okk+|hmm+)( (tracky|trackr|bro|bhai|a lot|yaar))?$/.test(t)) return "Any time. I'm right behind the pencil."
  if (/^(bye+|good ?bye|good night|gn|see (you|ya)( later)?|cya|tata)( (tracky|trackr|bro|bhai))?$/.test(t)) return "See you. Don't forget today's post!"
  if (/^(how are (you|u)|how r u|kaise ho|kaisa hai|kya haal( hai)?)( (tracky|trackr|bro|bhai))?$/.test(t)) return "Fresh as ever. Berries don't get tired. How can I help?"
  if (/^(i love you|love (you|u)|ily|marry me)( (tracky|trackr))?$/.test(t)) return "That's sweet. I'm taken, though: I'm married to the pencil."
  if (/\bjoke\b/.test(t)) return "Why did the student bring a ladder to the exam? They heard the marks were high."
  return null
}

/** "What is encryption" can be homework. For these words the AI answers, with our notes next to it. */
const DEFINE = /^\s*(what('?s| is| are| does)|define|explain|meaning of|difference between|types? of|tell me about)\b|\b(kya (hai|hota hai|hote hain|h)|matlab|mean(s|ing)?)\s*\??\s*$/i
const GENERAL = new Set("encryption password theme code resume opportunities opp-apply opp-save message offline free help-writing data problem mention install report avatar photo profile events save comment contact shortcuts".split(" "))

/**
 * Sure enough to answer without asking further? One word in common is not much: "binary search" is not about finding
 * people. When an AI can be asked, half a question in common is not enough either ("message queue").
 */
export function isSure(m: Match | undefined, question = "", ai = false): boolean {
  if (!m) return false
  if (!ai) return m.covers > 0.5 || (m.covers === 0.5 && !m.weak)
  if (m.score >= 20) return true
  return m.covers > 0.5 && !(GENERAL.has(m.topic.id) && DEFINE.test(question) && !/\b(trackr|my|mera|meri|mere|here|app)\b/i.test(question))
}
