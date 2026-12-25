import { NextResponse, type NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/middleware'

export async function proxy(request: NextRequest) {
  try {
    return await updateSession(request)
  } catch (err) {
    console.warn("Proxy trapped error safely:", err)
    return NextResponse.next()
  }
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - PWA files: sw.js, manifest.json, manifest.webmanifest, offline
     * - photo-check: the files of the photo check
     * - film: the landing page film (visitors are signed out)
     * - static image/font/pdf extensions
     */
    '/((?!_next/static|_next/image|_vercel|favicon.ico|sw.js|photo-check/|film/|manifest.json|manifest.webmanifest|offline|icon-.*|apple-touch-icon.png|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2|pdf)$).*)',
  ],
}
