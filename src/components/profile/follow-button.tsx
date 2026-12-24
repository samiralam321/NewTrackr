'use client'

import { useEffect, useRef, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { tell, untell } from "@/lib/push/client"
import { Check, Plus } from "lucide-react"

/**
 * Follow / Following. Drawn straight away from what the server already knows, changes the moment it is tapped,
 * and keeps the same width in every state so nothing beside it moves. Quick repeated taps end on the last one.
 */
export function FollowButton({
  targetUserId,
  viewerId,
  initialIsFollowing = false,
  known = false,
  onFollowChange,
}: {
  targetUserId: string
  viewerId: string
  initialIsFollowing?: boolean
  /** `initialIsFollowing` was read just now, so there is no need to check it again */
  known?: boolean
  onFollowChange?: (isFollowing: boolean) => void
}) {
  const [following, setFollowing] = useState(initialIsFollowing)
  const [failed, setFailed] = useState(false)
  const saved = useRef(initialIsFollowing) // what the database has
  const wanted = useRef(initialIsFollowing) // what was last tapped
  const saving = useRef(false)
  const touched = useRef(false)

  // The page can come from the back/forward cache, so check quietly in the background
  useEffect(() => {
    if (known || !viewerId || !targetUserId) return
    let live = true
    createClient()
      .from('follows')
      .select('following_id')
      .match({ follower_id: viewerId, following_id: targetUserId })
      .limit(1)
      .then(({ data, error }) => {
        if (!live || error || touched.current) return
        saved.current = wanted.current = data.length > 0
        setFollowing(data.length > 0)
      })
    return () => { live = false }
  }, [known, viewerId, targetUserId])

  const show = (next: boolean) => {
    wanted.current = next
    setFollowing(next)
    onFollowChange?.(next)
  }

  const save = async () => {
    if (saving.current) return
    saving.current = true
    while (saved.current !== wanted.current) {
      const next = wanted.current
      const follows = createClient().from('follows')
      const row = { follower_id: viewerId, following_id: targetUserId }
      let ok = false
      try {
        const { error } = next ? await follows.insert(row) : await follows.delete().match(row)
        ok = !error || error.code === '23505' // already following
      } catch {}
      if (ok) {
        saved.current = next
        if (next) tell("follow", targetUserId)
        else untell("follow", targetUserId)
        continue
      }
      setFailed(true)
      if (wanted.current !== saved.current) show(saved.current)
    }
    saving.current = false
  }

  const toggle = () => {
    touched.current = true
    setFailed(false)
    show(!wanted.current)
    void save()
  }

  if (!viewerId || viewerId === targetUserId) return null

  return (
    <>
      <button type="button" onClick={toggle} aria-pressed={following} aria-label={following ? "Following. Tap to unfollow" : "Follow"} data-on={following || undefined} className="follow-btn">
        <span className="follow-face" data-face="follow"><Plus className="w-4 h-4" strokeWidth={2.6} aria-hidden="true" />Follow</span>
        <span className="follow-face" data-face="following"><Check className="follow-check w-4 h-4" strokeWidth={2.6} aria-hidden="true" />Following</span>
        <span className="follow-face" data-face="unfollow">Unfollow</span>
      </button>
      {failed && <span role="status" className="sr-only">That did not save. Please try again.</span>}
    </>
  )
}
