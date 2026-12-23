"use client"

import { lazyPart } from "@/lib/lazy-part"
import { showToast } from "@/lib/toast"
import type { LogoutModalProps } from "./logout-card"

export const LogoutModal = lazyPart<LogoutModalProps>(
  () => import("./logout-card").then(m => m.LogoutCard),
  p => p.isOpen,
  p => { p.onClose(); showToast({ text: "No connection. Try again in a moment.", tone: "error" }) },
)
