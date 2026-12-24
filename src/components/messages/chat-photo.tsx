'use client'

import { useEffect, useState } from "react"
import { isSealedPhoto, openPhoto } from "@/lib/secret-chat"
import { smallImage, type ImageWidth } from "@/lib/small-image"

/** A photo from a chat. Encrypted ones are unlocked on this device; until then `waiting` takes their place. */
export function ChatPhoto({ url, width, onError, waiting = null, ...rest }: { url: string; width: ImageWidth; onError?: () => void; waiting?: React.ReactNode } & Omit<React.ImgHTMLAttributes<HTMLImageElement>, "src" | "width" | "onError">) {
  const sealed = isSealedPhoto(url)
  const [open, setOpen] = useState<{ url: string; src: string } | null>(null)
  useEffect(() => {
    if (!sealed) return
    let live = true
    openPhoto(url).then(src => { if (live) setOpen({ url, src }) }, () => { if (live) onError?.() })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a different photo is opened again
  }, [url, sealed])
  const src = !sealed ? smallImage(url, width) : open?.url === url ? open.src : null
  if (!src) return waiting
  // eslint-disable-next-line @next/next/no-img-element -- user uploads
  return <img alt="" {...rest} src={src} onError={onError} />
}
