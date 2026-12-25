/** Code blocks (```), so that they are left exactly as they are. Every second piece is one. */
export const splitCode = (text: string) => text.split(/(```[\s\S]*?(?:```|$))/)

/** What a model adds around a post, or writes although nobody talks like that */
export function tidyDraft(answer: string, draft: string): string {
  let t = answer
    .replace(/^\s*-{3,}\s*$/gm, "")
    .replace(/^\s*(here(?:'|’)?s (?:the|your|a) [^\n:]{0,40}:|(?:post|draft|rewritten post)\s*:)\s*/i, "")
    .trim()
  if (/^(["“])[\s\S]*["”]$/.test(t) && !/^["“]/.test(draft.trim())) t = t.slice(1, -1).trim()
  return splitCode(t).map((part, i) => (i % 2 ? part : tidyWords(part, draft))).join("").replace(/[ \t]+$/gm, "").trim()
}

function tidyWords(t: string, draft: string): string {
  // Hyphens and spaces that look like the plain ones and are not
  t = t.replace(/[\u2010\u2011]/g, "-").replace(/[\u00a0\u202f\u2009]/g, " ")
  if (!/[’‘]/.test(draft)) t = t.replace(/[’‘]/g, "'")
  if (!draft.includes("**")) t = t.replace(/(^|[\s(])\*\*(\S(?:.*?\S)?)\*\*(?=[\s.,!?:;)]|$)/gm, "$1$2")
  if (!/[—–]/.test(draft)) t = t.replace(/\s*—\s*/g, ", ").replace(/(\S)\s+–\s+(\S)/g, "$1, $2")
  // Tags nobody asked for
  if (!draft.includes("#")) t = t.replace(/(^|\s)#[A-Za-z]\w+/g, "$1")
  if (!/\p{Extended_Pictographic}/u.test(draft)) t = t.replace(/(?![\d#*©®™])\p{Extended_Pictographic}[\uFE0F\u200D\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}]*/gu, "")
  // Spaces at the start of a line are kept: they matter in code
  return t.replace(/(\S)[ \t]+([.,!?])(?=\s|$)/gm, "$1$2").replace(/(\S)[ \t]{2,}(?=\S)/g, "$1 ").replace(/\n{3,}/g, "\n\n")
}

/** An answer in the chat: also without headings and the signs of typeset maths */
export function tidyAnswer(answer: string, cut = false): string {
  let t = tidyDraft(answer, "#")
  t = splitCode(t).map((part, i) => (i % 2 ? part : part
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^(\s*)\*\s+/gm, "$1- ")
    .replace(/\\[()[\]]|\$\$/g, "")
    .replace(/\\(?:text|mathrm|mathbf)\{([^{}]*)\}/g, "$1")
    .replace(/\\(log|ln|min|max|sin|cos|tan|lim)\b/g, "$1")
    .replace(/\\(?:times|cdot)\b/g, "×").replace(/\\leq?\b/g, "≤").replace(/\\geq?\b/g, "≥")
    .replace(/\\Theta\b/g, "Θ").replace(/\\Omega\b/g, "Ω"))).join("")
  if (cut) {
    // It ran out of room: end at a whole sentence, and close the code
    if ((t.match(/```/g)?.length ?? 0) % 2) t += "\n```"
    else t = t.match(/^[\s\S]*[.!?:](?=\s|$)/)?.[0] ?? t
  }
  return t.trim()
}

// Words that are Hindi in English letters and nothing in English ("main", "to", "the" and "hi" are left out)
const HINDI = new Set("aaj kal parso hai hain tha thi hu hun hoon gaya gayi gaye kiya kiye karna karne karunga karungi karke kar raha rahi rahe nahi nahin nhi mujhe mera meri mere maine humne tum aap yaar bhai kya kyu kyun kaise kab abhi phir fir bhi aur lekin magar bahut bohot thoda thodi samajh samjh aaya aayi laga lagi padha padhi padhna seekha sikha ghante se pe ka ki ke ko wala wali accha acha".split(" "))

/** Two such words, or one in a very short note */
export function isHinglish(text: string): boolean {
  const words = text.toLowerCase().match(/[a-z]+/g) ?? []
  const hindi = words.filter(w => HINDI.has(w)).length
  return hindi >= 2 || (hindi === 1 && words.length <= 5)
}
