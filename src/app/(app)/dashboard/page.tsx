import { RightSidebar } from "@/components/layout/right-sidebar"
import { DashboardTabs } from "@/components/dashboard/dashboard-tabs"
import { MobileMenuDropdown } from "@/components/dashboard/mobile-menu-dropdown"
import { PullToRefresh, FeedRefreshButton } from "@/components/dashboard/feed-refresh"
import { getAuthenticatedUserAndProfile } from "@/lib/auth/get-user-profile"
import { redirect } from "next/navigation"
import { HomeLogo } from "@/components/dashboard/home-logo"

export const dynamic = 'force-dynamic'

export default async function DashboardPage() {
  const { user, profile } = await getAuthenticatedUserAndProfile()

  if (!user) {
    redirect('/auth')
  }

  return (
    <div className="flex h-full w-full overflow-hidden bg-white dark:bg-[#000000]">
      {/* Central Timeline Column — flush 3-column architecture matching Twitter */}
      <main id="main-feed-container" className="flex-1 min-w-0 max-w-[640px] md:max-w-[660px] h-full relative overflow-hidden border-r border-[#eff3f4] dark:border-[#2f3336] flex flex-col bg-white dark:bg-[#000000] shrink-0">
        {/* Phone top bar: menu left, logo centred (X layout). Exactly 52px: the tab bar sits under it, and both lie over the lists so they can slide away. */}
        <div className="mobile-chrome md:hidden absolute top-0 inset-x-0 z-30 h-[52px] shrink-0 grid grid-cols-[44px_1fr_44px] items-center px-2 border-b border-[#eff3f4] dark:border-[#2f3336] bg-white/85 dark:bg-black/80 backdrop-blur-xl">
          <div className="flex items-center justify-center">
            <MobileMenuDropdown profile={profile} />
          </div>
          <HomeLogo />
          <span aria-hidden="true" />
        </div>

        {/* Computers: the tabs are at the very top, like X, with the refresh button at their end */}
        <h1 className="hidden md:block md:sr-only">Home</h1>
        <div className="hidden md:block absolute right-2.5 top-3 z-30 rounded-full bg-white dark:bg-black"><FeedRefreshButton className="" /></div>
        <PullToRefresh />

        {/* Optimized Tabs System, Twitter-style Composer & Timeline Feed */}
        <DashboardTabs currentUserId={user?.id} user={user} profile={profile} />
      </main>

      {/* Right Sidebar: Search, Trending, Upcoming Hackathons, Who to follow */}
      <div className="w-[320px] xl:w-[clamp(370px,29vw,440px)] h-full overflow-y-auto no-scrollbar hidden lg:flex flex-col bg-white dark:bg-[#000000] shrink-0">
        <RightSidebar profile={profile} currentUserId={user?.id} />
      </div>
    </div>
  )
}
