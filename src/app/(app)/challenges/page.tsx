import { createClient } from "@/lib/supabase/server"
import { getAuthenticatedUserAndProfile } from "@/lib/auth/get-user-profile"
import { QuizScreen } from "@/components/challenges/quiz-screen"
import { cookies } from "next/headers"
import { ARENA_DONE } from "@/lib/arena-finish"
import { ResultScreen } from "@/components/challenges/result-screen"
import { ArenaMascot } from "@/components/challenges/arena-mascot"
import { arenaDay } from "@/lib/arena-today"
import { arenaSolution } from "@/lib/arena-solutions"
import { ArenaTopBar } from "@/components/challenges/arena-top-bar"
import { redirect } from "next/navigation"

export const dynamic = 'force-dynamic'

function pickRandom<T>(items: T[], count: number): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy.slice(0, count)
}

async function ownAnswers(supabase: Awaited<ReturnType<typeof createClient>>, userId: string, date: string) {
  const { data, error } = await supabase.rpc('get_my_arena_answers', { p_date: date })
  if (!error) return data || []
  // Before migrations/20261226_security_v3.sql
  const { data: row } = await supabase.from('attempts').select('answers').eq('user_id', userId).eq('challenge_date', date).maybeSingle()
  return row?.answers || []
}

export default async function ChallengesPage() {
  const { user, profile } = await getAuthenticatedUserAndProfile()

  if (!user) {
    redirect('/auth')
  }

  const supabase = await createClient()
  const today = new Date().toISOString().split('T')[0]

  let dailyChallenge: { question_ids: string[]; date: string } | null = null

  // Preferred path: the database creates today's challenge atomically (see
  // migrations/20261220_security_hardening_v2.sql). Falls back to a read-only
  // lookup when that migration has not been applied yet.
  const day = await arenaDay(supabase, today)
  if (day) {
    dailyChallenge = { question_ids: day.ids, date: today }
  } else {
    const { data: todayChallenge } = await supabase
      .from('daily_challenges')
      .select('question_ids, date')
      .eq('date', today)
      .maybeSingle()
    dailyChallenge = todayChallenge

    // Legacy just-in-time generation for databases without the RPC
    if (!dailyChallenge) {
      const { data: pool } = await supabase.from('questions').select('id').limit(500)
      if (pool && pool.length >= 5) {
        const selectedIds = pickRandom(pool.map(q => q.id), 5)
        await supabase.from('daily_challenges').insert({ date: today, question_ids: selectedIds })
        const { data: created } = await supabase
          .from('daily_challenges')
          .select('question_ids, date')
          .eq('date', today)
          .maybeSingle()
        dailyChallenge = created
      }
    }
  }

  const challengeDate = dailyChallenge?.date || today

  // Independent lookups go out together: each one is a round trip to the database
  const [attemptRes, solvedRes, questionsRes] = await Promise.all([
    dailyChallenge
      ? supabase.from('attempts').select('user_id, challenge_date, score, time_taken, accuracy, created_at').eq('user_id', user.id).eq('challenge_date', challengeDate).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from('attempts').select('user_id', { count: 'exact', head: true }).eq('user_id', user.id),
    day ? Promise.resolve({ data: day.questions }) : dailyChallenge
      ? supabase.from('questions').select('id, topic, difficulty, question, options').in('id', dailyChallenge.question_ids)
      : Promise.resolve({ data: [] }),
  ])

  // Other people's answers are not readable (they would give today's away), so your own come from a function
  const attempt = attemptRes.data ? { ...attemptRes.data, answers: await ownAnswers(supabase, user.id, challengeDate) } : null
  const solvedCount = solvedRes.count || 0
  // Questions never include answers; answers are merged in only after this
  // user has submitted (get_arena_review enforces that in the database).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let questions: any[] = questionsRes.data || []
  let isFirstAttempt = false

  if (dailyChallenge && attempt) {
    const [earlierRes, reviewRes] = await Promise.all([
      supabase.from('attempts').select('user_id', { count: 'exact', head: true })
        .eq('challenge_date', today).lt('created_at', attempt.created_at),
      questions.length > 0 ? supabase.rpc('get_arena_review', { p_date: challengeDate }) : Promise.resolve({ data: null, error: null }),
    ])
    isFirstAttempt = earlierRes.count === 0

    if (questions.length > 0) {
      let answerMap = new Map<string, string>()
      if (!reviewRes.error && Array.isArray(reviewRes.data)) {
        answerMap = new Map(reviewRes.data.map((r: { id: string; correct_answer: string }) => [r.id, r.correct_answer]))
      } else {
        // Legacy schema: answers are still column-readable
        const { data: legacy } = await supabase
          .from('questions')
          .select('id, correct_answer')
          .in('id', dailyChallenge.question_ids)
        answerMap = new Map((legacy || []).map((r: { id: string; correct_answer: string }) => [r.id, r.correct_answer]))
      }
      questions = questions.map(q => ({ ...q, correct_answer: answerMap.get(q.id) ?? null, solution: arenaSolution(q.question) }))
    }
  }

  const topBarNode = (
    <ArenaTopBar
      streak={profile?.streak || 0}
      rank={profile?.challenge_rank || "Unranked"}
      solvedCount={solvedCount}
      userAvatar={profile?.avatar_url}
      userName={profile?.full_name || "Student"}
    />
  )

  return (
    <div className="flex h-full w-full bg-[#FAF9FF] transition-colors duration-300 relative overflow-x-hidden">
      {/* Subtle top-right decorative wave background matching reference */}
      <div className="absolute top-0 right-0 w-[420px] md:w-[560px] h-[340px] pointer-events-none select-none overflow-hidden opacity-85 z-0">
        <svg viewBox="0 0 560 340" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
          <path
            d="M120 0C240 85 310 50 400 115C490 180 520 145 560 160V0H120Z"
            fill="url(#arenaWave1)"
          />
          <path
            d="M240 0C330 65 410 85 480 65C520 55 540 75 560 85V0H240Z"
            fill="url(#arenaWave2)"
          />
          <defs>
            <linearGradient id="arenaWave1" x1="120" y1="0" x2="560" y2="160" gradientUnits="userSpaceOnUse">
              <stop stopColor="#F3EEFF" stopOpacity="0.85" />
              <stop offset="1" stopColor="#EAE2FD" stopOpacity="0.45" />
            </linearGradient>
            <linearGradient id="arenaWave2" x1="240" y1="0" x2="560" y2="85" gradientUnits="userSpaceOnUse">
              <stop stopColor="#EFE8FE" stopOpacity="0.9" />
              <stop offset="1" stopColor="#E4D7FC" stopOpacity="0.5" />
            </linearGradient>
          </defs>
        </svg>
      </div>

      <main className="flex-1 min-h-0 overflow-y-auto overscroll-contain no-scrollbar px-4 sm:px-6 md:px-8 lg:px-10 pt-3 pb-6 md:py-6 max-w-[1360px] mx-auto w-full relative z-10">
        
        {/* Dynamic State Rendering */}
        {!dailyChallenge ? (
           <div className="flex flex-col items-center justify-center rounded-[28px] border border-[#ECE6FA] bg-white px-6 py-14 text-center my-auto">
              <ArenaMascot mood="focus" size={110} />
              <h2 className="mt-5 text-[24px] font-bold text-[#17152F]">Today&apos;s arena is being set up</h2>
              <p className="mt-2 max-w-md text-[15px] text-[#6B6584]">Refresh in a moment. If this keeps showing, the question bank may need attention.</p>
           </div>
        ) : attempt ? (
           <div className="space-y-3 md:space-y-6">
             {topBarNode}
             <ResultScreen attempt={attempt} profile={profile} questions={questions} isFirstAttempt={isFirstAttempt} justFinished={(await cookies()).has(ARENA_DONE)} />
           </div>
        ) : (
           /* Show Pre-Quiz Daily Arena screen or active Quiz Screen */
           <QuizScreen questions={questions} challengeDate={challengeDate} userId={user.id} topBarNode={topBarNode} />
        )}

      </main>
    </div>
  )
}
