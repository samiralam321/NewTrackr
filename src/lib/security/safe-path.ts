/**
 * Where to go after signing in: only a page of this site. "/\evil.com" and "/<tab>/evil.com" look like local
 * paths but browsers open evil.com, so the address is read the way a browser reads it.
 */
export function safePath(next: string | null | undefined, fallback = "/dashboard"): string {
  const here = "https://trackr.invalid"
  if (!next || !next.startsWith("/")) return fallback
  try {
    const url = new URL(next, here)
    const path = url.pathname + url.search + url.hash
    if (url.origin !== here || path.startsWith("//") || url.pathname === "/auth" || url.pathname.startsWith("/auth/callback") || url.pathname.startsWith("/api/")) return fallback
    return path
  } catch {
    return fallback
  }
}
