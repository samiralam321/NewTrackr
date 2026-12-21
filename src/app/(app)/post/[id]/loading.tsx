import { ArrowLeft } from "lucide-react"
import { Bone, TimelineSkeletonFrame } from "@/components/ui/timeline-skeleton"

export default function Loading() {
  return (
    <TimelineSkeletonFrame>
      <div className="flex items-center gap-6 px-4 py-3 border-b border-[#eff3f4] dark:border-[#2f3336]">
        <div className="w-9 h-9 grid place-items-center text-gray-700 dark:text-gray-300"><ArrowLeft className="w-5 h-5" /></div>
        <p className="text-lg font-bold text-gray-900 dark:text-white">Post</p>
      </div>
      <div className="px-4 pt-3 pb-4 border-b border-[#eff3f4] dark:border-[#2f3336]">
        <div className="flex items-center gap-3">
          <Bone className="w-10 h-10" />
          <div className="space-y-1.5">
            <Bone className="h-3.5 w-32" />
            <Bone className="h-3 w-20" />
          </div>
        </div>
        <div className="mt-4 space-y-2.5">
          <Bone className="h-3.5 w-full" />
          <Bone className="h-3.5 w-11/12" />
          <Bone className="h-3.5 w-3/5" />
        </div>
        <Bone className="mt-4 h-3 w-40" />
      </div>
    </TimelineSkeletonFrame>
  )
}
