/**
 * Saved opportunities. The device answers at once and keeps its own copy; the account gets every change as soon as it
 * can. What the account has not taken yet (offline, or the server said no) is remembered and sent again next time.
 */
const LIST = "trackr_opp_bookmarks"
const UNSENT = "trackr_opp_bookmarks_unsent" // both are cleared when someone logs out (clearTrackrClientCaches)
const PART = 200

type Change = "add" | "remove"
type Unsent = Record<string, Change>

const read = (key: string): unknown => {
  try { return JSON.parse(localStorage.getItem(key) || "null") } catch { return null }
}
const write = (key: string, value: unknown) => {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch {}
}

export function savedOnDevice(): string[] {
  const list = read(LIST)
  return Array.isArray(list) ? list.filter((id): id is string => typeof id === "string") : []
}

function unsent(): Unsent {
  const kept = read(UNSENT)
  if (kept && typeof kept === "object" && !Array.isArray(kept)) return kept as Unsent
  // Never sent from this device before: everything saved here is new to the account
  return Object.fromEntries(savedOnDevice().map(id => [id, "add" as const]))
}

let changes = 0
let queue: Promise<void> = Promise.resolve()

/** One request at a time, so that saving and unsaving quickly can't arrive in the wrong order */
function send(): Promise<void> {
  return (queue = queue.then(async () => {
    const part = Object.entries(unsent()).slice(0, PART)
    if (!part.length) return write(UNSENT, {})
    const ids = (c: Change) => part.filter(([, change]) => change === c).map(([id]) => id)
    const res = await fetch("/api/opportunities/bookmark", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ add: ids("add"), remove: ids("remove") }),
    })
    if (!res.ok && res.status !== 400) return // 400: it can never be stored, so don't keep trying
    const left = unsent()
    for (const [id, change] of part) if (left[id] === change) delete left[id]
    write(UNSENT, left)
  }).catch(() => {}))
}

export function changeSaved(ids: string[], change: Change, list: string[]) {
  changes++
  const waiting = unsent() // before the list changes: it may be built from it
  for (const id of ids) waiting[id] = change
  write(UNSENT, waiting)
  write(LIST, list)
  void send()
}

/** The account's list, with what this device still has to send on top. Null: nothing new, keep what is shown. */
export async function syncSaved(): Promise<string[] | null> {
  await send()
  const before = changes
  try {
    const res = await fetch("/api/opportunities/bookmark")
    const ids = res.ok ? (await res.json()).bookmarkedIds : null
    if (!Array.isArray(ids) || before !== changes) return null
    const list = new Set<string>(ids)
    for (const [id, change] of Object.entries(unsent())) {
      if (change === "add") list.add(id)
      else list.delete(id)
    }
    write(LIST, [...list])
    return [...list]
  } catch {
    return null
  }
}
