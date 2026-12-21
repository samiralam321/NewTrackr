import crypto from "crypto"
import { NextRequest, NextResponse } from "next/server"
import { createClient as createServerClient } from "@/lib/supabase/server"
import { createClient as createSupabaseAdmin } from "@supabase/supabase-js"
import { z } from "zod"

export const dynamic = "force-dynamic"

const SubmitSchema = z.object({
  challengeDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  answers: z.record(z.string().uuid(), z.string().max(500)),
  clientTimeTaken: z.number().int().min(0).max(600),
})

function getSigningSecret(): string | null {
  return (
    process.env.ADMIN_SECRET_KEY ||
    process.env.CRON_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    null
  )
}

function isMissingFunction(err: { code?: string } | null): boolean {
  return !!err && (err.code === "PGRST202" || err.code === "42883")
}

function verifyArenaStartCookie(
  rawCookie: string | undefined,
  userId: string,
  challengeDate: string
): number | null {
  const secret = getSigningSecret()
  if (!rawCookie || !secret) return null

  const parts = rawCookie.split(".")
  if (parts.length !== 2) return null
  const [encoded, providedSig] = parts

  const expectedSig = crypto.createHmac("sha256", secret).update(encoded).digest("hex")
  const providedBuf = Buffer.from(providedSig, "utf8")
  const expectedBuf = Buffer.from(expectedSig, "utf8")
  if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return null
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"))
    if (parsed.uid !== userId || parsed.date !== challengeDate || typeof parsed.startedAt !== "number") {
      return null
    }
    const elapsedSec = Math.floor((Date.now() - parsed.startedAt) / 1000)
    return Math.min(600, Math.max(0, elapsedSec))
  } catch {
    return null
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createServerClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await req.json().catch(() => null)
    const parsed = SubmitSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid submission payload" }, { status: 400 })
    }

    const { challengeDate, answers, clientTimeTaken } = parsed.data

    // Preferred: atomic, server-timed grading inside the database
    const { data: graded, error: rpcError } = await supabase.rpc("submit_arena_attempt", {
      p_date: challengeDate,
      p_answers: answers,
    })
    if (!rpcError && graded) {
      const result = graded as { score: number; accuracy: number; rank: string; streak: number }
      const response = NextResponse.json({ success: true, ...result })
      response.cookies.delete("trackr_arena_start")
      return response
    }
    if (rpcError && !isMissingFunction(rpcError)) {
      const status = rpcError.code === "23505" ? 409 : rpcError.code === "P0002" ? 404 : 400
      const message =
        status === 409 ? "Challenge already submitted for this date"
        : status === 404 ? "Challenge not found"
        : "This challenge is not open for submissions"
      return NextResponse.json({ error: message }, { status })
    }

    // ---- Legacy path (database migration not applied yet) ----
    const today = new Date()
    const submitted = new Date(`${challengeDate}T00:00:00Z`)
    if (Math.abs(today.getTime() - submitted.getTime()) > 2 * 24 * 60 * 60 * 1000) {
      return NextResponse.json({ error: "This challenge is not open for submissions" }, { status: 400 })
    }

    // Prevent duplicate attempt submission
    const { data: existingAttempt } = await supabase
      .from("attempts")
      .select("user_id")
      .eq("user_id", user.id)
      .eq("challenge_date", challengeDate)
      .maybeSingle()

    if (existingAttempt) {
      return NextResponse.json({ error: "Challenge already submitted for this date" }, { status: 409 })
    }

    // Fetch authoritative daily challenge & questions on server
    const { data: dailyChallenge, error: challengeErr } = await supabase
      .from("daily_challenges")
      .select("question_ids")
      .eq("date", challengeDate)
      .maybeSingle()

    if (challengeErr || !dailyChallenge || !Array.isArray(dailyChallenge.question_ids)) {
      return NextResponse.json({ error: "Challenge not found" }, { status: 404 })
    }

    const { data: questions, error: qErr } = await supabase
      .from("questions")
      .select("id, correct_answer")
      .in("id", dailyChallenge.question_ids)

    if (qErr || !questions || questions.length === 0) {
      return NextResponse.json({ error: "Failed to load challenge questions" }, { status: 500 })
    }

    let correctCount = 0
    let wrongCount = 0

    const finalAnswers = questions.map((q) => {
      const selected = answers[q.id] || null
      const isCorrect = selected !== null && selected === q.correct_answer
      if (selected !== null) {
        if (isCorrect) correctCount++
        else wrongCount++
      }
      return {
        question_id: q.id,
        selected_option: selected,
        is_correct: isCorrect,
      }
    })

    // Enforce server-measured elapsed time when signed start cookie is present
    const cookieElapsed = verifyArenaStartCookie(
      req.cookies.get("trackr_arena_start")?.value,
      user.id,
      challengeDate
    )
    const authoritativeTimeTaken =
      cookieElapsed !== null
        ? Math.min(600, Math.max(clientTimeTaken, Math.max(0, cookieElapsed - 2)))
        : 600 // No verifiable start time: charge the full 10 minutes

    // Scoring Formula: (Correct * 100) - (Time * 0.5) - (Wrong * 20)
    const rawScore = correctCount * 100 - authoritativeTimeTaken * 0.5 - wrongCount * 20
    const finalScore = Math.max(0, Math.round(rawScore))
    const totalQuestions = questions.length || 5
    const accuracy = (correctCount / totalQuestions) * 100

    let newRank = "Unranked"
    if (accuracy === 100) newRank = "Diamond"
    else if (accuracy >= 80) newRank = "Gold"
    else if (accuracy >= 60) newRank = "Silver"
    else if (accuracy >= 40) newRank = "Bronze"

    // Use service-role client if configured for privileged attempt/rank writes, else authenticated client
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const writer =
      serviceKey && supabaseUrl
        ? createSupabaseAdmin(supabaseUrl, serviceKey)
        : supabase

    const { error: insertErr } = await writer.from("attempts").insert({
      user_id: user.id,
      challenge_date: challengeDate,
      score: finalScore,
      time_taken: authoritativeTimeTaken,
      answers: finalAnswers,
      accuracy,
    })

    if (insertErr) {
      console.error("Error inserting attempt:", insertErr)
      return NextResponse.json({ error: "Failed to save challenge attempt" }, { status: 500 })
    }

    // Calculate new streak on server
    let newStreak = 1
    const { data: previousAttempts } = await supabase
      .from("attempts")
      .select("challenge_date")
      .eq("user_id", user.id)
      .neq("challenge_date", challengeDate)
      .order("challenge_date", { ascending: false })
      .limit(1)

    const lastAttemptDate = previousAttempts?.[0]?.challenge_date
    if (lastAttemptDate) {
      const [currY, currM, currD] = challengeDate.split("-").map(Number)
      const [lastY, lastM, lastD] = lastAttemptDate.split("-").map(Number)
      const currentUtc = Date.UTC(currY, currM - 1, currD)
      const lastUtc = Date.UTC(lastY, lastM - 1, lastD)
      const diffDays = Math.round((currentUtc - lastUtc) / (1000 * 60 * 60 * 24))

      const { data: profile } = await supabase
        .from("profiles")
        .select("streak")
        .eq("id", user.id)
        .single()

      if (diffDays === 1) {
        newStreak = (profile?.streak || 0) + 1
      } else if (diffDays <= 0) {
        newStreak = profile?.streak || 1
      }
    }

    await writer
      .from("profiles")
      .update({ challenge_rank: newRank, streak: newStreak })
      .eq("id", user.id)

    const response = NextResponse.json({
      success: true,
      score: finalScore,
      accuracy,
      rank: newRank,
      streak: newStreak,
    })
    response.cookies.delete("trackr_arena_start")
    return response
  } catch (err) {
    console.error("Error submitting arena challenge:", err)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
