import { readFile } from "node:fs/promises"
import path from "node:path"

/**
 * Search over ~38,000 Indian colleges, universities and institutes: the AISHE college list, Indian
 * universities, and hand-added national institutes (IITs, NITs, IIITs, IIMs, IISERs, AIIMS, BITS...)
 * with the short names students actually type ("IKG PTU", "NIT Trichy", "DTU").
 * File format, one per line: name|place|alias;alias|rank (2 national institute, 1 university, 0 college)
 */

type Entry = { name: string; place: string; aliases: string[]; rank: number; hay: string; words: string[] }
export type CollegeHit = { name: string; place: string }

let loaded: Promise<Entry[]> | null = null

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim()

function load(): Promise<Entry[]> {
  if (!loaded) {
    loaded = readFile(path.join(process.cwd(), "src/lib/colleges/colleges.txt"), "utf8").then(text =>
      text.split("\n").filter(Boolean).map(line => {
        const [name, place = "", alias = "", rank = "0"] = line.split("|")
        const aliases = alias ? alias.split(";").map(norm) : []
        const hay = norm(`${name} ${place}`)
        return { name, place, aliases, rank: Number(rank) || 0, hay, words: hay.split(" ") }
      })
    ).catch(err => { loaded = null; throw err })
  }
  return loaded
}

export async function searchColleges(query: string, limit = 12): Promise<CollegeHit[]> {
  const q = norm(query)
  if (q.length < 2) return []
  const tokens = q.split(" ")
  const list = await load()
  const scored: { e: Entry; s: number }[] = []
  for (const e of list) {
    let s = -1
    const alias = e.aliases.find(a => a === q) ? 120 : e.aliases.find(a => a.startsWith(q)) ? 90 : 0
    if (alias) s = alias
    // every word typed must start a word of the name or place
    const all = tokens.every(t => e.words.some(w => w.startsWith(t)))
    if (all) {
      const nameNorm = norm(e.name)
      s = Math.max(s, nameNorm.startsWith(q) ? 70 : 40)
      if (nameNorm === q) s = 100
    } else if (s < 0 && q.length >= 4 && e.hay.includes(q)) {
      s = 15
    }
    if (s < 0) continue
    s += e.rank * 12 - Math.min(e.name.length, 90) / 30
    scored.push({ e, s })
  }
  scored.sort((a, b) => b.s - a.s)
  return scored.slice(0, limit).map(({ e }) => ({ name: e.name, place: e.place }))
}
