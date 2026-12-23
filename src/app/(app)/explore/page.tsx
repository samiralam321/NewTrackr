import { redirect } from "next/navigation"
import { getAuthenticatedUserAndProfile } from "@/lib/auth/get-user-profile"
import { RightSidebar } from "@/components/layout/right-sidebar"
import { ExploreClient } from "@/components/explore/explore-client"

export const dynamic = 'force-dynamic'
export const metadata = { title: "Explore" }

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<{ tag?: string | string[]; q?: string | string[] }>
}) {
  const { user, profile } = await getAuthenticatedUserAndProfile()
  if (!user) redirect('/auth?redirectTo=/explore')

  const params = await searchParams
  const rawTag = Array.isArray(params.tag) ? params.tag[0] : params.tag
  const initialTag = rawTag ? rawTag.slice(0, 40) : undefined
  const rawQuery = Array.isArray(params.q) ? params.q[0] : params.q
  const initialQuery = rawQuery ? rawQuery.slice(0, 80) : undefined

  return (
    <div className="flex h-full w-full overflow-hidden bg-white dark:bg-[#000000]">
      <main className="flex-1 min-w-0 max-w-[640px] md:max-w-[660px] h-full overflow-y-auto no-scrollbar border-r border-[#eff3f4] dark:border-[#2f3336] bg-white dark:bg-[#000000] shrink-0">
        <ExploreClient key={`${initialTag || ''}|${initialQuery || ''}`} initialTag={initialTag} initialQuery={initialQuery} currentUserId={user.id} />
      </main>
      <div className="w-[320px] xl:w-[clamp(370px,29vw,440px)] h-full overflow-y-auto no-scrollbar hidden lg:flex flex-col bg-white dark:bg-[#000000] shrink-0">
        <RightSidebar profile={profile} currentUserId={user.id} />
      </div>
    </div>
  )
}
