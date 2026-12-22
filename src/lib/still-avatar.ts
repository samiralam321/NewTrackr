/**
 * The Trackr avatars are animated SVGs. In a long list they make the phone redraw every row on every frame
 * (swiping Notifications ran at under 30 fps because of it), so lists show them standing still: "#s" switches
 * their animations off. Photos are returned as they are.
 */
export function stillAvatar(url?: string | null) {
  return url?.startsWith("/avatars/") && !url.includes("#") ? `${url}#s` : url
}
