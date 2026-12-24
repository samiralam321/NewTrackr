'use client'

import { useSyncExternalStore } from "react"
import { formatFullDateTime } from "@/lib/utils/date"

const never = () => () => {}

/**
 * Date and time where the reader is. The server doesn't know their time zone, so it leaves the text out: printing its
 * own time made React throw the whole page away and draw it again.
 */
export function LocalDateTime({ at }: { at?: string | null }) {
  const text = useSyncExternalStore(never, () => formatFullDateTime(at), () => "")
  return <time dateTime={at || undefined}>{text || "\u00a0"}</time>
}
