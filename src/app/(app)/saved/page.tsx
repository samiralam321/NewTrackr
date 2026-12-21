import { Feed } from "@/components/dashboard/feed"
import { TimelineLayout, ColumnHeader } from "@/components/layout/timeline-layout"
import { getAuthenticatedUserAndProfile } from "@/lib/auth/get-user-profile"

export const dynamic = 'force-dynamic'

export default async function SavedPage() {
  const { user, profile } = await getAuthenticatedUserAndProfile()

  return (
    <TimelineLayout profile={profile} currentUserId={user?.id}>
      <ColumnHeader title="Saved" backHref="/dashboard" subtitle={profile?.username ? `@${profile.username}` : undefined} />
      <Feed savedOnlyFilter={true} currentUserIdProp={user?.id} currentUserProfileProp={profile} />
    </TimelineLayout>
  )
}
