/** Neutral page skeleton for routes that are not the feed (Arena, leaderboard). */
export function PageSkeleton({ variant = 'cards' }: { variant?: 'cards' | 'list' }) {
  const bar = "rounded-lg bg-gray-200/80 dark:bg-[#1f1f26] animate-pulse"
  return (
    <div className="flex h-full w-full bg-[#FCFBFF] dark:bg-[#050505]" aria-busy="true" aria-label="Loading">
      <main className="flex-1 overflow-y-auto px-4 md:px-10 py-6 md:py-8">
        <div className="max-w-5xl mx-auto space-y-6">
          <div className="flex items-center gap-3">
            <div className={`w-11 h-11 rounded-xl ${bar}`} />
            <div className="space-y-2">
              <div className={`h-6 w-52 ${bar}`} />
              <div className={`h-3.5 w-72 max-w-[60vw] ${bar}`} />
            </div>
          </div>
          {variant === 'cards' ? (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {Array.from({ length: 4 }).map((_, i) => <div key={i} className={`h-24 rounded-2xl ${bar}`} />)}
              </div>
              <div className={`h-56 rounded-3xl ${bar}`} />
            </>
          ) : (
            <>
              <div className={`h-12 w-full max-w-md rounded-2xl ${bar}`} />
              <div className="rounded-2xl border border-gray-100 dark:border-[#1f1f26] divide-y divide-gray-100 dark:divide-[#1f1f26]">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="flex items-center gap-3 p-4">
                    <div className={`w-8 h-4 ${bar}`} />
                    <div className={`w-9 h-9 rounded-full ${bar}`} />
                    <div className={`h-4 flex-1 max-w-[220px] ${bar}`} />
                    <div className={`h-4 w-14 ml-auto ${bar}`} />
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  )
}
