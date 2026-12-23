'use client'

/**
 * How things move in the chat. A new message makes room for itself: the page is put in its final place at once and
 * then drawn from where it was before, so everything glides as one. Only transform and opacity change, which the
 * phone's graphics chip does by itself even while the app is busy saving or loading.
 */

import { Component, createRef, type ReactNode } from "react"
import { layoutWidth, pageZoom } from "@/lib/layout-width"

/** Starts softly and settles without a bounce */
const EASE = "cubic-bezier(0.32, 0.72, 0, 1)"
const COMING = 460
const SENDING = 360
/** On a computer the chat is wide and far from the eyes: what comes in moves further and takes longer */
const COMING_WIDE = 680
const wide = () => layoutWidth() >= 768
const coming = () => (wide() ? COMING_WIDE : COMING)
/** The "typing…" bubble, which a new message grows out of */
const TYPING_W = 65
const TYPING_H = 40
/** A photo takes this much room until it has loaded */
export const PHOTO_ROOM = 120

export const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches

/** Calls `read` right before the page changes, whenever `on` is different: the last moment to see where things were */
export class BeforeChange extends Component<{ on: string; read: () => void }> {
  getSnapshotBeforeUpdate(prev: { on: string }) {
    if (prev.on !== this.props.on) this.props.read()
    return null
  }
  componentDidUpdate() {}
  render() { return null }
}

export type Glide = { cancel: () => void; offset: () => number }

/**
 * Moves what is on the screen from `from` pixels below its place to its place. Only the rows you can see: moving the
 * whole chat as one would make the phone draw all of it. `edge` hides what sticks out at the end meanwhile.
 */
export function glide(thread: HTMLElement, box: HTMLElement, edge: HTMLElement, from: number, mine: boolean): Glide {
  // Or the part that is still below would count as more page to scroll
  edge.style.overflow = "clip"
  const above = box.getBoundingClientRect().top - Math.abs(from) - 200
  const rows: Element[] = []
  // From the newest up, looking into the list of messages
  for (let part = thread.lastElementChild; part; part = part.previousElementSibling) {
    if (part.tagName !== "OL") rows.push(part)
    else for (let row = part.lastElementChild; row; row = row.previousElementSibling) {
      if (row.getBoundingClientRect().bottom < above) break
      rows.push(row)
    }
  }
  const duration = (mine ? SENDING : coming()) + Math.min(200, Math.max(0, Math.abs(from) - 80)) // a photo has further to go
  const moves = rows.map(row => row.animate([{ transform: `translate3d(0, ${from}px, 0)` }, { transform: "translate3d(0, 0, 0)" }], { duration, easing: EASE }))
  if (moves[0]) moves[0].onfinish = () => { edge.style.overflow = "" }
  return {
    cancel: () => { moves.forEach(m => m.cancel()); edge.style.overflow = "" },
    offset: () => (rows[0] ? new DOMMatrixReadOnly(getComputedStyle(rows[0]).transform).m42 : 0),
  }
}

/** A message that just came in (or goes out). `fromTyping`: it takes the place of the "typing…" bubble. */
export function arrive(row: Element, mine: boolean, fromTyping: boolean) {
  const all = row.querySelector<HTMLElement>("[data-bubble]")
  const body = row.querySelector<HTMLElement>("[data-body]")
  if (!all || !body) return
  const duration = mine ? SENDING : coming()
  const far = !mine && wide()
  if (fromTyping) {
    // A short message is hardly bigger than the bubble it grows out of
    if (far) all.animate([{ transform: "translate3d(0, 16px, 0) scale(0.86)" }, { transform: "none" }], { duration, easing: EASE })
    body.animate([
      { clipPath: `inset(0 calc(100% - ${TYPING_W}px) calc(100% - ${TYPING_H}px) 0 round 20px 20px 20px 6px)` },
      { clipPath: "inset(0 0 0 0 round 6px 20px 20px 6px)" },
    ], { duration, easing: EASE })
    body.firstElementChild?.animate([{ color: "transparent" }, {}], { duration: 200, easing: "ease-out" })
    row.querySelector("[data-time]")?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, delay: 140, fill: "backwards" })
    return
  }
  all.animate([{ transform: far ? "translate3d(-10px, 26px, 0) scale(0.84)" : "translate3d(0, 8px, 0) scale(0.94)" }, { transform: "none" }], { duration, easing: EASE })
  all.animate([{ opacity: 0 }, { opacity: 1 }], { duration: mine ? 120 : far ? 320 : 220, easing: "ease-out" })
}

/** A list whose rows slide to their new place when the order changes. Rows carry `data-row`. */
export class SlidingRows extends Component<{ order: string; children: ReactNode }> {
  box = createRef<HTMLDivElement>()
  places() {
    const all = new Map<string, number>()
    if (this.box.current?.offsetParent) for (const row of this.box.current.querySelectorAll<HTMLElement>("[data-row]")) all.set(row.dataset.row!, row.getBoundingClientRect().top)
    return all
  }
  getSnapshotBeforeUpdate(prev: { order: string }) {
    return prev.order !== this.props.order ? this.places() : null
  }
  componentDidUpdate(_: unknown, __: unknown, was: Map<string, number> | null) {
    const box = this.box.current
    if (!was?.size || !box?.offsetParent || calm()) return
    const now = [...box.querySelectorAll<HTMLElement>("[data-row]")]
    if (Math.abs(now.length - was.size) > 1) return // searching or loading, not a new message
    const zoom = pageZoom()
    const tops = now.map(row => row.getBoundingClientRect().top)
    now.forEach((row, i) => {
      const y = was.get(row.dataset.row!)
      const by = y === undefined ? 0 : (y - tops[i]) / zoom
      if (y !== undefined && Math.abs(by) < 1) return
      // The chat that jumps to the top would cross the others: it comes in there instead
      const jumps = y === undefined || by > row.offsetHeight * 1.5
      if (jumps) row.animate([{ opacity: 0, transform: "translate3d(0, -10px, 0)" }, { opacity: 1, transform: "none" }], { duration: COMING, easing: EASE })
      else row.animate([{ transform: `translate3d(0, ${by}px, 0)` }, { transform: "none" }], { duration: COMING, easing: EASE })
    })
  }
  render() { return <div ref={this.box}>{this.props.children}</div> }
}
