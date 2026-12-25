'use client'

import { createContext, useContext } from "react"
import { MobileMenuDropdown } from "@/components/dashboard/mobile-menu-dropdown"

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ViewerProfile = any

const ViewerContext = createContext<ViewerProfile>(null)
const AiContext = createContext(false)

/** The signed-in person's profile, available to every page inside the app layout. */
export function ViewerProvider({ profile, ai = false, children }: { profile: ViewerProfile; ai?: boolean; children: React.ReactNode }) {
  return <ViewerContext.Provider value={profile}><AiContext.Provider value={ai}>{children}</AiContext.Provider></ViewerContext.Provider>
}

/** Is there an AI on the server (lib/ai/model.ts)? Without one, writing help is not offered. */
export const useAi = () => useContext(AiContext)

export function useViewer() {
  return useContext(ViewerContext)
}

/** Phone-only avatar in the top-left of a tab page, like X: opens the side menu. */
export function PhoneMenuButton({ className = "" }: { className?: string }) {
  const profile = useViewer()
  return (
    <div className={`md:hidden shrink-0 -ml-0.5 ${className}`}>
      <MobileMenuDropdown profile={profile} />
    </div>
  )
}
