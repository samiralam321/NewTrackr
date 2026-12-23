import { COMPANY_DOMAINS, LOGO_FROM } from "@/lib/opportunities/companies"
import { TOP_LOGOS, iconFrom } from "@/lib/opportunities/logos"

/**
 * A company's logo from our own address. They are collected while the site is being built, so nobody waits for them.
 * Only the companies we show.
 */
const OURS = new Set([...TOP_LOGOS, ...COMPANY_DOMAINS])

export const dynamic = "force-static"
export const revalidate = 2592000 // 30 days

type Icon = { status: number; type: string; body: ArrayBuffer }

/** The picture with everything in it, or nothing: a connection that breaks off halfway counts as no answer */
async function get(url: string): Promise<Icon | null> {
  try {
    const res = await fetch(url, { cache: "force-cache", signal: AbortSignal.timeout(10_000) })
    return { status: res.status, type: res.headers.get("content-type") || "image/png", body: await res.arrayBuffer() }
  } catch {
    return null
  }
}
const isPicture = (i: Icon | null): i is Icon => !!i && i.status === 200 && i.type.startsWith("image/") && i.body.byteLength > 0

async function icon(domain: string): Promise<Icon | null> {
  const own = LOGO_FROM[domain] ? await get(LOGO_FROM[domain]) : null
  return isPicture(own) ? own : get(iconFrom(domain))
}

/** Those that can be had right now. One that can't is fetched on its first visit instead, and never stops the build. */
export async function generateStaticParams() {
  const found: string[] = []
  const queue = [...OURS]
  const until = Date.now() + 45_000
  // A few at a time: asked for all at once, none of them comes
  await Promise.all(Array.from({ length: 8 }, async () => {
    for (let d = queue.shift(); d && Date.now() < until; d = queue.shift()) {
      if (isPicture(await icon(d))) found.push(d)
    }
  }))
  return found.map(d => ({ file: `${d}.png` }))
}

export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const domain = (await params).file.replace(/\.png$/, "")
  if (!OURS.has(domain)) return new Response(null, { status: 404 })
  const found = await icon(domain)
  // Some official sites answer only visitors from India, never our server: the student's own browser gets it there
  if (LOGO_FROM[domain] && !isPicture(found)) return new Response(null, { status: 307, headers: { Location: LOGO_FROM[domain] } })
  const status = found?.status
  if (status === 404) return new Response(null, { status })
  if (!isPicture(found)) {
    // Never stops the build. Later on, an error is not remembered: the page takes Google's own address and the next
    // visit tries again.
    if (process.env.NEXT_PHASE === "phase-production-build") return new Response(null, { status: 307, headers: { Location: iconFrom(domain) } })
    throw new Error(`Logo of ${domain}: ${status ?? "no answer"}`)
  }
  return new Response(found.body, {
    headers: { "Content-Type": found.type, "Cache-Control": "public, max-age=2592000, stale-while-revalidate=2592000" },
  })
}
