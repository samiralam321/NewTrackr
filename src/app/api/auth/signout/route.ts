import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

// POST only: a link or a picture address must not be able to sign people out
export async function POST() {
  try {
    const supabase = await createClient()
    await supabase.auth.signOut()

    const projectRef = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace('https://', '').split('.')[0] || ''
    const legacyTokenName = projectRef ? `sb-${projectRef}-auth-token` : ''

    const response = NextResponse.json({ success: true, message: "Logged out successfully" })

    // Proactively clear cookie variations
    if (legacyTokenName) {
      response.cookies.delete(legacyTokenName)
      response.cookies.delete(`${legacyTokenName}.0`)
      response.cookies.delete(`${legacyTokenName}.1`)
    }

    return response
  } catch (err: any) {
    console.error("Signout API error:", err)
    return NextResponse.json({ success: false, error: "Failed to sign out cleanly" }, { status: 500 })
  }
}
