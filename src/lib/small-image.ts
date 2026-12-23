/**
 * Uploaded photos can be several MB. Shown in a list they only need a few hundred pixels, so the site's own image
 * service makes a small copy once and keeps it (next.config.ts, `images`). Only our own uploads go through it;
 * anything else is returned as it is. If the small copy can't be made, the original is shown instead
 * (`useImageFallback`).
 *
 * Widths the service accepts: 128, 256, 384 (avatars), 1080 (photo in a post), 2048 (opened full screen).
 */
export type ImageWidth = 128 | 256 | 384 | 1080 | 2048

const UPLOADED = /^https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\//
const SERVICE = "/_next/image?"

export function smallImage(url: string, width: ImageWidth): string
export function smallImage(url: string | null | undefined, width: ImageWidth): string | null | undefined
export function smallImage(url: string | null | undefined, width: ImageWidth) {
  if (!url || !UPLOADED.test(url) || /\.(gif|svg)$/i.test(url)) return url
  return `${SERVICE}url=${encodeURIComponent(url)}&w=${width}&q=75`
}

/** The original behind a small copy, or null */
export function originalImage(src: string) {
  const at = src.indexOf(SERVICE)
  return at < 0 ? null : new URLSearchParams(src.slice(at + SERVICE.length)).get("url")
}
