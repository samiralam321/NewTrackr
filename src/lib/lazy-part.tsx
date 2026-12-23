"use client"

import { useEffect, useState, type ComponentType } from "react"

/**
 * A window that is seldom opened (log out, "you earned a tick") and needs a lot of code. Its code is not part of the
 * page: it is fetched when the page has been quiet for a while, or at once when the window is needed sooner.
 */
export function lazyPart<P extends object>(
  load: () => Promise<ComponentType<P>>,
  isNeeded: (props: P) => boolean,
  /** The code could not be fetched (no connection) */
  onFail: (props: P) => void,
) {
  let part: ComponentType<P> | null = null
  let loading: Promise<ComponentType<P> | null> | null = null
  const get = () => (loading ??= load().then(c => (part = c), () => (loading = null)))

  return function LazyPart(props: P) {
    const [Part, setPart] = useState<ComponentType<P> | null>(() => part)
    const needed = isNeeded(props)

    useEffect(() => {
      const t = setTimeout(get, 6000)
      return () => clearTimeout(t)
    }, [])

    useEffect(() => {
      if (!needed || Part) return
      let alive = true
      get().then(c => {
        if (!alive) return
        if (c) setPart(() => c)
        else onFail(props)
      })
      return () => { alive = false }
      // eslint-disable-next-line react-hooks/exhaustive-deps -- asked once per opening
    }, [needed, Part])

    return Part ? <Part {...props} /> : null
  }
}
