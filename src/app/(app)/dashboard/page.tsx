import { RightSidebar } from "@/components/layout/right-sidebar"
import { DashboardTabs } from "@/components/dashboard/dashboard-tabs"
import { MobileMenuDropdown } from "@/components/dashboard/mobile-menu-dropdown"
import { Greeting } from "@/components/dashboard/greeting"
import { PullToRefresh, FeedRefreshButton } from "@/components/dashboard/feed-refresh"
import { getAuthenticatedUserAndProfile } from "@/lib/auth/get-user-profile"
import { redirect } from "next/navigation"
import Link from "next/link"
import Image from "next/image"

export const dynamic = 'force-dynamic'

export default async function DashboardPage() {
  const { user, profile } = await getAuthenticatedUserAndProfile()

  if (!user) {
    redirect('/auth')
  }

  const displayName = profile?.full_name 
    ? profile.full_name.split(' ')[0] 
    : (user.user_metadata?.full_name ? user.user_metadata.full_name.split(' ')[0] : 'there')

  return (
    <div className="flex h-full w-full overflow-hidden bg-white dark:bg-[#000000]">
      {/* Central Timeline Column — flush 3-column architecture matching Twitter */}
      <main id="main-feed-container" className="flex-1 min-w-0 max-w-[640px] xl:max-w-[690px] 2xl:max-w-[730px] h-full overflow-y-auto no-scrollbar border-r border-[#eff3f4] dark:border-[#2f3336] flex flex-col bg-white dark:bg-[#000000] shrink-0">
        {/* Phone top bar: menu left, logo centred (X layout). Exactly 52px so the tab bar can stick under it. */}
        <div className="mobile-chrome md:hidden sticky top-0 z-30 h-[52px] shrink-0 grid grid-cols-[44px_1fr_44px] items-center px-2 border-b border-[#eff3f4] dark:border-[#2f3336] bg-white/85 dark:bg-black/80 backdrop-blur-xl">
          <div className="flex items-center justify-center">
            <MobileMenuDropdown profile={profile} />
          </div>
          <Link href="/dashboard" aria-label="Trackr home" className="justify-self-center">
            <Image src="/logo.png" alt="" width={30} height={30} priority />
          </Link>
          <span aria-hidden="true" />
        </div>

        {/* Desktop header */}
        <header className="hidden md:flex items-center gap-3 px-4 h-[53px] bg-white/85 dark:bg-black/80 shrink-0">
          <h1 className="text-[20px] font-extrabold tracking-[-0.01em] text-[#0f1419] dark:text-[#e7e9ea]">Home</h1>
          <Greeting name={displayName} className="text-[14px] text-[#536471] dark:text-[#71767b] truncate" />
          <FeedRefreshButton />
        </header>
        <PullToRefresh />

        {/* Optimized Tabs System, Twitter-style Composer & Timeline Feed */}
        <DashboardTabs currentUserId={user?.id} user={user} profile={profile} />
      </main>

      {/* Right Sidebar: Search, Trending, Upcoming Hackathons, Who to follow */}
      <div className="w-[360px] xl:w-[390px] 2xl:w-[410px] h-full overflow-y-auto no-scrollbar hidden lg:flex flex-col bg-white dark:bg-[#000000] shrink-0">
        <RightSidebar profile={profile} currentUserId={user?.id} />
      </div>
    </div>
  )
}
