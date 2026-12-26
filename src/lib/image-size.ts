/**
 * Reads the real type and size of a picture from its first bytes, without opening it. A small file can unpack to
 * billions of pixels and freeze a phone, and any file can call itself "photo.png".
 */
export const MAX_PIXELS = 64_000_000

export type ImageInfo = { type: "image/jpeg" | "image/png" | "image/webp" | "image/gif"; width: number; height: number }

export function readImageInfo(b: Uint8Array): ImageInfo | null {
  if (b.length < 30) return null
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const text = (at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n))

  if (v.getUint32(0) === 0x89504e47 && text(12, 4) === "IHDR") return { type: "image/png", width: v.getUint32(16), height: v.getUint32(20) }
  if (/^GIF8[79]a$/.test(text(0, 6))) return { type: "image/gif", width: v.getUint16(6, true), height: v.getUint16(8, true) }
  if (text(0, 4) === "RIFF" && text(8, 4) === "WEBP") {
    const kind = text(12, 4)
    if (kind === "VP8X") return { type: "image/webp", width: 1 + v.getUint16(24, true) + (b[26] << 16), height: 1 + v.getUint16(27, true) + (b[29] << 16) }
    if (kind === "VP8L") { const n = v.getUint32(21, true); return { type: "image/webp", width: 1 + (n & 0x3fff), height: 1 + ((n >> 14) & 0x3fff) } }
    if (kind === "VP8 ") return { type: "image/webp", width: v.getUint16(26, true) & 0x3fff, height: v.getUint16(28, true) & 0x3fff }
    return null
  }
  if (v.getUint16(0) === 0xffd8) {
    for (let at = 2; at + 9 < b.length;) {
      if (b[at] !== 0xff) return null
      const marker = b[at + 1]
      if (marker === 0xff) { at++; continue }
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) return { type: "image/jpeg", width: v.getUint16(at + 7), height: v.getUint16(at + 5) }
      at += marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8) ? 2 : 2 + v.getUint16(at + 2)
    }
  }
  return null
}

/** Throws "photo_invalid" or "photo_too_large" (see lib/moderation.ts) */
export async function checkImageFile(file: Blob): Promise<ImageInfo> {
  const info = readImageInfo(new Uint8Array(await file.arrayBuffer()))
  if (!info || !info.width || !info.height) throw new Error("photo_invalid")
  if (info.width * info.height > MAX_PIXELS) throw new Error("photo_too_large")
  return info
}

/** Whether a GIF, WebP or PNG has more than one picture in it */
export async function isMoving(file: Blob): Promise<boolean> {
  const b = new Uint8Array(await file.arrayBuffer())
  const type = readImageInfo(b)?.type
  const has = (word: string, end: number) => {
    const w = [...word].map(c => c.charCodeAt(0))
    for (let i = 0; i < Math.min(end, b.length - 4); i++) if (b[i] === w[0] && b[i + 1] === w[1] && b[i + 2] === w[2] && b[i + 3] === w[3]) return true
    return false
  }
  if (type === "image/webp") return has("ANIM", 4096)
  if (type === "image/png") return has("acTL", 4096)
  if (type !== "image/gif") return false
  // Step over the blocks of a GIF and count its pictures
  const table = (flags: number) => (flags & 0x80 ? 3 * 2 ** ((flags & 7) + 1) : 0)
  let at = 13 + table(b[10])
  const skip = () => { while (at < b.length && b[at]) at += b[at] + 1; at++ }
  for (let pictures = 0; at < b.length;) {
    if (b[at] === 0x21) { at += 2; skip() }
    else if (b[at] === 0x2c) { if (++pictures > 1) return true; at += 10 + table(b[at + 9]) + 1; skip() }
    else return false
  }
  return false
}
