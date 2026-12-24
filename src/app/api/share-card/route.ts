import { NextResponse } from "next/server"
import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { profilePath } from "@/lib/share-card/profile"

/** Someone's preview picture has changed: their public page is made anew at the next visit */
export async function POST() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ success: false }, { status: 401 })
  const { data } = await supabase.from("profiles").select("id, username").eq("id", user.id).maybeSingle()
  const paths = new Set([`/u/${user.id}`, profilePath(data ?? { id: user.id }).replace("/profile/", "/u/").toLowerCase()])
  for (const path of paths) revalidatePath(path)
  return NextResponse.json({ success: true })
}
