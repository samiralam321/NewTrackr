import { Bone, HeaderSkeleton, RowListSkeleton, TimelineSkeletonFrame } from "@/components/ui/timeline-skeleton"

export default function Loading() {
  return (
    <TimelineSkeletonFrame>
      <HeaderSkeleton title="Leaderboard" />
      <div className="flex gap-6 px-4 h-[53px] items-center border-b border-[#eff3f4] dark:border-[#2f3336]">
        {Array.from({ length: 5 }).map((_, i) => <Bone key={i} className="h-4 w-14" />)}
      </div>
      <RowListSkeleton count={9} leading />
    </TimelineSkeletonFrame>
  )
}
