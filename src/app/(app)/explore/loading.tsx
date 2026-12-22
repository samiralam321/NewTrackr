import { Compass } from "lucide-react"
import { FeedListSkeleton } from "@/components/dashboard/dashboard-skeleton"
import { Bone, TimelineSkeletonFrame } from "@/components/ui/timeline-skeleton"

export default function Loading() {
  return (
    <TimelineSkeletonFrame>
      <div className="border-b border-[#eff3f4] dark:border-[#2f3336] px-4 pt-3 pb-3">
        <div className="flex items-center gap-2 mb-3">
          <Compass className="w-5 h-5 text-violet-600" />
          <p className="text-[20px] font-bold text-[#0f1419] dark:text-[#e7e9ea]">Explore</p>
        </div>
        <div className="h-11 rounded-full bg-[#eff3f4] dark:bg-[#202327] flex items-center pl-11 text-[15px] text-[#536471] dark:text-[#71767b]">
          Search students, colleges and posts
        </div>
        <div className="flex gap-2 mt-3 overflow-hidden">
          <div className="shrink-0 h-8 w-[68px] rounded-full bg-violet-600" />
          {Array.from({ length: 5 }).map((_, i) => <Bone key={i} className="shrink-0 h-8 w-24" />)}
        </div>
      </div>
      <div className="px-4 pt-4 pb-5 border-b border-[#eff3f4] dark:border-[#2f3336]">
        <Bone className="h-4 w-48 mb-3" />
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="rounded-2xl border border-[#eff3f4] dark:border-[#2f3336] p-3.5 flex flex-col items-center gap-2">
              <Bone className="w-14 h-14" />
              <Bone className="h-3.5 w-20" />
              <Bone className="h-3 w-16" />
            </div>
          ))}
        </div>
      </div>
      <FeedListSkeleton count={3} />
    </TimelineSkeletonFrame>
  )
}
