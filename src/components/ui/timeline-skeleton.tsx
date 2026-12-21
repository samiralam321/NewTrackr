import Image from "next/image"
import { FeedListSkeleton } from "@/components/dashboard/dashboard-skeleton"

/**
 * Route loading skeletons that match the real X-style pages pixel for pixel:
 * same column frame, same sticky header heights, same tab bar, so nothing jumps
 * when the page arrives. Real labels are shown where they never change.
 */

export function Bone({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={`skeleton-shimmer rounded-full ${className}`} />
}

/** Right sidebar placeholder: search pill, trending card, hackathons card. */
export function SidebarSkeleton() {
  return (
    <div className="w-[360px] xl:w-[390px] 2xl:w-[410px] h-full overflow-hidden hidden lg:flex flex-col gap-4 px-4 pt-3 bg-white dark:bg-black shrink-0">
      <div className="h-[54px] pt-0.5 pb-2 flex items-center gap-3">
        <Bone className="h-11 flex-1" />
        {Array.from({ length: 3 }).map((_, i) => <Bone key={i} className="w-9 h-9 shrink-0" />)}
      </div>
      <div className="rounded-2xl bg-[#f7f9f9] dark:bg-[#16181c] border border-[#eff3f4] dark:border-[#2f3336] p-4 space-y-[30px]">
        <Bone className="h-5 w-40" />
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="space-y-1.5">
            <Bone className="h-3 w-20" />
            <Bone className="h-4 w-28" />
            <Bone className="h-3 w-14" />
          </div>
        ))}
      </div>
      <div className="rounded-2xl bg-[#f7f9f9] dark:bg-[#16181c] border border-[#eff3f4] dark:border-[#2f3336] p-4 space-y-5">
        <Bone className="h-5 w-48" />
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3">
            <Bone className="w-10 h-10 rounded-xl shrink-0" />
            <div className="flex-1 space-y-1.5">
              <Bone className="h-4 w-4/5" />
              <Bone className="h-3 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/** Same frame as TimelineLayout: one bordered column plus the sidebar. */
export function TimelineSkeletonFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-full w-full overflow-hidden bg-white dark:bg-black" aria-busy="true" aria-label="Loading">
      <div className="flex-1 min-w-0 max-w-[640px] xl:max-w-[690px] 2xl:max-w-[730px] h-full overflow-hidden border-r border-[#eff3f4] dark:border-[#2f3336] bg-white dark:bg-black shrink-0">
        {children}
      </div>
      <SidebarSkeleton />
    </div>
  )
}

/** Underline tab bar, 53px like the real one. The first tab shows as active. */
export function TabsSkeleton({ tabs }: { tabs: string[] }) {
  return (
    <div className="flex overflow-hidden border-b border-[#eff3f4] dark:border-[#2f3336]">
      {tabs.map((t, i) => (
        <div key={t} className="relative flex-1 min-w-fit h-[53px] px-4 grid place-items-center text-[15px] whitespace-nowrap">
          <span className={i === 0 ? "font-bold text-[#0f1419] dark:text-[#e7e9ea]" : "font-medium text-[#536471] dark:text-[#71767b]"}>{t}</span>
          {i === 0 && <span className="absolute bottom-0 left-1/2 -translate-x-1/2 h-1 w-[56px] rounded-full bg-[#7C3AED]" />}
        </div>
      ))}
    </div>
  )
}

/** Matches ColumnHeader: 53px row, back-arrow slot on phones, real title when known. */
export function HeaderSkeleton({ title, subtitle = true, tabs }: { title?: string; subtitle?: boolean; tabs?: string[] }) {
  return (
    <div className="border-b border-[#eff3f4] dark:border-[#2f3336]">
      <div className="flex items-center gap-4 min-h-[53px] px-4 py-1.5">
        <div className="md:hidden -ml-2 w-9 h-9" />
        <div className="min-w-0 flex-1">
          {title
            ? <p className="text-[20px] font-extrabold leading-6 tracking-[-0.01em] text-[#0f1419] dark:text-[#e7e9ea]">{title}</p>
            : <Bone className="h-5 w-32 my-0.5" />}
          {subtitle && <Bone className="h-3 w-40 mt-1" />}
        </div>
      </div>
      {tabs && <div className="-mb-px"><TabsSkeleton tabs={tabs} /></div>}
    </div>
  )
}

/** Rows with an avatar and two lines: leaderboard, notifications, people. */
export function RowListSkeleton({ count = 8, leading = false }: { count?: number; leading?: boolean }) {
  return (
    <div>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-3 border-b border-[#eff3f4] dark:border-[#2f3336]">
          {leading && <Bone className="w-6 h-4 shrink-0" />}
          <Bone className="w-10 h-10 shrink-0" />
          <div className="flex-1 min-w-0 space-y-2">
            <Bone className={`h-3.5 ${["w-1/2", "w-2/5", "w-3/5"][i % 3]}`} />
            <Bone className="h-3 w-1/3" />
          </div>
          {leading && <Bone className="h-4 w-12 shrink-0" />}
        </div>
      ))}
    </div>
  )
}

/** Home: phone top bar, desktop header, feed tabs, composer, posts. */
export function HomeSkeleton() {
  return (
    <TimelineSkeletonFrame>
      <div className="md:hidden h-[52px] grid grid-cols-[44px_1fr_44px] items-center px-2 border-b border-[#eff3f4] dark:border-[#2f3336]">
        <div className="grid place-items-center"><Bone className="w-8 h-8" /></div>
        <Image src="/logo.png" alt="" width={30} height={30} className="justify-self-center" priority />
        <span />
      </div>
      <div className="hidden md:flex items-center gap-3 px-4 h-[53px]">
        <p className="text-[20px] font-extrabold tracking-[-0.01em] text-[#0f1419] dark:text-[#e7e9ea]">Home</p>
        <Bone className="h-3.5 w-32" />
      </div>
      <TabsSkeleton tabs={["For You", "Following", "College", "Opportunities", "Events"]} />
      <div className="px-3 sm:px-4 py-2.5 sm:py-3.5 h-[125px] sm:h-[141px] border-b border-[#eff3f4] dark:border-[#2f3336] flex gap-3">
        <Bone className="w-10 h-10 shrink-0" />
        <div className="flex-1 min-w-0">
          <p className="pt-2 text-[17px] text-[#536471]/70 dark:text-[#71767b]/70">What&apos;s on your mind?</p>
          <div className="mt-4 sm:mt-6 pt-3 border-t border-[#eff3f4] dark:border-[#2f3336] flex items-center gap-4">
            {Array.from({ length: 4 }).map((_, i) => <Bone key={i} className="w-5 h-5 rounded-md" />)}
            <div className="ml-auto h-9 w-[68px] rounded-full bg-[#7C3AED]/40" />
          </div>
        </div>
      </div>
      <FeedListSkeleton count={5} />
    </TimelineSkeletonFrame>
  )
}
