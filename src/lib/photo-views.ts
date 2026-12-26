/**
 * How a photo is looked at by the photo check (lib/photo-check.ts), and when it is refused.
 *
 * The model sees a 224px square. Shrinking a whole photo to that loses the details that matter, so overlapping parts
 * are looked at as well: a nude photo that scores 12% as a whole can score 90% in its parts.
 */
export type View = { x: number; y: number; w: number; h: number }
export type Scores = Partial<Record<"Porn" | "Hentai" | "Sexy" | "Neutral" | "Drawing", number>>

/** The whole picture first, then its parts */
export function photoViews(width: number, height: number): View[] {
  const side = Math.round(Math.min(width, height) * 0.6)
  const starts = (length: number) => {
    const n = Math.min(5, Math.max(3, Math.ceil(length / side) + 1))
    return Array.from({ length: n }, (_, i) => Math.round(((length - side) * i) / (n - 1)))
  }
  return [
    { x: 0, y: 0, w: width, h: height },
    ...starts(height).flatMap(y => starts(width).map(x => ({ x, y, w: side, h: side }))),
  ]
}

const explicit = (s: Scores) => (s.Porn || 0) + (s.Hentai || 0)
const revealing = (s: Scores) => explicit(s) + (s.Sexy || 0)

/** The small model finds nearly everything but also suspects ordinary portraits: this only decides who gets a second look */
export function isSuspicious([whole, ...parts]: Scores[]): boolean {
  return revealing(whole) > 0.2 || parts.some(p => (p.Porn || 0) > 0.25 || revealing(p) > 0.5)
}

/** Which views the large model looks at: the whole picture and the most suspicious parts */
export function secondLook(scores: Scores[]): number[] {
  return [0, ...scores.map((_, i) => i).slice(1).sort((a, b) => revealing(scores[b]) - revealing(scores[a])).slice(0, 6)]
}

/**
 * The large model's answer, and strict on purpose. In ordinary pictures the whole stays under 0.05 and parts under 0.25;
 * in a nude photo the whole was 0.42 and its parts 0.92 to 0.99. A single odd part (a close-up of a face or a hand) is
 * only enough when the whole picture looks wrong as well.
 */
export function isExplicit([whole, ...parts]: Scores[]): boolean {
  const all = explicit(whole)
  const bad = parts.filter(p => (p.Porn || 0) > 0.6 || (p.Hentai || 0) > 0.8).length
  return (whole.Porn || 0) > 0.35 || (whole.Hentai || 0) > 0.6 || (all > 0.1 && revealing(whole) > 0.8) || bad >= 2 || (bad === 1 && all > 0.2)
}
