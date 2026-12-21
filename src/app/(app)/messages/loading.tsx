import { Bone } from "@/components/ui/timeline-skeleton"

/** Matches the Messages page: conversation list on the left, empty chat pane on wide screens. */
export default function Loading() {
  return (
    <div className="flex h-full w-full bg-[#FDFCFE] dark:bg-[#07060A] overflow-hidden" aria-busy="true" aria-label="Loading">
      <div className="w-full md:w-[320px] lg:w-[350px] flex flex-col border-r border-gray-100 dark:border-[#22212E] bg-white dark:bg-[#0B0A10] shrink-0">
        <div className="px-4 pt-4 pb-3 space-y-3">
          <p className="text-lg font-bold tracking-tight text-gray-900 dark:text-white">Messages</p>
          <Bone className="h-10 w-full" />
        </div>
        {Array.from({ length: 7 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-3">
            <Bone className="w-11 h-11 shrink-0" />
            <div className="flex-1 space-y-2">
              <Bone className={`h-3.5 ${["w-1/2", "w-2/5", "w-3/5"][i % 3]}`} />
              <Bone className="h-3 w-4/5" />
            </div>
          </div>
        ))}
      </div>
      <div className="hidden md:block flex-1" />
    </div>
  )
}
