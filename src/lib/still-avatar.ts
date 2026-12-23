import { smallImage } from "@/lib/small-image"

/**
 * The Trackr avatars are animated SVGs. In a long list they make the phone redraw every row on every frame, which
 * made swiping between tabs stutter, so lists show them standing still. The still ones are files of their own in
 * /avatars/still, without any animation: the same file with its animations switched off ("#s") kept redrawing
 * together with every moving copy on the page. Uploaded photos come back as a small copy.
 *
 * A new avatar needs both files.
 */
export function stillAvatar(url?: string | null) {
  return url?.startsWith("/avatars/") && !url.startsWith("/avatars/still/") ? url.replace("/avatars/", "/avatars/still/").split("#")[0] : smallImage(url, 128)
}
