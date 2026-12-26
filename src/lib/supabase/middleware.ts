import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  })

  const projectRef = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace('https://', '').split('.')[0] || ''
  const legacyTokenName = projectRef ? `sb-${projectRef}-auth-token` : ''

  // Check if browser sent a malformed URL-encoded JSON cookie
  const rawTokenCookie = legacyTokenName ? request.cookies.get(legacyTokenName) : undefined
  const isCorrupted = Boolean(rawTokenCookie && (rawTokenCookie.value.startsWith('%7B') || rawTokenCookie.value.startsWith('{')))

  if (isCorrupted && legacyTokenName) {
    supabaseResponse.cookies.delete(legacyTokenName)
  }

  const pathname = request.nextUrl.pathname
  const isPublicRoute =
    pathname.endsWith('.pdf') ||
    pathname === '/' ||
    pathname === '/sw.js' ||
    pathname === '/manifest.webmanifest' ||
    pathname === '/manifest.json' ||
    pathname === '/offline' ||
    pathname === '/privacy' ||
    pathname === '/terms' ||
    pathname === '/robots.txt' ||
    pathname === '/sitemap.xml' ||
    pathname.startsWith('/auth') ||
    pathname.startsWith('/api') ||
    pathname.startsWith('/icon-') ||
    pathname === '/apple-touch-icon.png' ||
    pathname === '/logo.png' ||
    pathname === '/logo.webp' ||
    pathname === '/auth-character.png' ||
    pathname === '/auth-character.webp' ||
    pathname === '/hero-bg.webp' ||
    pathname === '/cheerful-student.webp'

  // /u/<name> is the page behind public profile links (below); its address is /profile/<name>
  if (pathname.startsWith('/u/')) {
    return NextResponse.redirect(new URL(pathname.replace('/u/', '/profile/'), request.url))
  }
  // Without an account a profile link shows the public page, at the same address (app/u/[username])
  const publicProfile = /^\/profile\/@?[\w-]+$/.test(pathname)
    ? new URL(pathname.replace('/profile/', '/u/').toLowerCase(), request.url)
    : null

  // Fast-path: Check if client sent any Supabase auth session token cookies
  const allCookies = request.cookies.getAll()
  // Only a session counts. A Google sign-in that was started and left also leaves a cookie ("…-auth-token-code-verifier"),
  // and an ended session leaves an empty one: neither is an account.
  const hasAuthToken = allCookies.some((c) => /-auth-token(\.\d+)?$/.test(c.name) && c.value !== '')

  // Opening the installed app without an account shows the landing page, never the bare sign-in page.
  // `trackr_open` marks a start that was sent on to the feed because of a session that then turned out to be over.
  // Apps installed before 21 December 2026 start on /dashboard itself (a whole page load, not a tap inside the app).
  const isAppStart = request.cookies.has('trackr_open') ||
    (pathname === '/dashboard' && !request.nextUrl.search && !request.headers.has('rsc'))
  const toLanding = () => {
    const res = NextResponse.redirect(new URL('/', request.url))
    supabaseResponse.cookies.getAll().forEach((c) => res.cookies.set(c)) // an ended session is cleared
    res.cookies.delete('trackr_open')
    return res
  }

  // The installed app opens on "/?source=pwa": new visitors see the landing page, people who are signed in
  // go straight to their feed (the feed itself still checks the session).
  if (pathname === '/' && request.nextUrl.searchParams.get('source') === 'pwa' && hasAuthToken) {
    // If Android closed the app in the background, open the screen the user was on (kept for a few hours)
    const last = request.cookies.get('trackr_last')?.value || '' // already decoded
    const resume = /^\/(dashboard|profile|post|notifications|messages|explore|challenges|leaderboard|saved)([/?]|$)/.test(last) && !last.includes('//')
    const url = new URL(resume ? last : '/dashboard', request.url)
    const res = NextResponse.redirect(url)
    if (resume) res.cookies.set('trackr_resume', '1', { maxAge: 30, path: '/' })
    res.cookies.set('trackr_open', '1', { maxAge: 15, path: '/', httpOnly: true, sameSite: 'lax' })
    return res
  }

  // If no auth tokens exist at all, skip remote Supabase API calls completely:
  if (!hasAuthToken) {
    // 1. If accessing a protected route without any token, redirect to /auth immediately (0ms)
    if (!isPublicRoute && isAppStart) return toLanding()
    if (publicProfile) return NextResponse.rewrite(publicProfile)
    if (!isPublicRoute) {
      const url = request.nextUrl.clone()
      url.pathname = '/auth'
      const returnTarget = pathname + (request.nextUrl.search || '')
      if (returnTarget && returnTarget !== '/') {
        url.searchParams.set('redirectTo', returnTarget)
      }
      const redirectResponse = NextResponse.redirect(url)
      if (isCorrupted) {
        redirectResponse.cookies.delete(legacyTokenName)
      }
      return redirectResponse
    }
    // 2. If accessing a public route (/ or /auth or static/pwa), return immediately without waiting on Supabase cloud!
    return supabaseResponse
  }

  // Auth token is present -> instantiate client and verify user session
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          const all = request.cookies.getAll()
          // Filter out legacy malformed cookie so GoTrueClient does not crash with TypeError
          return all.filter(c => {
            if (c.name === legacyTokenName) {
              return !(c.value.startsWith('%7B') || c.value.startsWith('{'))
            }
            return true
          })
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({
            request,
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, {
              ...options,
              maxAge: 30 * 24 * 60 * 60, // 30 days in seconds
              sameSite: 'lax',
              path: '/',
              secure: process.env.NODE_ENV === 'production',
            })
          )
        },
      },
      cookieOptions: {
        maxAge: 30 * 24 * 60 * 60, // 30 days in seconds
        path: '/',
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
      }
    }
  )

  // getClaims() refreshes an expired session like getUser() does, but verifies the
  // JWT locally when the project uses asymmetric signing keys, so most requests
  // skip a round trip to Supabase Auth. Pages still call getUser() before reading data.
  let user: { id: string } | null = null
  try {
    const { data } = await supabase.auth.getClaims()
    user = data?.claims?.sub ? { id: data.claims.sub } : null
  } catch (err) {
    console.warn("Middleware caught auth session error:", err)
    user = null
  }

  // If already authenticated and visiting the root /auth page, redirect immediately to /dashboard
  if (user && (pathname === '/auth' || pathname === '/auth/')) {
    const url = request.nextUrl.clone()
    url.pathname = '/dashboard'
    return NextResponse.redirect(url)
  }

  if (!user && !isPublicRoute && isAppStart) return toLanding()
  if (!user && publicProfile) return NextResponse.rewrite(publicProfile)

  // Redirect unauthenticated users attempting to access protected routes
  if (!user && !isPublicRoute) {
    const url = request.nextUrl.clone()
    url.pathname = '/auth'
    // Preserve the intended destination so user lands there after authentication
    const returnTarget = pathname + (request.nextUrl.search || '')
    if (returnTarget && returnTarget !== '/') {
      url.searchParams.set('redirectTo', returnTarget)
    }
    const redirectResponse = NextResponse.redirect(url)
    if (isCorrupted) {
      redirectResponse.cookies.delete(legacyTokenName)
    }
    return redirectResponse
  }

  return supabaseResponse
}
