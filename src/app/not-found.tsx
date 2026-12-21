import Link from "next/link"
import { Compass, Home } from "lucide-react"

export const metadata = { title: "Page not found" }

export default function NotFound() {
  return (
    <main className="min-h-[100dvh] flex items-center justify-center bg-[#FAF9FF] dark:bg-black px-6">
      <div className="max-w-md w-full text-center">
        <div className="mx-auto mb-6 w-16 h-16 rounded-2xl bg-violet-100 dark:bg-violet-950/60 flex items-center justify-center">
          <Compass className="w-8 h-8 text-violet-600 dark:text-violet-400" />
        </div>
        <p className="text-sm font-semibold text-violet-600 dark:text-violet-400 tracking-wide">404</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-gray-900 dark:text-white">This page took a day off</h1>
        <p className="mt-3 text-gray-500 dark:text-gray-400">
          The link may be broken, or the post or profile may have been removed.
        </p>
        <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            href="/dashboard"
            className="inline-flex items-center justify-center gap-2 rounded-full bg-[#6B46C1] hover:bg-[#5835A8] text-white px-6 h-11 text-sm font-semibold transition-colors"
          >
            <Home className="w-4 h-4" /> Back to feed
          </Link>
          <Link
            href="/explore"
            className="inline-flex items-center justify-center rounded-full border border-gray-200 dark:border-gray-800 px-6 h-11 text-sm font-semibold text-gray-700 dark:text-gray-200 hover:bg-white dark:hover:bg-gray-900 transition-colors"
          >
            Explore
          </Link>
        </div>
      </div>
    </main>
  )
}
