import { FeedListSkeleton } from "@/components/dashboard/dashboard-skeleton"
import { Bone, HeaderSkeleton, TabsSkeleton, TimelineSkeletonFrame } from "@/components/ui/timeline-skeleton"

export default function Loading() {
  return (
    <TimelineSkeletonFrame>
      <HeaderSkeleton />
      <div className="skeleton-shimmer h-[130px] sm:h-[200px]" />
      <div className="px-4 pb-4 border-b border-[#eff3f4] dark:border-[#2f3336]">
        <div className="flex items-end justify-between -mt-[15%] sm:-mt-[68px]">
          <div className="w-[25%] min-w-[84px] max-w-[134px] aspect-square rounded-full border-4 border-white dark:border-black bg-white dark:bg-black">
            <Bone className="w-full h-full" />
          </div>
          <Bone className="h-9 w-28 mb-1" />
        </div>
        <div className="mt-3 space-y-2">
          <Bone className="h-5 w-40" />
          <Bone className="h-3.5 w-24" />
          <Bone className="h-3.5 w-3/4 mt-3" />
          <div className="flex gap-4 pt-2">
            <Bone className="h-3.5 w-24" />
            <Bone className="h-3.5 w-24" />
          </div>
        </div>
      </div>
      <TabsSkeleton tabs={["Posts", "Replies", "Highlights", "Likes"]} />
      <FeedListSkeleton count={3} />
    </TimelineSkeletonFrame>
  )
}
