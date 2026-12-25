'use client'

/** What opens on top of the app. All of it is one piece of code that starts after the page is on the screen (later-screens.tsx). */

import { PostModal } from "@/components/dashboard/post-modal"
import { QuoteScreen } from "@/components/dashboard/quote-screen"
import { EditScreen } from "@/components/dashboard/edit-screen"
import { RepostActivity } from "@/components/dashboard/repost-activity"
import { CommentsScreen } from "@/components/comments/comments-screen"
import { HiddenPeople } from "@/components/moderation/hidden-people"
import { CongratulationsModal } from "@/components/ui/congratulations-modal"
import { KeyboardShortcuts } from "@/components/layout/keyboard-shortcuts"
import { AfterOpen } from "@/components/layout/after-open"
import { GuideRoot } from "@/components/guide/guide-root"
import type { AuthenticatedUserSession } from "@/lib/auth/get-user-profile"

export function Screens({ user, profile }: AuthenticatedUserSession) {
  return (
    <>
      <PostModal user={user} profile={profile} />
      <QuoteScreen profile={profile} />
      <EditScreen profile={profile} />
      <HiddenPeople uid={profile?.id} />
      <CommentsScreen me={profile} />
      <RepostActivity />
      <CongratulationsModal />
      <KeyboardShortcuts />
      <AfterOpen />
      <GuideRoot />
    </>
  )
}
