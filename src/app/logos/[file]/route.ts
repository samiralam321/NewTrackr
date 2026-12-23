import { OWN_LOGOS, iconFrom, isOwnLogo } from "@/lib/opportunities/logos"

/**
 * A company's logo from our own address. They are collected while the site is being built, so nobody waits for them.
 * Only the companies we show.
 */
export const dynamic = "force-static"
export const revalidate = 2592000 // 30 days

const icon = (domain: string) => fetch(iconFrom(domain), { cache: "force-cache", signal: AbortSignal.timeout(10_000) })

/** Those that can be had right now. One that can't is fetched on its first visit instead, and never stops the build. */
export async function generateStaticParams() {
  const found: string[] = []
  const queue = [...OWN_LOGOS]
  const until = Date.now() + 45_000
  // Five at a time: asked for all at once, none of them comes
  await Promise.all(Array.from({ length: 5 }, async () => {
    for (let d = queue.shift(); d && Date.now() < until; d = queue.shift()) {
      if (await icon(d).then(async r => r.ok && (await r.arrayBuffer()).byteLength > 0, () => false)) found.push(d)
    }
  }))
  return found.map(d => ({ file: `${d}.png` }))
}

export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const domain = (await params).file.replace(/\.png$/, "")
  if (!isOwnLogo(domain)) return new Response(null, { status: 404 })
  const res = await icon(domain).catch(() => null)
  if (res?.status === 404) return new Response(null, { status: 404 })
  if (!res?.ok) {
    // Never stops the build. Later on, an error is not remembered: the page takes Google's own address and the next
    // visit tries again.
    if (process.env.NEXT_PHASE === "phase-production-build") return new Response(null, { status: 307, headers: { Location: iconFrom(domain) } })
    throw new Error(`Logo of ${domain}: ${res?.status ?? "no answer"}`)
  }
  return new Response(await res.arrayBuffer(), {
    headers: { "Content-Type": res.headers.get("content-type") || "image/png", "Cache-Control": "public, max-age=2592000, stale-while-revalidate=2592000" },
  })
}
