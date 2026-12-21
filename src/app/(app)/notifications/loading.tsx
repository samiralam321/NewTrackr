import { HeaderSkeleton, RowListSkeleton, TimelineSkeletonFrame } from "@/components/ui/timeline-skeleton"

export default function Loading() {
  return (
    <TimelineSkeletonFrame>
      <HeaderSkeleton title="Notifications" subtitle={false} tabs={["All", "Likes", "Mentions"]} />
      <RowListSkeleton count={8} />
    </TimelineSkeletonFrame>
  )
}
