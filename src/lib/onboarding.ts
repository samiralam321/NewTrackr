'use client'

/**
 * First-time setup: where someone is, and keeping it.
 *
 * Kept in the database (`profiles.onboarding`, migrations/20261230_onboarding.sql) so it follows the account to every
 * device, with a copy on this device. The copy is used when saving failed (it is sent again later) and while the
 * column doesn't exist yet.
 *
 * What someone finished is not asked for: the store listens to the same "profile-updated" event as the profile page,
 * so saving a photo anywhere in Edit profile counts.
 */

import { useSyncExternalStore } from "react"
import { createClient } from "@/lib/supabase/client"
import { showToast } from "@/lib/toast"

export const SETUP_STEPS = ["photo", "banner", "details"] as const
export type SetupStep = (typeof SETUP_STEPS)[number]
export type Setup = { status: "new" | "active" | "skipped" | "done"; step: SetupStep; did: SetupStep[] }

export type Person = {
  id: string
  full_name?: string | null
  username?: string | null
  avatar_url?: string | null
  banner?: string | null
  bio?: string | null
  college?: string | null
  website?: string | null
  resume_url?: string | null
  last_post_date?: string | null
  streak?: number | null
  onboarding?: unknown
}

type State = {
  setup: Setup | null
  /** What is on screen */
  stage: "off" | "welcome" | "tour" | "finish"
  person: Person | null
  /** The step that was finished a moment ago */
  cheer: SetupStep | null
}

/** Accounts made after this day are always greeted, also when the database doesn't say they are new */
const LAUNCHED = Date.parse("2026-12-23T00:00:00Z")
const OFF: State = { setup: null, stage: "off", person: null, cheer: null }

let state = OFF
const listeners = new Set<() => void>()
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
function put(patch: Partial<State>) {
  state = { ...state, ...patch }
  document.documentElement.toggleAttribute("data-setup", state.stage !== "off")
  listeners.forEach(l => l())
}
export const useSetup = () => useSyncExternalStore(subscribe, () => state, () => OFF)

function parse(value: unknown): Setup | null {
  const v = value as Partial<Setup> | null
  if (!v || typeof v !== "object" || !["new", "active", "skipped", "done"].includes(v.status as string)) return null
  const did = Array.isArray(v.did) ? SETUP_STEPS.filter(s => v.did!.includes(s)) : []
  return { status: v.status!, step: SETUP_STEPS.includes(v.step as SetupStep) ? v.step! : "photo", did }
}

/**
 * Accounts that were there before the setup was all marked "done" by the migration, without a step. That is not
 * someone who finished it: a real "done" says how far they got.
 */
function neverOffered(value: unknown) {
  const v = value as Partial<Setup> | null | undefined
  return v === undefined || (!!v && typeof v === "object" && v.status === "done" && !v.step)
}

/** Signed in once (often with Google), never shown the setup, and nothing filled in or posted since: as good as new */
export const isUntouched = (p?: Person | null) =>
  !!p?.onboarding && neverOffered(p.onboarding) && !p.bio && !p.college && !p.website && !p.banner && !p.resume_url && !p.last_post_date && !p.streak

/** The pictures everyone gets on signing up don't count as a photo */
export const hasOwnPhoto = (url?: string | null) => !!url && !/^https:\/\/(api\.dicebear\.com|ui-avatars\.com)\//.test(url)

// Saving ---------------------------------------------------------------------------------------------------

const KEY = (uid: string) => `trackr_setup:${uid}`
type Copy = { setup: Setup; unsaved: boolean }

function readCopy(uid: string): Copy | null {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY(uid)) || "null")
    const setup = parse(raw?.setup)
    return setup && { setup, unsaved: raw.unsaved === true }
  } catch { return null }
}
function writeCopy(uid: string, copy: Copy) {
  try { localStorage.setItem(KEY(uid), JSON.stringify(copy)) } catch {}
}

let sending: Promise<void> = Promise.resolve()
/** One after the other, so an older answer never overwrites a newer one */
function send() {
  const uid = state.person?.id
  if (!uid) return
  sending = sending.then(async () => {
    const setup = state.setup
    if (!setup || state.person?.id !== uid) return
    let failed = true
    try {
      const { error } = await createClient().from("profiles").update({ onboarding: setup }).eq("id", uid)
      // The column isn't there yet: the copy on this device is all there is
      failed = !!error && !/onboarding/.test(error.message || "") && error.code !== "PGRST204" && error.code !== "42703"
    } catch {}
    if (state.setup === setup) writeCopy(uid, { setup, unsaved: failed })
  })
}

function save(setup: Setup, patch: Partial<State> = {}) {
  put({ ...patch, setup })
  if (state.person) writeCopy(state.person.id, { setup, unsaved: true })
  send()
}

// The flow -------------------------------------------------------------------------------------------------

/** Called when the app opens. Decides whether there is something to show. */
export async function beginSetup(viewer: Person | null) {
  if (!viewer?.id) return
  if (state.person?.id === viewer.id) { put({ person: { ...state.person, ...viewer } }); return }
  const uid = viewer.id
  put({ ...OFF, person: viewer }) // someone else may have been signed in here before
  const copy = readCopy(uid)
  let setup = copy?.unsaved ? copy.setup : parse(viewer.onboarding) ?? copy?.setup ?? null
  if (!copy && neverOffered(viewer.onboarding)) {
    let isNew = isUntouched(viewer)
    if (!isNew) {
      const { data } = await createClient().auth.getSession()
      isNew = data.session?.user?.id === uid && Date.parse(data.session.user.created_at || "") >= LAUNCHED
    }
    if (isNew) setup = { status: "new", step: "photo", did: [] }
  }
  if (state.person?.id !== uid || state.setup || !setup) return
  // Closed the app in the moment between finishing a step and moving on
  if (setup.status === "active" && setup.did.includes(setup.step)) setup = { ...setup, step: after(setup) ?? setup.step }
  // Refreshing the page in the middle goes on right there. Coming back later starts with a hello.
  const midway = setup.status === "active" && window.location.pathname === "/profile"
  const show = setup.status === "new" || setup.status === "active"
  put({ setup, stage: !show ? "off" : midway ? "tour" : "welcome" })
  if (copy?.unsaved) send()
}

const after = ({ step, did }: Setup) => SETUP_STEPS.slice(SETUP_STEPS.indexOf(step) + 1).find(s => !did.includes(s))

/** "Let's get started": saved at once, shown when the profile page is there (`enterTour`) */
export function startSetup() {
  if (state.setup) save({ ...state.setup, status: "active" })
}
export const enterTour = () => put({ stage: "tour", cheer: null })

/** To the next step, or to the end */
export function nextStep() {
  if (!state.setup || state.stage !== "tour") return
  const step = after(state.setup)
  if (step) save({ ...state.setup, step }, { cheer: null })
  else save({ ...state.setup, status: "done" }, { stage: "finish", cheer: null })
}

export function skipSetup() {
  if (!state.setup || state.stage === "off") return
  if (state.stage === "finish") { closeSetup(); return }
  save({ ...state.setup, status: "skipped" }, { stage: "off", cheer: null })
  showToast({ text: "You can finish this later", tone: "plain", action: { label: "Resume", onClick: resumeSetup } })
}

function resumeSetup() {
  if (state.setup) save({ ...state.setup, status: "active" }, { stage: "welcome" })
}

/** From the profile menu. Someone who was halfway goes on; someone who finished starts again. */
export function openSetup() {
  if (state.setup?.status === "skipped" || state.setup?.status === "active") resumeSetup()
  else save({ status: "active", step: "photo", did: [] }, { stage: "welcome", cheer: null })
}

export const closeSetup = () => put({ stage: "off", cheer: null })

if (typeof window !== "undefined") {
  window.addEventListener("profile-updated", e => {
    const change = (e as CustomEvent<Partial<Person>>).detail
    const was = state.person
    if (!change || !was) return
    const person = { ...was, ...change }
    const { setup } = state
    if (state.stage !== "tour" || !setup) { put({ person }); return }
    const differs = (...keys: (keyof Person)[]) => keys.some(k => k in change && (change[k] || "") !== (was[k] || ""))
    const now: Record<SetupStep, boolean> = {
      photo: differs("avatar_url"),
      banner: differs("banner"),
      details: differs("full_name", "username", "bio", "college", "website") || "resume_url" in change && (change as { resume_url?: string }).resume_url !== (was as { resume_url?: string }).resume_url,
    }
    const did = SETUP_STEPS.filter(s => setup.did.includes(s) || now[s])
    if (did.length === setup.did.length && !now[setup.step]) { put({ person }); return }
    save({ ...setup, did }, { person, cheer: now[setup.step] ? setup.step : state.cheer })
  })
  window.addEventListener("online", () => { if (state.person && readCopy(state.person.id)?.unsaved) send() })
}
