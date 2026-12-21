import { FeedListSkeleton } from "@/components/dashboard/dashboard-skeleton"
import { HeaderSkeleton, TimelineSkeletonFrame } from "@/components/ui/timeline-skeleton"

export default function Loading() {
  return (
    <TimelineSkeletonFrame>
      <HeaderSkeleton />
      <FeedListSkeleton count={5} />
    </TimelineSkeletonFrame>
  )
}
