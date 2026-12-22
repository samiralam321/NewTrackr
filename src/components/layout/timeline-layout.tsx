import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { RightSidebar } from "@/components/layout/right-sidebar"
import { PhoneMenuButton } from "@/components/layout/viewer-context"

type Profile = Parameters<typeof RightSidebar>[0]["profile"]

/**
 * The X-style page frame: one bordered timeline column plus the right sidebar
 * on wide screens. Every timeline page uses it so they line up exactly.
 */
export function TimelineLayout({
  children,
  profile,
  currentUserId,
  sidebar = true,
  paged = false,
}: {
  children: React.ReactNode
  profile?: Profile
  currentUserId?: string
  sidebar?: boolean
  /** The column stays put and its content (a SwipePager) scrolls by itself */
  paged?: boolean
}) {
  return (
    <div className="flex h-full w-full overflow-hidden bg-white dark:bg-black">
      <main
        id="main-feed-container"
        className={`${paged ? "flex flex-col overflow-hidden" : "overflow-y-auto"} flex-1 min-w-0 max-w-[640px] xl:max-w-[690px] 2xl:max-w-[730px] h-full no-scrollbar border-r border-[#eff3f4] dark:border-[#2f3336] bg-white dark:bg-black shrink-0`}
      >
        {children}
      </main>
      {sidebar && (
        <div className="w-[360px] xl:w-[390px] 2xl:w-[410px] h-full overflow-y-auto no-scrollbar hidden lg:flex flex-col bg-white dark:bg-black shrink-0">
          <RightSidebar profile={profile} currentUserId={currentUserId} />
        </div>
      )}
    </div>
  )
}

/**
 * Sticky column header. On phones, tab pages (no backHref given) show your avatar to open the menu, like X;
 * detail pages pass backHref to get a back arrow instead.
 */
export function ColumnHeader({
  title,
  subtitle,
  backHref = null,
  right,
  children,
}: {
  title: string
  subtitle?: React.ReactNode
  backHref?: string | null
  right?: React.ReactNode
  children?: React.ReactNode
}) {
  return (
    <header className="sticky top-0 z-30 bg-white/85 dark:bg-black/80 backdrop-blur-xl border-b border-[#eff3f4] dark:border-[#2f3336]">
      <div className="flex items-center gap-4 min-h-[53px] px-4 py-1.5">
        {!backHref && <PhoneMenuButton />}
        {backHref && (
          <Link
            href={backHref}
            aria-label="Back"
            className="md:hidden -ml-2 grid place-items-center w-9 h-9 rounded-full text-[#0f1419] dark:text-[#e7e9ea] hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="text-[20px] font-extrabold leading-6 tracking-[-0.01em] text-[#0f1419] dark:text-[#e7e9ea] truncate">{title}</h1>
          {subtitle && <p className="text-[13px] leading-4 text-[#536471] dark:text-[#71767b] truncate">{subtitle}</p>}
        </div>
        {right}
      </div>
      {children}
    </header>
  )
}
