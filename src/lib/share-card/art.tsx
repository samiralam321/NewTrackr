/**
 * The flat artwork of the profile card, drawn on the person's own device with the canvas. scene.ts puts these
 * pictures on 3D parts; `flatCard` lays them on top of each other for devices without 3D graphics.
 */
import { createRoot } from "react-dom/client"
import { flushSync } from "react-dom"
import qrcode from "qrcode-generator"
import { PROFILE_BANNERS, isBannerPhoto, resolveBannerId, type BannerId } from "@/components/profile/profile-banners"
import { smallImage } from "@/lib/small-image"
import { getUserHandle } from "@/lib/utils/user"
import { cardName, type CardNumbers, type CardProfile } from "./profile"
import { breathe } from "./steps"

/** Sizes in card units; the canvases have PX pixels per unit */
export const PX = 420
export const CARD = { w: 3, h: 4.2, r: 0.3 }
export const GLASS = { w: 2.72, h: 2.36, r: 0.24, y: -0.78 }
export const QR = { s: 0.8, r: 0.12, x: GLASS.w / 2 - 0.58, y: GLASS.y - GLASS.h / 2 + 0.58 }
export const FACE = { r: 0.62, x: -0.5, y: 0.52 }
export const CHIP = { w: 1.12, h: 0.38, x: -0.74, y: 1.75 }

export type Palette = { deep: string; mid: string; light: string; berry: string; onLight: boolean }

const PALETTES: Record<BannerId, Palette> = {
  dawn: { deep: "#5B1F0E", mid: "#F98B4B", light: "#FFE6D8", berry: "#F98B4B", onLight: true },
  midnight: { deep: "#141338", mid: "#6D70F5", light: "#D5DBFF", berry: "#6D70F5", onLight: false },
  orbit: { deep: "#260A4A", mid: "#A23BD9", light: "#F0D9FF", berry: "#EC4899", onLight: false },
  meadow: { deep: "#07382A", mid: "#3FC486", light: "#E1FBEE", berry: "#FB7185", onLight: true },
  tide: { deep: "#08344F", mid: "#27A5E8", light: "#DFF3FF", berry: "#FACC15", onLight: true },
  lofi: { deep: "#22123A", mid: "#9A6BF0", light: "#E9DEFF", berry: "#8B5CF6", onLight: false },
  paper: { deep: "#2A1B52", mid: "#9B7BF3", light: "#F1ECFF", berry: "#A78BFA", onLight: true },
  terminal: { deep: "#06231A", mid: "#2FB573", light: "#D3FBE4", berry: "#22C55E", onLight: false },
  commit: { deep: "#170F33", mid: "#8558EE", light: "#E6DDFF", berry: "#8B5CF6", onLight: false },
  circuit: { deep: "#04211C", mid: "#22B8A4", light: "#CFFAF2", berry: "#F97316", onLight: false },
}

export type CardArt = {
  palette: Palette
  tick: number
  base: HTMLCanvasElement
  glass: HTMLCanvasElement
  /** Without the numbers, for the preview of the link: those pictures stay around for months */
  glassTimeless: () => HTMLCanvasElement
  face: HTMLCanvasElement
  qr: HTMLCanvasElement
  chip: HTMLCanvasElement
  backdrop: (width: number, height: number) => HTMLCanvasElement
}

export function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas")
  canvas.width = Math.round(width)
  canvas.height = Math.round(height)
  const ctx = canvas.getContext("2d")!
  ctx.imageSmoothingQuality = "high"
  return [canvas, ctx]
}

const fontFamily = () => getComputedStyle(document.documentElement).getPropertyValue("--font-inter").trim() || "system-ui"
const font = (weight: number, size: number) => `${weight} ${size}px ${fontFamily()}, system-ui, sans-serif`

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/* ---------- pictures ---------- */

function loadImage(src: string, cors: boolean): Promise<HTMLImageElement | null> {
  return new Promise(resolve => {
    const img = new Image()
    if (cors) img.crossOrigin = "anonymous"
    const timer = setTimeout(() => resolve(null), 9000)
    img.onload = () => { clearTimeout(timer); resolve(img.naturalWidth || img.width ? img : null) }
    img.onerror = () => { clearTimeout(timer); resolve(null) }
    img.src = src
  })
}

/** A picture the canvas may read back. A copy the browser kept without that permission is fetched once more. */
async function loadPicture(url: string) {
  const own = url.startsWith("/") || url.startsWith("blob:") || url.startsWith("data:")
  const first = await loadImage(url, !own)
  if (first || own) return first
  return loadImage(url + (url.includes("?") ? "&" : "?") + "card=1", true)
}

async function loadFace(url?: string | null) {
  if (!url) return null
  if (url.startsWith("/avatars/")) return loadPicture(url.replace(/^\/avatars\/(?!still\/)/, "/avatars/still/").split("#")[0])
  const bigger = url.replace(/(googleusercontent\.com\/.*)=s\d+-c$/, "$1=s512-c")
  const small = smallImage(bigger, 1080)
  const img = (await loadPicture(small)) || (small === url ? null : await loadPicture(url))
  if (!img || !/svg/i.test(url)) return img
  // Drawings without a size of their own can only be drawn whole
  const [canvas, ctx] = makeCanvas(820, 820)
  ctx.drawImage(img, 0, 0, 820, 820)
  return canvas
}

/** The drawn banners are React components: draw one off the page and take its picture */
async function loadScene(id: BannerId) {
  const { Scene } = PROFILE_BANNERS.find(b => b.id === id)!
  const host = document.createElement("div")
  const root = createRoot(host)
  flushSync(() => root.render(<Scene uid="card" />))
  const svg = host.querySelector("svg")!
  svg.setAttribute("xmlns", "http://www.w3.org/2000/svg")
  svg.setAttribute("width", "1800")
  svg.setAttribute("height", "600")
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" }))
  root.unmount()
  const img = await loadImage(url, false)
  URL.revokeObjectURL(url)
  return img
}

type Picture = { image: CanvasImageSource; w: number; h: number }
const picture = (img: HTMLImageElement | HTMLCanvasElement | null): Picture | null =>
  img && { image: img, w: ("naturalWidth" in img && img.naturalWidth) || img.width || 1, h: ("naturalHeight" in img && img.naturalHeight) || img.height || 1 }

/** Fills a box like object-fit: cover; `ax` says which part stays when the sides are cut */
function cover(ctx: CanvasRenderingContext2D, p: Picture, x: number, y: number, w: number, h: number, ax = 0.5) {
  const k = Math.max(w / p.w, h / p.h)
  const sw = w / k, sh = h / k
  ctx.drawImage(p.image, (p.w - sw) * ax, (p.h - sh) / 2, sw, sh, x, y, w, h)
}

/** Blur by making it tiny and large again, in steps (canvas filters are missing in Safari) */
function blurred(p: Picture, w: number, h: number, ax: number, tiny = 14): HTMLCanvasElement {
  let [from, ctx] = makeCanvas(tiny * 8, tiny * 8 * (h / w))
  cover(ctx, p, 0, 0, from.width, from.height, ax)
  for (const size of [tiny * 4, tiny * 2, tiny, tiny * 2, tiny * 4, tiny * 12]) {
    const [next, c] = makeCanvas(size, Math.max(2, size * (h / w)))
    c.drawImage(from, 0, 0, next.width, next.height)
    from = next
    ctx = c
  }
  return from
}

/* ---------- colours ---------- */

function toHsl(r: number, g: number, b: number) {
  r /= 255; g /= 255; b /= 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min
  if (!d) return [0, 0, l]
  const s = d / (1 - Math.abs(2 * l - 1))
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h * 60, s, l]
}

function hex(h: number, s: number, l: number) {
  const f = (n: number) => {
    const k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l)
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0")
  }
  return `#${f(0)}${f(8)}${f(4)}`
}

/** The strongest colour of an uploaded banner */
function paletteOf(p: Picture): Palette {
  const [canvas, ctx] = makeCanvas(36, 12)
  cover(ctx, p, 0, 0, 36, 12)
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const hues = new Array(12).fill(0)
  let bright = 0, best = 0
  for (let i = 0; i < data.length; i += 4) {
    const [h, s, l] = toHsl(data[i], data[i + 1], data[i + 2])
    hues[Math.floor(h / 30) % 12] += s * (1 - Math.abs(2 * l - 1))
    bright += (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255
  }
  hues.forEach((v, i) => { if (v > hues[best]) best = i })
  bright /= data.length / 4
  // A black-and-white photo has no colour of its own: the Trackr violet
  const grey = hues[best] < 8, h = grey ? 258 : best * 30 + 15
  return { deep: hex(h, 0.55, 0.13), mid: hex(h, 0.68, 0.6), light: hex(h, 0.85, 0.93), berry: hex(h, 0.72, 0.62), onLight: bright > 0.58 }
}

export const alpha = (color: string, a: number) => color + Math.round(a * 255).toString(16).padStart(2, "0")

/* ---------- text ---------- */

function fit(ctx: CanvasRenderingContext2D, text: string, width: number) {
  if (ctx.measureText(text).width <= width) return text
  const letters = Array.from(text)
  while (letters.length > 1 && ctx.measureText(letters.join("").trimEnd() + "…").width > width) letters.pop()
  return letters.join("").trimEnd() + "…"
}

/** Cut off after a whole word, unless the only word is too long */
function fitWords(ctx: CanvasRenderingContext2D, text: string, width: number) {
  if (ctx.measureText(text).width <= width) return text
  const words = text.split(" ")
  while (words.length > 1 && ctx.measureText(words.join(" ") + "…").width > width) words.pop()
  return fit(ctx, words.join(" ").replace(/[,.;:]$/, "") + "…", width)
}

export function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, max: number) {
  const words = text.replace(/\s+/g, " ").trim().split(" ")
  const lines: string[] = []
  let line = ""
  for (let i = 0; i < words.length; i++) {
    const next = line ? `${line} ${words[i]}` : words[i]
    if (!line || ctx.measureText(next).width <= width) { line = next; continue }
    if (lines.length === max - 1) { line = [line, ...words.slice(i)].join(" "); break }
    lines.push(line)
    line = words[i]
  }
  if (line) lines.push(line)
  return lines.map((l, i) => i === lines.length - 1 ? fitWords(ctx, l, width) : fit(ctx, l, width))
}

/** Largest size at which the text fits, then cut off if it still doesn't */
function sizeToFit(ctx: CanvasRenderingContext2D, text: string, weight: number, from: number, to: number, width: number) {
  let size = from
  for (; size > to; size -= 2) {
    ctx.font = font(weight, size)
    if (ctx.measureText(text).width <= width) break
  }
  ctx.font = font(weight, size)
  return fit(ctx, text, width)
}

const spacing = (ctx: CanvasRenderingContext2D, px: number) => { if ("letterSpacing" in ctx) ctx.letterSpacing = `${px}px` }
const short = (n: number) => n >= 1e6 ? `${(n / 1e6).toFixed(1).replace(".0", "")}M` : n >= 1e4 ? `${Math.floor(n / 1e3)}K` : String(n).replace(/\B(?=(\d{3})+$)/g, ",")

const SEAL = "M20.396 11c-.018-.646-.215-1.275-.57-1.816-.354-.54-.852-.972-1.438-1.246.223-.607.27-1.264.14-1.897-.131-.634-.437-1.218-.882-1.687-.47-.445-1.053-.75-1.687-.882-.633-.13-1.29-.083-1.897.14-.273-.587-.704-1.086-1.245-1.44S11.647 1.62 11 1.604c-.646.017-1.273.213-1.813.568s-.969.854-1.24 1.44c-.608-.223-1.267-.272-1.902-.14-.635.13-1.22.436-1.69.882-.445.47-.749 1.055-.878 1.688-.13.633-.08 1.29.144 1.896-.587.274-1.087.705-1.443 1.245-.356.54-.555 1.17-.574 1.817.02.647.218 1.276.574 1.817.356.54.856.972 1.443 1.245-.224.606-.274 1.263-.144 1.896.13.634.433 1.218.877 1.688.47.443 1.054.747 1.687.878.633.132 1.29.084 1.897-.136.274.586.705 1.084 1.246 1.439.54.354 1.17.551 1.816.569.647-.016 1.276-.213 1.817-.567s.972-.854 1.245-1.44c.604.239 1.266.296 1.903.164.636-.132 1.22-.447 1.68-.907.46-.46.776-1.044.908-1.681s.075-1.299-.165-1.903c.586-.274 1.084-.705 1.439-1.246.354-.54.551-1.17.569-1.816z"
const TICK_COLORS: Record<number, [string, string]> = { 1: ["#4DB5F9", "#1583D6"], 2: ["#F7D55A", "#DB9A06"], 3: ["#B197FC", "#6D28D9"] }

function drawTick(ctx: CanvasRenderingContext2D, level: number, x: number, y: number, size: number) {
  const colors = TICK_COLORS[level]
  if (!colors) return
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size / 22, size / 22)
  const g = ctx.createLinearGradient(0, 0, 22, 22)
  g.addColorStop(0, colors[0])
  g.addColorStop(1, colors[1])
  ctx.fillStyle = g
  ctx.fill(new Path2D(SEAL))
  ctx.fillStyle = "#fff"
  ctx.fill(new Path2D("M9.662 14.85l-3.429-3.428 1.293-1.302 2.136 2.136 5.467-5.467 1.293 1.302-6.76 6.759z"))
  ctx.restore()
}

/* ---------- the parts ---------- */

function drawBase(banner: Picture, soft: HTMLCanvasElement, p: Palette) {
  const w = CARD.w * PX, h = CARD.h * PX, top = h * 0.44
  const [canvas, ctx] = makeCanvas(w, h)
  ctx.drawImage(soft, 0, 0, w, h)
  const tint = ctx.createLinearGradient(0, h * 0.4, 0, h)
  tint.addColorStop(0, alpha(p.mid, 0.25))
  tint.addColorStop(1, p.onLight ? p.mid : p.deep)
  ctx.fillStyle = tint
  ctx.fillRect(0, 0, w, h)
  // The banner itself, melting into its own blur
  const [front, f] = makeCanvas(w, top)
  cover(f, banner, 0, 0, w, top, 0.9)
  f.globalCompositeOperation = "destination-in"
  const fade = f.createLinearGradient(0, top * 0.8, 0, top)
  fade.addColorStop(0, "#000")
  fade.addColorStop(1, "transparent")
  f.fillStyle = fade
  f.fillRect(0, 0, w, top)
  ctx.drawImage(front, 0, 0)
  // Light falls from the top left
  const light = ctx.createLinearGradient(0, 0, w * 0.8, h * 0.7)
  light.addColorStop(0, "rgba(255,255,255,0.1)")
  light.addColorStop(0.45, "rgba(255,255,255,0)")
  ctx.fillStyle = light
  ctx.fillRect(0, 0, w, h)
  return canvas
}

function drawGlass(profile: CardProfile, numbers: CardNumbers | null, tick: number, soft: HTMLCanvasElement, p: Palette) {
  const w = GLASS.w * PX, h = GLASS.h * PX, pad = 0.24 * PX
  const [canvas, ctx] = makeCanvas(w, h)
  const ink = p.onLight ? "#14101F" : "#FFFFFF", quiet = p.onLight ? "rgba(20,16,31,0.7)" : "rgba(255,255,255,0.78)"
  // Filled to the corners: the 3D shape does the rounding
  ctx.drawImage(soft, 0, -h * 0.7, w, h * 1.7)
  const body = ctx.createLinearGradient(0, 0, w * 0.5, h)
  if (p.onLight) { body.addColorStop(0, "rgba(255,255,255,0.66)"); body.addColorStop(1, alpha(p.light, 0.88)) }
  else { body.addColorStop(0, alpha(p.deep, 0.66)); body.addColorStop(1, alpha(p.deep, 0.9)) }
  ctx.fillStyle = body
  ctx.fillRect(0, 0, w, h)
  // A lit rim: bright where the light comes from
  const rim = ctx.createLinearGradient(0, 0, w, h)
  rim.addColorStop(0, "rgba(255,255,255,0.95)")
  rim.addColorStop(0.4, "rgba(255,255,255,0.25)")
  rim.addColorStop(1, "rgba(255,255,255,0.5)")
  ctx.strokeStyle = rim
  ctx.lineWidth = 5
  roundRect(ctx, 2.5, 2.5, w - 5, h - 5, GLASS.r * PX - 2.5)
  ctx.stroke()

  ctx.textBaseline = "alphabetic"
  const width = w - pad * 2, tickSize = tick ? 70 : 0
  let y = (GLASS.y + GLASS.h / 2 - (FACE.y - FACE.r)) * PX + 146
  ctx.fillStyle = ink
  spacing(ctx, -2.5)
  const name = sizeToFit(ctx, cardName(profile), 800, 104, 66, width - (tick ? tickSize + 18 : 0))
  ctx.fillText(name, pad - 3, y)
  const after = ctx.measureText(name).width
  if (tick) drawTick(ctx, tick, pad + after + 14, y - 66, tickSize)
  spacing(ctx, 0)
  y += 62
  ctx.fillStyle = quiet
  ctx.font = font(500, 48)
  ctx.fillText(fit(ctx, getUserHandle(profile.full_name, profile.username), width), pad, y)

  // Bio, and the college under it. Without a bio the college takes its place.
  const bio = profile.bio?.trim(), college = profile.college?.trim()
  y += 76
  ctx.fillStyle = ink
  ctx.font = font(500, 44)
  const lines = bio ? wrap(ctx, bio, width, 2) : college ? wrap(ctx, college, width, 2) : ["Learning in public on Trackr"]
  for (const line of lines) { ctx.fillText(line, pad, y); y += 55 }

  // Bottom left, next to the QR code
  const room = w - pad * 2 - QR.s * PX - 0.12 * PX, floor = h - pad
  if (bio && college) {
    ctx.fillStyle = quiet
    ctx.font = font(500, 36)
    y += 10
    for (const line of wrap(ctx, college, room, 2)) { ctx.fillText(line, pad, y); y += 45 }
  }
  const counted = numbers && [numbers.streak, numbers.followers, numbers.posts].some(n => n > 0)
  if (counted) {
    const items: [string, string][] = [
      ...(numbers.streak ? [[short(numbers.streak), "day streak"] as [string, string]] : []),
      ...(numbers.followers ? [[short(numbers.followers), numbers.followers === 1 ? "follower" : "followers"] as [string, string]] : []),
      ...(numbers.posts ? [[short(numbers.posts), numbers.posts === 1 ? "post" : "posts"] as [string, string]] : []),
    ]
    let x = pad
    const step = room / 3
    for (const [n, label] of items) {
      ctx.fillStyle = ink
      spacing(ctx, -1.5)
      ctx.font = font(800, 72)
      ctx.fillText(n, x, floor - 52)
      spacing(ctx, 0)
      ctx.fillStyle = quiet
      ctx.font = font(500, 34)
      ctx.fillText(label, x, floor - 8)
      x += step
    }
  } else {
    ctx.fillStyle = quiet
    ctx.font = font(500, 36)
    const rest = ["Scan to see", "my progress"]
    rest.forEach((line, i) => ctx.fillText(line, pad, floor - 8 - (rest.length - 1 - i) * 46))
  }
  return canvas
}

function drawFace(face: Picture | null, name: string, p: Palette) {
  const s = 820
  const [canvas, ctx] = makeCanvas(s, s)
  ctx.fillStyle = "#fff"
  ctx.fillRect(0, 0, s, s)
  if (face) cover(ctx, face, 0, 0, s, s)
  else {
    // No photo, or it can't be loaded: the initials
    const g = ctx.createLinearGradient(0, 0, s, s)
    g.addColorStop(0, p.mid)
    g.addColorStop(1, p.deep)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, s, s)
    ctx.fillStyle = "#fff"
    ctx.font = font(800, 330)
    ctx.textAlign = "center"
    ctx.textBaseline = "middle"
    spacing(ctx, -10)
    const initials = name.split(/\s+/).slice(0, 2).map(word => Array.from(word)[0] || "").join("").toUpperCase()
    ctx.fillText(initials, s / 2, s / 2 + 18)
  }
  return canvas
}

function drawQr(url: string, p: Palette) {
  const s = 672
  const [canvas, ctx] = makeCanvas(s, s)
  const code = qrcode(0, "M")
  code.addData(url)
  code.make()
  const n = code.getModuleCount(), quiet = 3, cell = Math.floor(s / (n + quiet * 2)), at = Math.round((s - cell * n) / 2)
  ctx.fillStyle = "#fff"
  ctx.fillRect(0, 0, s, s)
  ctx.fillStyle = p.deep
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const corner = (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7)
    if (!corner && code.isDark(y, x)) ctx.fillRect(at + x * cell, at + y * cell, cell, cell)
  }
  for (const [x, y] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
    const ring = (inset: number, r: number, color: string) => {
      ctx.fillStyle = color
      roundRect(ctx, at + (x + inset) * cell, at + (y + inset) * cell, (7 - inset * 2) * cell, (7 - inset * 2) * cell, r * cell)
      ctx.fill()
    }
    ring(0, 1.8, p.deep)
    ring(1, 1.1, "#fff")
    ring(2, 0.8, p.deep)
  }
  return canvas
}

function drawChip(p: Palette) {
  const w = CHIP.w * PX, h = CHIP.h * PX
  const [canvas, ctx] = makeCanvas(w, h)
  ctx.fillStyle = "#fff"
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = p.deep
  ctx.font = font(800, 80)
  spacing(ctx, -2.5)
  ctx.textBaseline = "middle"
  ctx.fillText("Trackr", h * 1.12, h / 2 + 5)
  return canvas
}

function drawBackdrop(banner: Picture, p: Palette, w: number, h: number) {
  const [canvas, ctx] = makeCanvas(w, h)
  ctx.fillStyle = p.deep
  ctx.fillRect(0, 0, w, h)
  ctx.globalAlpha = 0.5
  ctx.drawImage(blurred(banner, w, h, 0.6, 6), 0, 0, w, h)
  ctx.globalAlpha = 1
  ctx.fillStyle = alpha(p.deep, 0.62)
  ctx.fillRect(0, 0, w, h)
  // One soft light behind the card, dark edges
  const big = Math.max(w, h)
  const light = ctx.createRadialGradient(w * 0.5, h * 0.36, 0, w * 0.5, h * 0.36, big * 0.62)
  light.addColorStop(0, alpha(p.mid, 0.5))
  light.addColorStop(1, alpha(p.mid, 0))
  ctx.fillStyle = light
  ctx.fillRect(0, 0, w, h)
  const floor = ctx.createLinearGradient(0, h * 0.55, 0, h)
  floor.addColorStop(0, "rgba(0,0,0,0)")
  floor.addColorStop(1, "rgba(0,0,0,0.42)")
  ctx.fillStyle = floor
  ctx.fillRect(0, 0, w, h)
  return canvas
}

export async function makeArt(profile: CardProfile, numbers: CardNumbers, tick: number, url: string): Promise<CardArt> {
  const id = resolveBannerId(profile.banner, profile.id)
  const [photo, face] = await Promise.all([
    isBannerPhoto(profile.banner) ? loadPicture(profile.banner) : null,
    loadFace(profile.avatar_url),
    ...[500, 800].map(weight => document.fonts.load(`${weight} 40px ${fontFamily()}`, "Aa").catch(() => {})),
  ]) as [HTMLImageElement | null, HTMLImageElement | HTMLCanvasElement | null, unknown, unknown]
  const own = picture(photo)
  const palette = own ? paletteOf(own) : PALETTES[id]
  let banner = own || picture(await loadScene(id))
  if (!banner) {
    const [plain, ctx] = makeCanvas(60, 20)
    ctx.fillStyle = palette.mid
    ctx.fillRect(0, 0, 60, 20)
    banner = { image: plain, w: 60, h: 20 }
  }
  // One part at a time, so a tap in between is answered at once
  const step = async <T,>(draw: () => T) => { await breathe(); return draw() }
  const soft = await step(() => blurred(banner, CARD.w, CARD.h, 0.7))
  const name = cardName(profile), scene = banner
  return {
    palette, tick,
    base: await step(() => drawBase(scene, soft, palette)),
    glass: await step(() => drawGlass(profile, numbers, tick, soft, palette)),
    glassTimeless: () => drawGlass(profile, null, tick, soft, palette),
    face: await step(() => drawFace(picture(face), name, palette)),
    qr: await step(() => drawQr(url, palette)),
    chip: drawChip(palette),
    backdrop: (w, h) => drawBackdrop(scene, palette, w, h),
  }
}

/** The Trackr berry, flat */
function drawBerry(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  const oval = (dx: number, dy: number, w: number, h: number, turn: number, color: string) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.ellipse(x + dx * r, y + dy * r, w * r, h * r, turn, 0, Math.PI * 2)
    ctx.fill()
  }
  oval(0, -1.1, 0.09, 0.3, 0, "#3C9A2E")
  for (const side of [-1, 1]) oval(side * 0.46, -1.52, 0.5, 0.26, side * -0.42, "#4FB83D")
  oval(0, 0, 1.1, 0.98, 0, "#8B63F5")
  oval(-0.45, -0.5, 0.26, 0.14, -0.6, "rgba(255,255,255,0.55)")
  for (const side of [-1, 1]) oval(side * 0.4, -0.02, 0.14, 0.19, 0, "#1B1433")
  ctx.strokeStyle = "#1B1433"
  ctx.lineWidth = r * 0.08
  ctx.lineCap = "round"
  ctx.beginPath()
  ctx.arc(x, y + r * 0.12, r * 0.17, 0.2, Math.PI - 0.2)
  ctx.stroke()
}

/** The card without 3D graphics: the same parts as flat layers with shadows. `height` is the card's height. */
export function flatCard(art: CardArt, height: number, timeless = false) {
  const k = height / CARD.h, m = 0.35
  const [canvas, ctx] = makeCanvas((CARD.w + m * 2) * k, (CARD.h + m * 2) * k)
  ctx.scale(k, k)
  ctx.translate(CARD.w / 2 + m, CARD.h / 2 + m)
  const part = (image: HTMLCanvasElement, x: number, y: number, w: number, h: number, r: number, shadow: number, border = 0) => {
    ctx.save()
    ctx.shadowColor = "rgba(0,0,0,0.4)"
    ctx.shadowBlur = shadow * k
    ctx.shadowOffsetY = shadow * 0.45 * k
    ctx.fillStyle = "#fff"
    roundRect(ctx, x - w / 2 - border, -y - h / 2 - border, w + border * 2, h + border * 2, r + border)
    ctx.fill()
    ctx.restore()
    ctx.save()
    roundRect(ctx, x - w / 2, -y - h / 2, w, h, r)
    ctx.clip()
    ctx.drawImage(image, x - w / 2, -y - h / 2, w, h)
    ctx.restore()
  }
  part(art.base, 0, 0, CARD.w, CARD.h, CARD.r, 0.3)
  part(timeless ? art.glassTimeless() : art.glass, 0, GLASS.y, GLASS.w, GLASS.h, GLASS.r, 0.16)
  part(art.qr, QR.x, QR.y, QR.s, QR.s, QR.r, 0.08)
  part(art.chip, CHIP.x, CHIP.y, CHIP.w, CHIP.h, CHIP.h / 2, 0.08)
  drawBerry(ctx, CHIP.x - CHIP.w / 2 + 0.235, -CHIP.y + 0.01, 0.155)
  part(art.face, FACE.x, FACE.y, FACE.r * 2, FACE.r * 2, FACE.r, 0.16, 0.05)
  return canvas
}

/** The words next to the card in the link's preview picture. Large: chats show it small. */
export function drawLinkWords(ctx: CanvasRenderingContext2D, profile: CardProfile, tick: number, x: number, width: number, height: number) {
  ctx.textBaseline = "alphabetic"
  ctx.fillStyle = "#fff"
  spacing(ctx, -2.5)
  const name = cardName(profile)
  // On one line, else on two; smaller when a word is too long for it
  const words = name.split(/\s+/), one = width - (tick ? 72 : 0)
  let size = 84
  ctx.font = font(800, size)
  const two = words.length > 1 && ctx.measureText(name).width > one
  const tooWide = () => two ? words.some(word => ctx.measureText(word).width > width) : ctx.measureText(name).width > one
  while (size > 50 && tooWide()) ctx.font = font(800, (size -= 2))
  const lines = two ? wrap(ctx, name, width, 2) : [fit(ctx, name, one)], step = size + 4
  const bio = profile.bio?.trim() || profile.college?.trim() || "Learning in public on Trackr"
  ctx.font = font(500, 33)
  spacing(ctx, 0)
  const about = wrap(ctx, bio, width, 2)
  let y = height / 2 - (lines.length * step + 56 + about.length * 44) / 2 + size * 0.79
  for (const [i, line] of lines.entries()) {
    spacing(ctx, -2.5)
    ctx.font = font(800, size)
    ctx.fillText(line, x - 3, y)
    if (tick && i === lines.length - 1) {
      const end = x + ctx.measureText(line).width + 14
      if (end + 56 <= x + width + 40) drawTick(ctx, tick, end, y - size * 0.36 - 28, 56)
    }
    y += step
  }
  spacing(ctx, 0)
  y -= step - 58
  ctx.fillStyle = "rgba(255,255,255,0.8)"
  ctx.font = font(500, 38)
  ctx.fillText(fit(ctx, getUserHandle(profile.full_name, profile.username), width), x, y)
  y += 64
  ctx.fillStyle = "#fff"
  ctx.font = font(500, 33)
  for (const line of about) { ctx.fillText(line, x, y); y += 44 }
}
