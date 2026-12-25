import { Sidebar } from "@/components/layout/sidebar"
import { AppShellEffects } from "@/components/layout/app-shell-effects"
import { MobileBottomNav } from "@/components/layout/mobile-bottom-nav"
import { MobilePostDrawer } from "@/components/layout/mobile-post-drawer"
import { AppToast } from "@/components/ui/app-toast"
import { getAuthenticatedUserAndProfile } from "@/lib/auth/get-user-profile"
import { PresenceProvider } from "@/components/providers/presence-provider"
import { redirect } from "next/navigation"
import { ViewerProvider } from "@/components/layout/viewer-context"
import { OfflineStatus } from "@/components/pwa/offline-status"
import { Snowfall } from "@/components/settings/snowfall"
import { SetupRoot } from "@/components/onboarding/setup-root"
import { LaterScreens } from "@/components/layout/later-screens"
import { aiReady } from "@/lib/ai/model"
import { TabKeeper } from "@/components/layout/tab-keeper"
import { Suspense } from "react"
import { preconnect } from "react-dom"

export const dynamic = 'force-dynamic'

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  // The browser talks to the database a moment later: the line is open by then
  if (process.env.NEXT_PUBLIC_SUPABASE_URL) preconnect(process.env.NEXT_PUBLIC_SUPABASE_URL, { crossOrigin: "anonymous" })
  const { user, profile } = await getAuthenticatedUserAndProfile()

  if (!user) {
    redirect('/auth')
  }

  return (
    <div data-app-shell="" className="w-full h-screen h-[100dvh] overflow-hidden bg-white dark:bg-[#000000] text-[#0f1419] dark:text-[#e7e9ea] transition-colors duration-300 pb-16 md:pb-0 flex justify-center">
      <PresenceProvider userId={user?.id}>
      <ViewerProvider profile={profile} ai={aiReady()}>
        <div className="w-full max-w-[1300px] xl:max-w-[1375px] flex h-full mx-auto justify-center">
          <div className="hidden md:block shrink-0">
            <Sidebar profile={profile} />
          </div>
          <div className="flex-1 min-w-0 h-full overflow-hidden flex flex-col">
            <TabKeeper>{children}</TabKeeper>
          </div>
        </div>
        <MobileBottomNav profile={profile} />
        <MobilePostDrawer profile={profile} />
        <AppToast />
        <Suspense fallback={null}><AppShellEffects /></Suspense>
        <OfflineStatus />
        <Snowfall />
        <SetupRoot />
        <LaterScreens user={user} profile={profile} />
      </ViewerProvider>
      </PresenceProvider>
    </div>
  )
}
