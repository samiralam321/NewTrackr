import type { Metadata } from "next"
import { TimelineLayout, ColumnHeader } from "@/components/layout/timeline-layout"
import { ReviewClient } from "@/components/moderation/review-client"
import { getAuthenticatedUserAndProfile } from "@/lib/auth/get-user-profile"

export const metadata: Metadata = { title: "Reports", robots: { index: false } }

export default async function ModerationPage() {
  const { user, profile } = await getAuthenticatedUserAndProfile()
  return (
    <TimelineLayout paged profile={profile} currentUserId={user?.id}>
      <ColumnHeader title="Reports" backHref="/profile" />
      <ReviewClient />
    </TimelineLayout>
  )
}
