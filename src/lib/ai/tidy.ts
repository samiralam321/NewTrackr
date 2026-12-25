/** What a model adds around a post, or writes although nobody talks like that */
export function tidyDraft(answer: string, draft: string): string {
  let t = answer
    .replace(/^\s*-{3,}\s*$/gm, "")
    .replace(/^\s*(here(?:'|’)?s (?:the|your|a) [^\n:]{0,40}:|(?:post|draft|rewritten post)\s*:)\s*/i, "")
    .trim()
  if (!/[’‘]/.test(draft)) t = t.replace(/[’‘]/g, "'")
  if (/^(["“])[\s\S]*["”]$/.test(t) && !/^["“]/.test(draft.trim())) t = t.slice(1, -1).trim()
  if (!draft.includes("**")) t = t.replace(/\*\*(.+?)\*\*/g, "$1")
  if (!/[—–]/.test(draft)) t = t.replace(/\s*—\s*/g, ", ").replace(/(\S)\s+–\s+(\S)/g, "$1, $2")
  // Tags nobody asked for
  if (!draft.includes("#")) t = t.replace(/(^|\s)#[A-Za-z]\w+/g, "$1")
  if (!/\p{Extended_Pictographic}/u.test(draft)) t = t.replace(/(?![\d#*©®™])\p{Extended_Pictographic}[\uFE0F\u200D\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}]*/gu, "")
  return t.replace(/[ \t]+([.,!?])/g, "$1").replace(/[ \t]{2,}/g, " ").replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n").trim()
}

// Words that are Hindi in English letters and nothing in English ("main", "to", "the" and "hi" are left out)
const HINDI = new Set("aaj kal parso hai hain tha thi hu hun hoon gaya gayi gaye kiya kiye karna karne karunga karungi karke kar raha rahi rahe nahi nahin nhi mujhe mera meri mere maine humne tum aap yaar bhai kya kyu kyun kaise kab abhi phir fir bhi aur lekin magar bahut bohot thoda thodi samajh samjh aaya aayi laga lagi padha padhi padhna seekha sikha ghante se pe ka ki ke ko wala wali accha acha".split(" "))

/** Two such words, or one in a very short note */
export function isHinglish(text: string): boolean {
  const words = text.toLowerCase().match(/[a-z]+/g) ?? []
  const hindi = words.filter(w => HINDI.has(w)).length
  return hindi >= 2 || (hindi === 1 && words.length <= 5)
}
