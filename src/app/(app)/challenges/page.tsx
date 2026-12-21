import { createClient } from "@/lib/supabase/server"
import { getAuthenticatedUserAndProfile } from "@/lib/auth/get-user-profile"
import { Trophy, Clock } from "lucide-react"
import { QuizScreen } from "@/components/challenges/quiz-screen"
import { ResultScreen } from "@/components/challenges/result-screen"
import { FeatureCards } from "@/components/challenges/feature-cards"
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
  const { data: ensuredIds, error: ensureError } = await supabase.rpc('ensure_daily_challenge', { p_date: today })
  if (!ensureError && Array.isArray(ensuredIds) && ensuredIds.length > 0) {
    dailyChallenge = { question_ids: ensuredIds as string[], date: today }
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

  let attempt = null
  let isFirstAttempt = false
  if (dailyChallenge) {
    const { data: existingAttempt } = await supabase
      .from('attempts')
      .select('*')
      .eq('user_id', user.id)
      .eq('challenge_date', challengeDate)
      .maybeSingle()
    attempt = existingAttempt

    if (attempt) {
       const { count } = await supabase
         .from('attempts')
         .select('*', { count: 'exact', head: true })
         .eq('challenge_date', today)
         .lt('created_at', attempt.created_at)
       if (count === 0) {
         isFirstAttempt = true
       }
    }
  }

  // Fetch user total solved attempts count
  const { count: solvedAttemptsCount } = await supabase
    .from('attempts')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', user.id)

  const solvedCount = solvedAttemptsCount || 0

  // Questions never include answers; answers are merged in only after this
  // user has submitted (get_arena_review enforces that in the database).
  let questions: any[] = []
  if (dailyChallenge) {
    const { data: qData } = await supabase
      .from('questions')
      .select('id, topic, difficulty, question, options')
      .in('id', dailyChallenge.question_ids)
    questions = qData || []

    if (attempt && questions.length > 0) {
      const { data: review, error: reviewError } = await supabase.rpc('get_arena_review', { p_date: challengeDate })
      let answerMap = new Map<string, string>()
      if (!reviewError && Array.isArray(review)) {
        answerMap = new Map(review.map((r: { id: string; correct_answer: string }) => [r.id, r.correct_answer]))
      } else {
        // Legacy schema: answers are still column-readable
        const { data: legacy } = await supabase
          .from('questions')
          .select('id, correct_answer')
          .in('id', dailyChallenge.question_ids)
        answerMap = new Map((legacy || []).map((r: { id: string; correct_answer: string }) => [r.id, r.correct_answer]))
      }
      questions = questions.map(q => ({ ...q, correct_answer: answerMap.get(q.id) ?? null }))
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
    <div className="flex h-full w-full bg-[#FAF9FF] transition-colors duration-300 relative overflow-x-hidden min-h-screen">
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

      <main className="flex-1 overflow-y-auto no-scrollbar px-4 sm:px-6 md:px-8 lg:px-10 py-5 md:py-6 max-w-[1360px] mx-auto w-full relative z-10">
        
        {/* Dynamic State Rendering */}
        {!dailyChallenge ? (
           <div className="flex flex-col items-center justify-center p-12 bg-white rounded-3xl border border-gray-100 shadow-sm my-auto">
              <Clock className="w-16 h-16 text-gray-300 mb-4" />
              <h2 className="text-2xl font-bold text-gray-900 mb-2">No Challenge Yet</h2>
              <p className="text-gray-500 text-center max-w-md">The arena is currently preparing today&apos;s challenge. Check back soon!</p>
           </div>
        ) : attempt ? (
           <div className="space-y-6">
             {topBarNode}

             {/* Daily Arena Header */}
             <div className="flex items-center gap-3.5 mb-7">
               <div className="w-12 h-12 rounded-2xl bg-[#F3EEFF] border border-purple-100/70 flex items-center justify-center shrink-0 shadow-xs">
                 <Trophy className="w-6 h-6 text-[#7628F5]" strokeWidth={2} />
               </div>
               <div>
                 <h1 className="text-[26px] md:text-[28px] font-bold text-[#17152F] tracking-tight leading-tight">
                   Daily Arena
                 </h1>
                 <p className="text-[14px] text-[#6B7280] mt-0.5 font-normal">
                   Test your skills, build your streak, and climb the leaderboard.
                 </p>
               </div>
             </div>

             <ResultScreen attempt={attempt} profile={profile} questions={questions} isFirstAttempt={isFirstAttempt} />
             
             {/* Feature Cards below results */}
             <div className="pt-4">
               <FeatureCards />
             </div>
           </div>
        ) : (
           /* Show Pre-Quiz Daily Arena screen or active Quiz Screen */
           <QuizScreen questions={questions} challengeDate={challengeDate} userId={user.id} topBarNode={topBarNode} />
        )}

      </main>
    </div>
  )
}
