'use client'

import { useEffect } from "react"
import Link from "next/link"
import { AlertTriangle, RotateCcw } from "lucide-react"

export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error("Route error:", error)
  }, [error])

  return (
    <main className="min-h-[60vh] flex items-center justify-center px-6 py-16">
      <div className="max-w-md w-full text-center">
        <div className="mx-auto mb-6 w-14 h-14 rounded-2xl bg-red-50 dark:bg-red-950/40 flex items-center justify-center">
          <AlertTriangle className="w-7 h-7 text-red-500" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white">Something went wrong</h1>
        <p className="mt-2 text-gray-500 dark:text-gray-400">
          We couldn&apos;t load this page. Check your connection and try again.
        </p>
        {error.digest && (
          <p className="mt-2 text-xs text-gray-400 font-mono">Reference: {error.digest}</p>
        )}
        <div className="mt-7 flex flex-col sm:flex-row gap-3 justify-center">
          <button
            onClick={reset}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-[#6B46C1] hover:bg-[#5835A8] text-white px-6 h-11 text-sm font-semibold transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" /> Try again
          </button>
          <Link
            href="/dashboard"
            className="inline-flex items-center justify-center rounded-full border border-gray-200 dark:border-gray-800 px-6 h-11 text-sm font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-900 transition-colors"
          >
            Go to feed
          </Link>
        </div>
      </div>
    </main>
  )
}
