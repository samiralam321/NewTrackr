import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { validateAdminSecret } from '@/lib/security/api-security'

export const dynamic = 'force-dynamic'

const MAX_DAYS = 30

/**
 * Pre-builds Daily Arena sets for the next N days (default 3, max 30).
 *
 * The selection lives in the database (`arena_build_challenge`): it takes the
 * least-used bank questions across different topics and adds freshly generated
 * questions, so the same set never comes back day after day. Days that already
 * have a set are returned unchanged.
 */
export async function GET(request: Request) {
  try {
    if (!validateAdminSecret(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!supabaseUrl || !supabaseServiceKey) {
      console.error('[SECURITY ERROR] Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.')
      return NextResponse.json({ error: 'Server configuration error' }, { status: 500 })
    }
    const supabase = createClient(supabaseUrl, supabaseServiceKey, { auth: { persistSession: false } })

    const requested = Number(new URL(request.url).searchParams.get('days') ?? 3)
    const days = Number.isFinite(requested) ? Math.min(MAX_DAYS, Math.max(1, Math.floor(requested))) : 3

    const now = new Date()
    const dates = Array.from({ length: days }, (_, i) =>
      new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + i)).toISOString().slice(0, 10)
    )

    const built: { date: string; questions: number }[] = []
    for (const date of dates) {
      const { data, error } = await supabase.rpc('arena_build_challenge', { p_date: date })
      if (error) {
        if (error.code === 'PGRST202' || error.code === '42883') {
          return NextResponse.json(
            { error: 'Run migrations/20261221_arena_fresh_questions.sql in Supabase first.' },
            { status: 409 }
          )
        }
        console.error('Arena build failed for', date, error)
        return NextResponse.json({ error: `Failed to build ${date}`, built }, { status: 500 })
      }
      built.push({ date, questions: Array.isArray(data) ? data.length : 0 })
    }

    return NextResponse.json({ success: true, built })
  } catch (err) {
    console.error('Admin challenge generation error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
