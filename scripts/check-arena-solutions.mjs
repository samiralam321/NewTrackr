// Every question in the Arena's bank needs a short solution: node scripts/check-arena-solutions.mjs
import fs from "node:fs"
import { registerHooks } from "node:module"

// "server-only" exists only inside Next.js
registerHooks({ resolve: (name, ctx, next) => (name === "server-only" ? { url: "data:text/javascript,", shortCircuit: true } : next(name, ctx)) })
const { arenaSolution } = await import("../src/lib/arena-solutions.ts")

const row = /\(\s*'\w+',\s*'\w+',\s*'((?:[^']|'')*)',\s*'\[/g
const questions = new Set()
for (const file of ["seed_questions.sql", "migrations/20261221_arena_fresh_questions.sql"]) {
  for (const [, q] of fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8").matchAll(row)) questions.add(q.replaceAll("''", "'"))
}
const missing = [...questions].filter(q => !arenaSolution(q))
missing.forEach(q => console.log("No solution:", q))
const long = [...questions].filter(q => (arenaSolution(q) ?? "").length > 200)
long.forEach(q => console.log("Longer than 200 letters:", q))
console.log(`${questions.size} questions, ${missing.length} without a solution`)
process.exit(missing.length ? 1 : 0)
