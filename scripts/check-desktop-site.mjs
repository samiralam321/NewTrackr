// A phone with Chrome's "Desktop site" on shows the app enlarged, so vh and vw come out far too big there.
// Every class that uses them needs a corrected copy in globals.css. Run: node scripts/check-desktop-site.mjs
import { globSync, readFileSync } from "node:fs"

const css = readFileSync("src/app/globals.css", "utf8")
const fixed = new Set([...css.matchAll(/html\.phone-desktop-mode \.((?:\\.|[\w-])+)/g)].map(m => m[1].replaceAll("\\", "")))
const missing = new Map()
for (const file of globSync("src/**/*.tsx")) {
  for (const [name] of readFileSync(file, "utf8").matchAll(/[^\s"'`{}]*-\[[^\s"'`]*\d[dsl]?v[hw]\b[^\s"'`]*\]/g)) {
    // md: and wider never apply there; shadows only need to be large enough
    if (!fixed.has(name) && !/^(sm|md|lg|xl|2xl):|^shadow-/.test(name)) missing.set(name, file)
  }
}
for (const [name, file] of missing) console.error(`${name} (${file}) has no "html.phone-desktop-mode" line in globals.css`)
if (missing.size) process.exit(1)
console.log("Every size is corrected for Desktop site mode")
