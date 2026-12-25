import { Sidebar } from "@/components/layout/sidebar"
import { AppShellEffects } from "@/components/layout/app-shell-effects"
import { MobileBottomNav } from "@/components/layout/mobile-bottom-nav"
import { MobilePostDrawer } from "@/components/layout/mobile-post-drawer"
import { QuoteScreen } from "@/components/dashboard/quote-screen"
import { CommentsScreen } from "@/components/comments/comments-screen"
import { EditScreen } from "@/components/dashboard/edit-screen"
import { HiddenPeople } from "@/components/moderation/hidden-people"
import { RepostActivity } from "@/components/dashboard/repost-activity"
import { AppToast } from "@/components/ui/app-toast"
import { PostModal } from "@/components/dashboard/post-modal"
import { getAuthenticatedUserAndProfile } from "@/lib/auth/get-user-profile"
import { PresenceProvider } from "@/components/providers/presence-provider"
import { CongratulationsModal } from "@/components/ui/congratulations-modal"
import { redirect } from "next/navigation"
import { KeyboardShortcuts } from "@/components/layout/keyboard-shortcuts"
import { ViewerProvider } from "@/components/layout/viewer-context"
import { AfterOpen } from "@/components/layout/after-open"
import { OfflineStatus } from "@/components/pwa/offline-status"
import { Snowfall } from "@/components/settings/snowfall"
import { SetupRoot } from "@/components/onboarding/setup-root"
import { GuideRoot } from "@/components/guide/guide-root"
import { aiReady } from "@/lib/ai/model"
import { TabKeeper } from "@/components/layout/tab-keeper"
import { Suspense } from "react"

export const dynamic = 'force-dynamic'

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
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
        <PostModal user={user} profile={profile} />
        <QuoteScreen profile={profile} />
        <EditScreen profile={profile} />
        <HiddenPeople uid={profile?.id} />
        <CommentsScreen me={profile} />
        <RepostActivity />
        <AppToast />
        <CongratulationsModal />
        <KeyboardShortcuts />
        <Suspense fallback={null}><AppShellEffects /></Suspense>
        <AfterOpen />
        <OfflineStatus />
        <Snowfall />
        <SetupRoot />
        <GuideRoot />
      </ViewerProvider>
      </PresenceProvider>
    </div>
  )
}
